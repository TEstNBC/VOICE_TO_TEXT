"use client";

// Hook quản lý trạng thái bản nháp và vòng đời 5 trạng thái duyệt theo từng mã ca trong phiên làm việc.
// Tích hợp transitionCaseWorkflow và khóa chỉnh sửa 4 nguồn + bản nháp khi hồ sơ đang chờ duyệt hoặc đã ký.

import { useCallback, useEffect, useRef, useState } from "react";
import { pickInitialCaseId } from "@/lib/doctor-initial-view";
import { createEmptyCaseDraft, formatCurrentTimeHHMM, formatNeutralFileLabel } from "@/lib/doctor-workspace-helpers";
import { LAB_DEFAULT_NOTE } from "@/lib/labs/constants";
import { isCaseLockedForEditing, transitionCaseWorkflow } from "@/lib/review/case-workflow";

// Hook điều phối dữ liệu bản nháp theo từng ca khám và cập nhật an toàn theo đúng targetCaseId
export function useCaseDrafts({ cases = [], initialCaseId = "", onNotify }) {
  const [activeCaseId, setActiveCaseId] = useState(() => pickInitialCaseId(cases, initialCaseId));
  const [draftStateByCaseId, setDraftStateByCaseId] = useState({});

  const draftStateRef = useRef(draftStateByCaseId);
  const currentCaseIdRef = useRef("");
  const onNotifyRef = useRef(onNotify);

  const currentCase = cases.find((item) => item.id === activeCaseId) ?? cases[0] ?? null;
  const currentCaseId = currentCase?.id ?? "";
  const sampleSources = currentCase?.sampleSources;
  const currentSampleSpeech = sampleSources?.speech ?? "";
  const currentDraft = (currentCaseId && draftStateByCaseId[currentCaseId]) || createEmptyCaseDraft();
  const isLocked = isCaseLockedForEditing(currentDraft.workflowStatus);

  // Đồng bộ state mới nhất vào ref để callback bất đồng bộ đọc đúng
  useEffect(() => {
    draftStateRef.current = draftStateByCaseId;
    currentCaseIdRef.current = currentCaseId;
    onNotifyRef.current = onNotify;
  }, [draftStateByCaseId, currentCaseId, onNotify]);

  // Đọc lời trao đổi hiện tại của ca đang mở để nối tiếp khi ghi âm
  const getCurrentSpeechText = useCallback(() => {
    const activeId = currentCaseIdRef.current;
    return activeId ? draftStateRef.current[activeId]?.speechText ?? "" : "";
  }, []);

  // Cập nhật trường nguồn theo targetCaseId và đồng bộ tức thì vào ref; bỏ qua nếu ca đang khóa sửa
  const updateUnlockedDraftById = useCallback((targetCaseId, updater) => {
    if (!targetCaseId) return;
    const latest = draftStateRef.current[targetCaseId] ?? createEmptyCaseDraft();
    if (!isCaseLockedForEditing(latest.workflowStatus)) {
      const nextValue = typeof updater === "function" ? updater(latest) : { ...latest, ...updater };
      draftStateRef.current = { ...draftStateRef.current, [targetCaseId]: nextValue };
    }
    setDraftStateByCaseId((prev) => {
      const existing = prev[targetCaseId] ?? createEmptyCaseDraft();
      if (isCaseLockedForEditing(existing.workflowStatus)) return prev;
      const nextValue = typeof updater === "function" ? updater(existing) : { ...existing, ...updater };
      const nextState = { ...prev, [targetCaseId]: nextValue };
      draftStateRef.current = nextState;
      return nextState;
    });
  }, []);

  // Cập nhật nhanh trường nguồn của ca đang mở (chặn khi ca đang khóa)
  const updateCurrentCaseDraft = useCallback(
    (updater) => updateUnlockedDraftById(currentCaseId, updater),
    [currentCaseId, updateUnlockedDraftById]
  );

  // Thực thi một bước chuyển workflow trên targetCaseId, đồng bộ tức thì ref để tránh stale khi gọi liên tiếp
  const dispatchWorkflow = useCallback((targetCaseId, action, successMessage = "") => {
    if (!targetCaseId) return false;
    const latest = draftStateRef.current[targetCaseId] ?? createEmptyCaseDraft();
    const check = transitionCaseWorkflow(latest, action);
    if (!check.ok) {
      onNotifyRef.current?.(check.error);
      return false;
    }
    draftStateRef.current = { ...draftStateRef.current, [targetCaseId]: check.state };
    setDraftStateByCaseId((prev) => {
      const existing = prev[targetCaseId] ?? createEmptyCaseDraft();
      const result = transitionCaseWorkflow(existing, action);
      if (!result.ok) return prev;
      const nextState = { ...prev, [targetCaseId]: result.state };
      draftStateRef.current = nextState;
      return nextState;
    });
    if (successMessage) onNotifyRef.current?.(successMessage);
    return true;
  }, []);

  // Các callback ghi nhận dữ liệu từ 4 nguồn theo đúng targetCaseId (chặn ghi đè khi ca đã khóa)
  const handleTranscriptChange = useCallback((id, speechText) => updateUnlockedDraftById(id, { speechText }), [updateUnlockedDraftById]);
  // Nhận danh sách tệp (ảnh/PDF) của ca: chỉ lưu số tệp vào bản nháp.
  // Không lưu/hiện tên tệp gốc (ảnh viết tay lẫn phiếu xét nghiệm) vì tên tệp có thể chứa họ tên bệnh nhân
  const handleHandwritingFileAccepted = useCallback((id, files) => updateUnlockedDraftById(id, { handwritingFileName: `${files.length} tệp`, handwritingStatus: "Đã chọn tệp" }), [updateUnlockedDraftById]);
  const handleHandwritingFileCleared = useCallback((id) => updateUnlockedDraftById(id, { handwritingFileName: "", handwritingStatus: "Chưa có ảnh" }), [updateUnlockedDraftById]);
  const handleHandwritingRecognized = useCallback((id, handwritingText) => updateUnlockedDraftById(id, { handwritingText, handwritingStatus: "Chờ bác sĩ xác nhận" }), [updateUnlockedDraftById]);
  const handleLabFileAccepted = useCallback((id, file) => updateUnlockedDraftById(id, { labFileName: formatNeutralFileLabel(1, file?.size), labStatus: "Đã chọn tệp" }), [updateUnlockedDraftById]);
  const handleLabFileCleared = useCallback(
    (id) => updateUnlockedDraftById(id, (prev) => ({ ...prev, labFileName: "", labStatus: prev.labItems.length > 0 ? (prev.labStatus === "Đã chọn tệp" ? "Chờ bác sĩ xác nhận" : prev.labStatus) : "Không bắt buộc" })),
    [updateUnlockedDraftById]
  );
  const handleLabRecognized = useCallback((id, labItems) => updateUnlockedDraftById(id, { labItems, labStatus: "Chờ bác sĩ xác nhận", labNote: LAB_DEFAULT_NOTE }), [updateUnlockedDraftById]);

  // Cập nhật nháp cùng trạng thái tự ghép: compute nhận dữ liệu mới nhất của ca; chỉ ghi khi có thay đổi, bỏ qua khi ca khóa
  const applySyncedDraft = useCallback((id, compute) => {
    const latest = draftStateRef.current[id] ?? createEmptyCaseDraft();
    if (!id || isCaseLockedForEditing(latest.workflowStatus)) return null;
    const { draft, sync } = compute(latest);
    if ((sync ?? null) !== (latest.draftSync ?? null)) updateUnlockedDraftById(id, { draftSync: sync });
    if (draft !== latest.mergedDraft) dispatchWorkflow(id, { type: "EDIT_DRAFT", text: draft });
    return { draft, sync };
  }, [dispatchWorkflow, updateUnlockedDraftById]);
  const handleMergedDraftChange = useCallback((value) => dispatchWorkflow(currentCaseId, { type: "EDIT_DRAFT", text: value }), [currentCaseId, dispatchWorkflow]);

  // Điền dữ liệu mẫu cho từng khối nguồn nếu ca chưa khóa và luồng tương ứng đang rảnh
  const fillSample = useCallback(
    (kind, guards = {}) => {
      if (isLocked) return;
      if (kind === "speech" && sampleSources?.speech && !guards.isRecorderBusy) {
        updateCurrentCaseDraft({ speechText: sampleSources.speech });
        guards.onResetSpeechStatus?.();
        return onNotifyRef.current?.("Đã điền lời trao đổi mẫu.");
      }
      if (kind === "handwriting" && sampleSources?.handwriting && !guards.isHandwritingReading) {
        guards.onResetHandwriting?.();
        updateCurrentCaseDraft({ handwritingText: sampleSources.handwriting, handwritingStatus: "Đã điền mẫu" });
        return onNotifyRef.current?.("Đã điền ghi chú viết tay mẫu.");
      }
      if (kind === "lab" && !guards.isLabReading) {
        guards.onResetLab?.();
        updateCurrentCaseDraft({ labItems: sampleSources?.labs ?? [], labStatus: "Đã điền phiếu mẫu", labNote: LAB_DEFAULT_NOTE });
        return onNotifyRef.current?.("Đã điền phiếu xét nghiệm mẫu.");
      }
      if (kind === "doctorNote" && sampleSources?.doctorNote) {
        updateCurrentCaseDraft({ doctorNote: sampleSources.doctorNote });
        onNotifyRef.current?.("Đã điền ghi chú bác sĩ mẫu.");
      }
    },
    [isLocked, sampleSources, updateCurrentCaseDraft]
  );

  // Xóa dữ liệu phiếu xét nghiệm của ca đang mở nếu chưa bị khóa
  const clearLabDraft = useCallback(() => {
    if (isLocked) return;
    updateCurrentCaseDraft({ labFileName: "", labStatus: "Không bắt buộc", labItems: [], labNote: "" });
    onNotifyRef.current?.("Đã xóa dữ liệu phiếu xét nghiệm.");
  }, [isLocked, updateCurrentCaseDraft]);

  // Các hành động chuyển 5 trạng thái hồ sơ trong phiên làm việc
  const saveDraft = useCallback(() => {
    const timeLabel = formatCurrentTimeHHMM();
    return dispatchWorkflow(currentCaseId, { type: "SAVE_DRAFT", timestamp: timeLabel }, `Đã lưu bản nháp lúc ${timeLabel}.`);
  }, [currentCaseId, dispatchWorkflow]);

  const submitForReview = useCallback(
    () => dispatchWorkflow(currentCaseId, { type: "SUBMIT_REVIEW" }, "Hồ sơ đã chuyển sang Chờ bác sĩ duyệt và khóa chỉnh sửa."),
    [currentCaseId, dispatchWorkflow]
  );

  const toggleApprovalConfirm = useCallback(
    (checked) => dispatchWorkflow(currentCaseId, { type: "TOGGLE_APPROVAL_CONFIRM", checked }),
    [currentCaseId, dispatchWorkflow]
  );

  const returnForRevision = useCallback(
    (fromApproved = false) =>
      dispatchWorkflow(
        currentCaseId,
        { type: "RETURN_FOR_REVISION" },
        fromApproved ? "Đã mở khóa chỉnh sửa và hủy xác nhận ký trước đó." : "Đã trả hồ sơ về trạng thái Cần chỉnh sửa."
      ),
    [currentCaseId, dispatchWorkflow]
  );

  const approveAndSign = useCallback(
    (doctorLabel) => {
      const timeLabel = formatCurrentTimeHHMM();
      return dispatchWorkflow(
        currentCaseId,
        { type: "APPROVE_AND_SIGN", timestamp: timeLabel, doctorLabel },
        `Đã duyệt & ký hồ sơ lúc ${timeLabel}.`
      );
    },
    [currentCaseId, dispatchWorkflow]
  );

  const markWordExported = useCallback(
    (targetCaseId) => dispatchWorkflow(targetCaseId, { type: "MARK_EXPORTED", timestamp: formatCurrentTimeHHMM() }),
    [dispatchWorkflow]
  );

  return {
    activeCaseId, setActiveCaseId, currentCase, currentCaseId, currentSampleSpeech, currentDraft, isLocked,
    getCurrentSpeechText, updateUnlockedDraftById, updateCurrentCaseDraft, handleTranscriptChange,
    handleHandwritingFileAccepted, handleHandwritingFileCleared, handleHandwritingRecognized,
    handleLabFileAccepted, handleLabFileCleared, handleLabRecognized,
    applySyncedDraft, handleMergedDraftChange, fillSample, clearLabDraft,
    saveDraft, submitForReview, toggleApprovalConfirm, returnForRevision, approveAndSign, markWordExported,
  };
}
