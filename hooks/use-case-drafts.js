"use client";

// Hook quản lý trạng thái bản nháp theo từng mã ca trong phiên làm việc của bác sĩ (không lưu DB ở giai đoạn 1).
// Tách toàn bộ logic cập nhật 4 nguồn, điền mẫu, xóa phiếu và lưu/gửi duyệt khỏi DoctorWorkspace.

import { useCallback, useEffect, useRef, useState } from "react";
import { createEmptyCaseDraft, formatCurrentTimeHHMM, formatFileSize } from "@/lib/doctor-workspace-helpers";
import { LAB_DEFAULT_NOTE } from "@/lib/labs/constants";

// Hook điều phối dữ liệu bản nháp theo từng ca khám và cập nhật an toàn theo đúng targetCaseId
export function useCaseDrafts({ cases = [], onNotify }) {
  const [activeCaseId, setActiveCaseId] = useState(() => cases[0]?.id ?? "");
  const [draftStateByCaseId, setDraftStateByCaseId] = useState({});

  const draftStateRef = useRef(draftStateByCaseId);
  const currentCaseIdRef = useRef("");
  const onNotifyRef = useRef(onNotify);

  const currentCase = cases.find((item) => item.id === activeCaseId) ?? cases[0] ?? null;
  const currentCaseId = currentCase?.id ?? "";
  const sampleSources = currentCase?.sampleSources;
  const currentSampleSpeech = sampleSources?.speech ?? "";
  const currentDraft = (currentCaseId && draftStateByCaseId[currentCaseId]) || createEmptyCaseDraft();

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

  // Cập nhật bản nháp theo đúng mã ca được chỉ định (tránh ghi nhầm khi đổi ca)
  const updateCaseDraftById = useCallback((targetCaseId, updater) => {
    if (!targetCaseId) return;
    setDraftStateByCaseId((prev) => {
      const existing = prev[targetCaseId] ?? createEmptyCaseDraft();
      const nextValue = typeof updater === "function" ? updater(existing) : { ...existing, ...updater };
      return { ...prev, [targetCaseId]: nextValue };
    });
  }, []);

  // Cập nhật nhanh bản nháp của ca đang mở trên màn hình
  const updateCurrentCaseDraft = useCallback(
    (updater) => updateCaseDraftById(currentCaseId, updater),
    [currentCaseId, updateCaseDraftById]
  );

  // Các callback ghi nhận kết quả từ ghi âm, OCR viết tay, xét nghiệm và gộp hồ sơ theo đúng targetCaseId
  const handleTranscriptChange = useCallback(
    (id, speechText) => updateCaseDraftById(id, { speechText }),
    [updateCaseDraftById]
  );
  const handleHandwritingFileAccepted = useCallback(
    (id, file) =>
      updateCaseDraftById(id, {
        handwritingFileName: `${file.name} · ${formatFileSize(file.size)}`,
        handwritingStatus: "Đã chọn ảnh",
      }),
    [updateCaseDraftById]
  );
  const handleHandwritingFileCleared = useCallback(
    (id) => updateCaseDraftById(id, { handwritingFileName: "", handwritingStatus: "Chưa có ảnh" }),
    [updateCaseDraftById]
  );
  const handleHandwritingRecognized = useCallback(
    (id, handwritingText) => updateCaseDraftById(id, { handwritingText, handwritingStatus: "Chờ bác sĩ xác nhận" }),
    [updateCaseDraftById]
  );
  const handleLabFileAccepted = useCallback(
    (id, file) =>
      updateCaseDraftById(id, { labFileName: `${file.name} · ${formatFileSize(file.size)}`, labStatus: "Đã chọn tệp" }),
    [updateCaseDraftById]
  );
  const handleLabFileCleared = useCallback(
    (id) =>
      updateCaseDraftById(id, (prev) => ({
        ...prev,
        labFileName: "",
        labStatus:
          prev.labItems.length > 0
            ? prev.labStatus === "Đã chọn tệp"
              ? "Chờ bác sĩ xác nhận"
              : prev.labStatus
            : "Không bắt buộc",
      })),
    [updateCaseDraftById]
  );
  const handleLabRecognized = useCallback(
    (id, labItems) =>
      updateCaseDraftById(id, { labItems, labStatus: "Chờ bác sĩ xác nhận", labNote: LAB_DEFAULT_NOTE }),
    [updateCaseDraftById]
  );
  const handleMergedDraftApplied = useCallback(
    (id, mergedDraft) =>
      updateCaseDraftById(id, { mergedDraft, draftStatus: mergedDraft.trim() ? "editing" : "empty" }),
    [updateCaseDraftById]
  );

  // Cập nhật nội dung và trạng thái khi bác sĩ sửa trực tiếp ô bản nháp tổng hợp
  const handleMergedDraftChange = useCallback(
    (value) =>
      updateCurrentCaseDraft((prev) => ({ ...prev, mergedDraft: value, draftStatus: value.trim() ? "editing" : "empty" })),
    [updateCurrentCaseDraft]
  );

  // Điền dữ liệu mẫu cho từng khối nguồn nếu luồng tương ứng không bận
  const fillSample = useCallback(
    (kind, guards = {}) => {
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
    [sampleSources, updateCurrentCaseDraft]
  );

  // Xóa dữ liệu phiếu xét nghiệm của ca đang mở trong phiên
  const clearLabDraft = useCallback(() => {
    updateCurrentCaseDraft({ labFileName: "", labStatus: "Không bắt buộc", labItems: [], labNote: "" });
    onNotifyRef.current?.("Đã xóa dữ liệu phiếu xét nghiệm.");
  }, [updateCurrentCaseDraft]);

  // Đánh dấu lưu nháp (kèm giờ HH:MM) hoặc gửi duyệt ngay trong bộ nhớ phiên
  const finalizeDraft = useCallback(
    (action) => {
      if (!currentDraft.mergedDraft.trim()) {
        return onNotifyRef.current?.(
          action === "save" ? "Hãy gộp hoặc nhập bản nháp trước." : "Hãy tạo bản nháp trước khi gửi duyệt."
        );
      }
      if (action === "save") {
        const timeLabel = formatCurrentTimeHHMM();
        updateCurrentCaseDraft({ draftStatus: "saved", savedAt: timeLabel });
        return onNotifyRef.current?.(`Đã lưu bản nháp trong phiên lúc ${timeLabel}.`);
      }
      updateCurrentCaseDraft({ draftStatus: "submitted" });
      onNotifyRef.current?.("Bản nháp đã chuyển sang chờ duyệt (trong phiên).");
    },
    [currentDraft.mergedDraft, updateCurrentCaseDraft]
  );

  return {
    activeCaseId,
    setActiveCaseId,
    currentCase,
    currentCaseId,
    currentSampleSpeech,
    currentDraft,
    getCurrentSpeechText,
    updateCurrentCaseDraft,
    handleTranscriptChange,
    handleHandwritingFileAccepted,
    handleHandwritingFileCleared,
    handleHandwritingRecognized,
    handleLabFileAccepted,
    handleLabFileCleared,
    handleLabRecognized,
    handleMergedDraftApplied,
    handleMergedDraftChange,
    fillSample,
    clearLabDraft,
    finalizeDraft,
  };
}
