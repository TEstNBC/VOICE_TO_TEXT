"use client";

// Hook quản lý trạng thái kho tạm 72 giờ (/api/nguon-tam) theo từng mã ca khám.
// Chặn bấm đúp bằng ref, gửi tuần tự và không huỷ ngang yêu cầu, tự dọn khi dừng/rời trang và hẹn giờ GET lại khi hết hạn.

import { useCallback, useEffect, useRef, useState } from "react";
import { clearTempSources, fetchTempSources, sendCaseSources } from "@/lib/temp-sources/client-sync";
import { summarizeTempSources } from "@/lib/temp-sources/source-summary";
import { useLeaveWarning } from "./use-leave-warning";

const EMPTY_CASE = {
  sources: [], loadStatus: "idle", snapshot: null, busy: "", progress: null, message: "", errorMessage: "",
};
const ERR_503 = "Kho lưu tạm chưa dùng được. Thử lại sau; nếu vẫn lỗi, báo người quản trị kiểm tra cấu hình.";
const ERR_CLEANUP = "Có thể còn phần gửi dở trên máy chủ, hãy bấm Xoá bản lưu tạm.";
const MIN_EXPIRY_REFRESH_MS = 60_000;

// Chuẩn hóa lỗi từ API; 503 luôn dùng câu cố định và không lộ tên biến cấu hình
function formatApiError(status, fallback) {
  return status === 503 ? ERR_503 : fallback || "Có lỗi xảy ra với kho lưu tạm.";
}

// Hook điều phối GET/POST/PUT/DELETE nguồn tạm theo từng mã ca, sống xuyên qua lúc đổi ca
export function useTempSources({ caseId } = {}) {
  const [byCaseId, setByCaseId] = useState({});
  const busyByCaseRef = useRef({});
  const stopByCaseRef = useRef({});
  const versionByCaseRef = useRef({});
  const unmountedRef = useRef(false);

  // Cập nhật trạng thái riêng cho từng mã ca, không làm lẫn giữa các ca
  const updateCase = useCallback((id, patchOrFn) => {
    setByCaseId((prev) => {
      const prevState = prev[id] || EMPTY_CASE;
      const patch = typeof patchOrFn === "function" ? patchOrFn(prevState) : patchOrFn;
      return { ...prev, [id]: { ...prevState, ...patch } };
    });
  }, []);

  // Tăng bộ đếm phiên bản của ca để bỏ qua mọi kết quả GET cũ đến muộn
  const bumpVersion = useCallback((id) => {
    const next = (versionByCaseRef.current[id] || 0) + 1;
    versionByCaseRef.current[id] = next;
    return next;
  }, []);

  // Tải metadata hiện có của một ca từ máy chủ
  const loadCase = useCallback(
    async (id) => {
      if (!id || busyByCaseRef.current[id]) return;
      const ver = bumpVersion(id);
      const res = await fetchTempSources({ caseId: id });
      if (unmountedRef.current || versionByCaseRef.current[id] !== ver || busyByCaseRef.current[id]) return;
      if (!res.ok) {
        updateCase(id, { loadStatus: "error", errorMessage: formatApiError(res.status, res.data?.error) });
        return;
      }
      const sources = res.data.sources;
      updateCase(id, (prev) => ({
        sources, loadStatus: "ready", snapshot: sources.length === 0 ? null : prev.snapshot, errorMessage: "",
      }));
    },
    [bumpVersion, updateCase]
  );

  // Đặt lại cờ dừng khi mount (tương thích StrictMode chạy effect 2 lần) và bật cờ dừng khi rời trang
  useEffect(() => {
    unmountedRef.current = false;
    return () => { unmountedRef.current = true; };
  }, []);

  // Tự tải trạng thái bản lưu tạm mỗi khi đổi sang ca khám khác
  useEffect(() => {
    // Bọc trong hàm async để không setState ngay trong thân effect
    const load = async () => { await loadCase(caseId); };
    if (caseId) load();
  }, [caseId, loadCase]);

  const current = (caseId && byCaseId[caseId]) || EMPTY_CASE;
  useLeaveWarning(Object.values(byCaseId).some((item) => item.busy));

  // Hẹn giờ GET lại khi tới hạn sớm nhất (chờ ít nhất 60 giây). Phụ thuộc current.sources để mỗi lần GET
  // xong đều hẹn lại: đồng hồ máy bác sĩ chạy nhanh hơn máy chủ thì lần GET đầu vẫn còn thấy bản chưa hết hạn
  useEffect(() => {
    const { earliestExpiresAt } = summarizeTempSources(current.sources);
    if (!caseId || !earliestExpiresAt || current.busy) return undefined;
    const msLeft = new Date(earliestExpiresAt).getTime() - Date.now();
    if (!Number.isFinite(msLeft)) return undefined;
    const timer = setTimeout(() => { loadCase(caseId); }, Math.max(MIN_EXPIRY_REFRESH_MS, msLeft + 1000));
    return () => clearTimeout(timer);
  }, [caseId, current.sources, current.busy, loadCase]);

  // Chụp nội dung ca lúc bấm Lưu, gửi tuần tự rồi luôn GET lại và chỉ hiện trạng thái theo kết quả GET
  const save = useCallback(
    async ({ files = [], labFile = null, text = "" } = {}) => {
      const id = caseId;
      if (!id || busyByCaseRef.current[id]) return;

      const snapped = { files: [...(files ?? [])], labFile: labFile ?? null, text: text ?? "" };

      bumpVersion(id);
      busyByCaseRef.current[id] = "saving";
      stopByCaseRef.current[id] = false;
      updateCase(id, { busy: "saving", progress: null, message: "", errorMessage: "" });

      let sendRes = await sendCaseSources({
        caseId: id, files: snapped.files, labFile: snapped.labFile, text: snapped.text,
        shouldStop: () => Boolean(unmountedRef.current || stopByCaseRef.current[id]),
        onProgress: (progress) => { if (!unmountedRef.current) updateCase(id, { progress }); },
      });

      if (unmountedRef.current) { busyByCaseRef.current[id] = ""; stopByCaseRef.current[id] = false; return; }

      const ver = bumpVersion(id);
      let getRes = await fetchTempSources({ caseId: id });
      // Bấm "Dừng và xoá" khi vừa gửi xong, đang GET lại: vẫn phải xoá đúng như bác sĩ yêu cầu
      if (sendRes.ok && stopByCaseRef.current[id]) {
        const delRes = await clearTempSources({ caseId: id });
        sendRes = { ok: false, stopped: true, cleaned: delRes.ok, error: "", status: delRes.status };
        getRes = await fetchTempSources({ caseId: id });
      }
      busyByCaseRef.current[id] = "";
      stopByCaseRef.current[id] = false;
      if (unmountedRef.current || versionByCaseRef.current[id] !== ver) return;

      if (!getRes.ok) {
        updateCase(id, {
          loadStatus: "error", snapshot: null, busy: "", progress: null,
          errorMessage: !sendRes.ok && !sendRes.cleaned ? ERR_CLEANUP : formatApiError(getRes.status, getRes.data?.error),
        });
        return;
      }

      const sources = getRes.data.sources;
      const donePatch = sendRes.ok
        ? { snapshot: sources.length > 0 ? snapped : null, message: "", errorMessage: "" }
        : {
            snapshot: null,
            message: sendRes.cleaned && sendRes.stopped ? "Đã dừng và xoá bản lưu tạm." : "",
            errorMessage: !sendRes.cleaned ? ERR_CLEANUP : sendRes.stopped ? "" : formatApiError(sendRes.status, sendRes.error),
          };
      updateCase(id, { sources, loadStatus: "ready", busy: "", progress: null, ...donePatch });
    },
    [caseId, bumpVersion, updateCase]
  );

  // Nếu đang lưu thì chỉ bật cờ dừng để sendCaseSources tự dọn; nếu rảnh thì gọi DELETE rồi GET lại
  const remove = useCallback(async () => {
    const id = caseId;
    if (!id) return;
    const activeBusy = busyByCaseRef.current[id];
    if (activeBusy === "saving") {
      stopByCaseRef.current[id] = true;
      busyByCaseRef.current[id] = "stopping";
      updateCase(id, { busy: "stopping" });
      return;
    }
    if (activeBusy) return;

    bumpVersion(id);
    busyByCaseRef.current[id] = "deleting";
    updateCase(id, { busy: "deleting", message: "", errorMessage: "" });

    const delRes = await clearTempSources({ caseId: id });
    if (unmountedRef.current) { busyByCaseRef.current[id] = ""; return; }

    const ver = bumpVersion(id);
    const getRes = await fetchTempSources({ caseId: id });
    busyByCaseRef.current[id] = "";
    if (unmountedRef.current || versionByCaseRef.current[id] !== ver) return;

    if (!getRes.ok) {
      updateCase(id, {
        loadStatus: "error", busy: "",
        errorMessage: delRes.ok ? formatApiError(getRes.status, getRes.data?.error) : formatApiError(delRes.status, delRes.data?.error),
      });
      return;
    }

    const sources = getRes.data.sources;
    updateCase(id, (prev) => ({
      sources, loadStatus: "ready", busy: "",
      snapshot: delRes.ok || sources.length === 0 ? null : prev.snapshot,
      message: delRes.ok ? "Đã xoá bản lưu tạm." : "",
      errorMessage: delRes.ok ? "" : formatApiError(delRes.status, delRes.data?.error),
    }));
  }, [caseId, bumpVersion, updateCase]);

  const reload = useCallback(() => {
    if (!caseId || busyByCaseRef.current[caseId]) return;
    updateCase(caseId, { loadStatus: "loading", errorMessage: "" });
    loadCase(caseId);
  }, [caseId, loadCase, updateCase]);

  return { ...current, save, remove, reload };
}
