// Bộ điều phối bất đồng bộ theo mã ca cho bản nháp HSBA từ Claude (/api/nhap-claude), độc lập khỏi DOM.
// Giữ cờ needsRemove khi xoá lúc duyệt thất bại và nối tiếp xoá cả ca nếu duyệt lúc nút Bỏ đang chạy.

import { fetchClaudeDraft, patchClaudeDraft, removeClaudeDraft } from "./client.js";

export const EMPTY_CLAUDE_CASE = {
  draft: null,
  busy: "",
  errorMessage: "",
  needsAck: false,
  needsRemove: false,
};

const ERR_LOAD_503 = "Chưa kiểm tra được nháp từ Claude.";
const ERR_ACK_FAILED = "Đã đưa vào bản nháp nhưng chưa ghi được trạng thái.";
const ERR_DELETE_FAILED = "Chưa xoá được bản nháp từ Claude lúc này.";

export function createClaudeDraftController({ onStateChange, fetchImpl = fetch } = {}) {
  let byCase = {};
  const busyByCase = {};
  const versionByCase = {};
  const inFlightKind = {};
  const inFlightPromise = {};
  const pendingRemoveByCase = {};
  let mounted = true;

  function updateCase(id, patchOrFn) {
    const prev = byCase[id] || EMPTY_CLAUDE_CASE;
    const patch = typeof patchOrFn === "function" ? patchOrFn(prev) : patchOrFn;
    byCase = { ...byCase, [id]: { ...prev, ...patch } };
    onStateChange?.(byCase);
  }

  function bumpVersion(id) {
    const next = (versionByCase[id] || 0) + 1;
    versionByCase[id] = next;
    return next;
  }

  function finishRequest(id, ver) {
    if (!mounted) {
      if (versionByCase[id] === ver) busyByCase[id] = "";
      return false;
    }
    if (versionByCase[id] !== ver) return false;
    busyByCase[id] = "";
    return true;
  }

  async function loadCase(id) {
    if (!id || busyByCase[id]) return;
    const ver = bumpVersion(id);
    const res = await fetchClaudeDraft({ caseId: id, fetchImpl });
    if (!mounted || versionByCase[id] !== ver || busyByCase[id]) return;
    if (!res.ok) {
      const msg = res.status === 503 ? ERR_LOAD_503 : res.data?.error || ERR_LOAD_503;
      updateCase(id, (prev) => (prev.needsRemove || prev.needsAck ? prev : { errorMessage: msg }));
      return;
    }
    const nextDraft = res.data.draft;
    updateCase(id, (prev) => {
      // Giữ cờ và thông báo lỗi chưa xoá được khi duyệt tới khi chính remove() thành công
      if (prev.needsRemove) {
        return { draft: nextDraft, needsAck: false, errorMessage: prev.errorMessage || ERR_DELETE_FAILED };
      }
      const keepAck = Boolean(prev.needsAck && nextDraft && prev.draft?.id === nextDraft.id && nextDraft.status !== "da_nhan");
      return { draft: nextDraft, needsAck: keepAck, errorMessage: keepAck ? prev.errorMessage : "" };
    });
  }

  async function reload(id) {
    if (!id || busyByCase[id]) return;
    updateCase(id, (prev) => (prev.needsRemove ? prev : { errorMessage: "" }));
    await loadCase(id);
  }

  // Ghi nhận trạng thái da_nhan theo đúng id đang xem; lỗi mạng/503 bật needsAck để nút Thử lại chỉ gọi PATCH, 409 thì tải lại
  async function markReceived(id) {
    const targetDraftId = byCase[id]?.draft?.id;
    if (!id || !targetDraftId || busyByCase[id]) return;
    const ver = bumpVersion(id);
    busyByCase[id] = "marking";
    updateCase(id, (prev) => ({ busy: "marking", errorMessage: prev.needsRemove ? prev.errorMessage : "" }));

    const res = await patchClaudeDraft({ caseId: id, id: targetDraftId, status: "da_nhan", fetchImpl });
    if (!finishRequest(id, ver)) return;
    if (res.ok) {
      updateCase(id, (prev) => ({
        draft: prev.draft?.id === targetDraftId ? { ...prev.draft, status: "da_nhan" } : prev.draft,
        busy: "", needsAck: false, errorMessage: prev.needsRemove ? prev.errorMessage : "",
      }));
      return;
    }
    if (res.status === 409) {
      updateCase(id, (prev) => ({ busy: "", needsAck: false, errorMessage: prev.needsRemove ? prev.errorMessage : "" }));
      await loadCase(id);
      return;
    }
    const retryable = res.status === 0 || res.status === 503 || res.status >= 500;
    updateCase(id, (prev) => ({
      busy: "",
      needsAck: !prev.needsRemove && retryable,
      errorMessage: prev.needsRemove ? prev.errorMessage : retryable ? ERR_ACK_FAILED : res.data?.error || ERR_ACK_FAILED,
    }));
  }

  // Nút Bỏ: chỉ xoá đúng id đang xem; nếu trong lúc chờ bác sĩ duyệt ca thì gọi tiếp remove() ngay khi xong (kể cả 409)
  async function discard(id) {
    const targetDraftId = byCase[id]?.draft?.id;
    if (!id || !targetDraftId || busyByCase[id]) return;
    const ver = bumpVersion(id);
    busyByCase[id] = "deleting";
    inFlightKind[id] = "discard";
    updateCase(id, (prev) => ({ busy: "deleting", needsAck: false, errorMessage: prev.needsRemove ? prev.errorMessage : "" }));

    const run = (async () => {
      const res = await removeClaudeDraft({ caseId: id, id: targetDraftId, fetchImpl });
      inFlightKind[id] = "";
      inFlightPromise[id] = null;
      if (pendingRemoveByCase[id]) {
        pendingRemoveByCase[id] = false;
        busyByCase[id] = "";
        // Bác sĩ đã duyệt ca: luôn xoá cả ca kể cả khi component đã gỡ, không để nguồn tạm sót trên server
        await remove(id);
        return;
      }
      if (!finishRequest(id, ver)) return;
      if (res.ok) {
        updateCase(id, (prev) => ({
          draft: prev.draft?.id === targetDraftId ? null : prev.draft,
          busy: "", needsAck: false, errorMessage: prev.needsRemove ? prev.errorMessage : "",
        }));
        return;
      }
      if (res.status === 409) {
        updateCase(id, (prev) => ({ busy: "", needsAck: false, errorMessage: prev.needsRemove ? prev.errorMessage : "" }));
        await loadCase(id);
        return;
      }
      // Không ghi đè thông báo "chưa xoá được khi duyệt" nếu đang chờ xoá cả ca
      updateCase(id, (prev) => ({
        busy: "",
        errorMessage: prev.needsRemove ? prev.errorMessage : res.data?.error || ERR_DELETE_FAILED,
      }));
    })();
    inFlightPromise[id] = run;
    return run;
  }

  // Xoá toàn bộ nháp Claude của ca khi bác sĩ duyệt; nếu đang Bỏ dở thì gài cờ để xoá tiếp cả ca ngay sau đó
  async function remove(id) {
    if (!id) return;
    if (busyByCase[id] === "deleting") {
      if (inFlightKind[id] === "discard") pendingRemoveByCase[id] = true;
      return inFlightPromise[id];
    }
    const ver = bumpVersion(id);
    busyByCase[id] = "deleting";
    inFlightKind[id] = "remove";
    updateCase(id, { busy: "deleting", errorMessage: "", needsAck: false });

    const run = (async () => {
      const res = await removeClaudeDraft({ caseId: id, fetchImpl });
      inFlightKind[id] = "";
      inFlightPromise[id] = null;
      if (!finishRequest(id, ver)) return;
      if (res.ok) {
        updateCase(id, { draft: null, busy: "", errorMessage: "", needsAck: false, needsRemove: false });
        return;
      }
      updateCase(id, { busy: "", needsAck: false, needsRemove: true, errorMessage: res.data?.error || ERR_DELETE_FAILED });
    })();
    inFlightPromise[id] = run;
    return run;
  }

  return {
    getState: (id) => (id && byCase[id]) || EMPTY_CLAUDE_CASE,
    setMounted: (value) => { mounted = Boolean(value); },
    loadCase, reload, markReceived, discard, remove,
  };
}
