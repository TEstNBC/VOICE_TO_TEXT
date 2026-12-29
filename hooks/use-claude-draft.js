"use client";

// Hook quản lý bản nháp HSBA từ Claude (/api/nhap-claude) theo từng mã ca khám.
// Tự GET khi đổi ca, khi focus cửa sổ, khi tới hạn và tự xoá cả ca khi bác sĩ duyệt.

import { useCallback, useEffect, useRef, useState } from "react";
import { createClaudeDraftController, EMPTY_CLAUDE_CASE } from "../lib/claude-draft/draft-controller.js";
import { CLAUDE_DRAFT_REFRESH_EVENT } from "../lib/claude-draft/refresh-event.js";
import { useJustApproved } from "./use-just-approved.js";

export { createClaudeDraftController };

const MIN_EXPIRY_REFRESH_MS = 60_000;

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

  // Nút soạn nháp bằng FPT vừa xong: tải lại đúng ca đang xem bằng cơ chế sẵn có
  useEffect(() => {
    if (!caseId) return undefined;
    const onRefresh = (event) => {
      if (event?.detail?.caseId === caseId) getCtrl().reload(caseId);
    };
    window.addEventListener(CLAUDE_DRAFT_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(CLAUDE_DRAFT_REFRESH_EVENT, onRefresh);
  }, [caseId, getCtrl]);

  const current = (caseId && byCaseId[caseId]) || EMPTY_CLAUDE_CASE;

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
