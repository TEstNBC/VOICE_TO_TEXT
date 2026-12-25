"use client";

// Hook quản lý bản nháp HSBA từ Claude (/api/nhap-claude) theo từng mã ca khám.
// Giữ trạng thái và bộ đếm phiên bản riêng từng ca; tự GET khi đổi ca, khi focus cửa sổ, khi tới hạn và tự xoá khi duyệt ca.

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchClaudeDraft, patchClaudeDraft, removeClaudeDraft } from "../lib/claude-draft/client.js";
import { useJustApproved } from "./use-just-approved.js";

const EMPTY_CASE = { draft: null, busy: "", errorMessage: "", needsAck: false };
const ERR_LOAD_503 = "Chưa kiểm tra được nháp từ Claude.";
const ERR_ACK_FAILED = "Đã đưa vào bản nháp nhưng chưa ghi được trạng thái.";
const ERR_DELETE_FAILED = "Chưa xoá được bản nháp từ Claude lúc này.";
const MIN_EXPIRY_REFRESH_MS = 60_000;

// Bộ điều phối bất đồng bộ theo mã ca, tách độc lập khỏi DOM để xử lý tranh chấp phiên bản và dễ kiểm thử
export function createClaudeDraftController({ onStateChange, fetchImpl = fetch } = {}) {
  let byCase = {};
  const busyByCase = {};
  const versionByCase = {};
  let mounted = true;

  function updateCase(id, patchOrFn) {
    const prev = byCase[id] || EMPTY_CASE;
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
      updateCase(id, (prev) => (prev.needsAck ? prev : { errorMessage: msg }));
      return;
    }
    const nextDraft = res.data.draft;
    updateCase(id, (prev) => {
      const keepAck = Boolean(prev.needsAck && nextDraft && prev.draft?.id === nextDraft.id && nextDraft.status !== "da_nhan");
      return { draft: nextDraft, needsAck: keepAck, errorMessage: keepAck ? prev.errorMessage : "" };
    });
  }

  async function reload(id) {
    if (!id || busyByCase[id]) return;
    updateCase(id, { errorMessage: "" });
    await loadCase(id);
  }

  // Ghi nhận trạng thái da_nhan theo đúng id đang xem; lỗi mạng/503 bật needsAck để nút Thử lại chỉ gọi PATCH, 409 thì tải lại
  async function markReceived(id) {
    const targetDraftId = byCase[id]?.draft?.id;
    if (!id || !targetDraftId || busyByCase[id]) return;
    const ver = bumpVersion(id);
    busyByCase[id] = "marking";
    updateCase(id, { busy: "marking", errorMessage: "" });

    const res = await patchClaudeDraft({ caseId: id, id: targetDraftId, status: "da_nhan", fetchImpl });
    if (!finishRequest(id, ver)) return;
    if (res.ok) {
      updateCase(id, (prev) => ({
        draft: prev.draft?.id === targetDraftId ? { ...prev.draft, status: "da_nhan" } : prev.draft,
        busy: "", errorMessage: "", needsAck: false,
      }));
      return;
    }
    if (res.status === 409) {
      updateCase(id, { busy: "", errorMessage: "", needsAck: false });
      await loadCase(id);
      return;
    }
    const retryable = res.status === 0 || res.status === 503 || res.status >= 500;
    updateCase(id, { busy: "", needsAck: retryable, errorMessage: retryable ? ERR_ACK_FAILED : res.data?.error || ERR_ACK_FAILED });
  }

  // Nút Bỏ: chỉ xoá đúng id bản nháp đang xem để không xoá nhầm bản mới Claude vừa ghi; 409 thì tải lại
  async function discard(id) {
    const targetDraftId = byCase[id]?.draft?.id;
    if (!id || !targetDraftId || busyByCase[id]) return;
    const ver = bumpVersion(id);
    busyByCase[id] = "deleting";
    updateCase(id, { busy: "deleting", errorMessage: "", needsAck: false });

    const res = await removeClaudeDraft({ caseId: id, id: targetDraftId, fetchImpl });
    if (!finishRequest(id, ver)) return;
    if (res.ok) {
      updateCase(id, (prev) => ({
        draft: prev.draft?.id === targetDraftId ? null : prev.draft,
        busy: "", errorMessage: "", needsAck: false,
      }));
      return;
    }
    if (res.status === 409) {
      updateCase(id, { busy: "", errorMessage: "", needsAck: false });
      await loadCase(id);
      return;
    }
    updateCase(id, { busy: "", errorMessage: res.data?.error || ERR_DELETE_FAILED });
  }

  // Xoá toàn bộ nháp Claude của ca khi bác sĩ duyệt (vượt quyền cả khi PATCH đang bay)
  async function remove(id) {
    if (!id || busyByCase[id] === "deleting") return;
    const ver = bumpVersion(id);
    busyByCase[id] = "deleting";
    updateCase(id, { busy: "deleting", errorMessage: "", needsAck: false });

    const res = await removeClaudeDraft({ caseId: id, fetchImpl });
    if (!finishRequest(id, ver)) return;
    if (res.ok) {
      updateCase(id, { draft: null, busy: "", errorMessage: "", needsAck: false });
      return;
    }
    updateCase(id, { busy: "", needsAck: false, errorMessage: res.data?.error || ERR_DELETE_FAILED });
  }

  return {
    getState: (id) => (id && byCase[id]) || EMPTY_CASE,
    setMounted: (value) => { mounted = Boolean(value); },
    loadCase, reload, markReceived, discard, remove,
  };
}

export function useClaudeDraft({ caseId, workflowStatus } = {}) {
  const [byCaseId, setByCaseId] = useState({});
  const ctrlRef = useRef(null);

  const getCtrl = useCallback(() => {
    if (!ctrlRef.current) ctrlRef.current = createClaudeDraftController({ onStateChange: setByCaseId });
    return ctrlRef.current;
  }, []);

  useEffect(() => {
    getCtrl().setMounted(true);
    return () => { getCtrl().setMounted(false); };
  }, [getCtrl]);

  useEffect(() => {
    const load = async () => { await getCtrl().loadCase(caseId); };
    if (caseId) load();
  }, [caseId, getCtrl]);

  useEffect(() => {
    if (!caseId) return undefined;
    const onFocus = () => { getCtrl().loadCase(caseId); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [caseId, getCtrl]);

  const current = (caseId && byCaseId[caseId]) || EMPTY_CASE;

  useEffect(() => {
    const expiresAt = current.draft?.expiresAt;
    if (!caseId || !expiresAt || current.busy) return undefined;
    const msLeft = new Date(expiresAt).getTime() - Date.now();
    if (!Number.isFinite(msLeft)) return undefined;
    const timer = setTimeout(() => { getCtrl().loadCase(caseId); }, Math.max(MIN_EXPIRY_REFRESH_MS, msLeft + 1000));
    return () => clearTimeout(timer);
  }, [caseId, current.draft?.expiresAt, current.busy, getCtrl]);

  const reload = useCallback(() => getCtrl().reload(caseId), [caseId, getCtrl]);
  const markReceived = useCallback(() => getCtrl().markReceived(caseId), [caseId, getCtrl]);
  const discard = useCallback(() => getCtrl().discard(caseId), [caseId, getCtrl]);
  const remove = useCallback((arg) => getCtrl().remove(typeof arg === "string" && arg ? arg : caseId), [caseId, getCtrl]);

  useJustApproved({ caseId, workflowStatus, onApproved: remove });

  return { ...current, reload, markReceived, discard, remove };
}
