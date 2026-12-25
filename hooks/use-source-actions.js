"use client";

// Thao tác của bác sĩ trên các khối nguồn: tự sửa lời trao đổi, tích chọn triệu chứng, điền mẫu và xóa phiếu xét nghiệm.

import { toggleSymptomKeep } from "@/lib/symptoms/symptom-selection";

export function useSourceActions({ drafts, recorder, handwritingOcr, labOcr, symptoms, setSpeechStatusLabel }) {
  // Cập nhật ô lời trao đổi khi bác sĩ tự chỉnh sửa trực tiếp
  function handleManualSpeechChange(speechText) {
    drafts.updateCurrentCaseDraft({ speechText });
    if (!speechText.trim()) {
      if (!recorder.isBusy) setSpeechStatusLabel("");
      symptoms?.clearMessages?.();
    }
  }

  // Đảo trạng thái giữ/bỏ của một dòng triệu chứng trong ca đang mở
  function handleToggleSymptom(itemId) {
    drafts.updateCurrentCaseDraft((prev) => ({ ...prev, symptoms: toggleSymptomKeep(prev.symptoms, itemId) }));
  }

  // Điền dữ liệu mẫu cho từng khối nguồn khi ca chưa khóa và luồng tương ứng đang rảnh
  function handleFillSample(kind) {
    drafts.fillSample(kind, {
      isRecorderBusy: recorder.isBusy || symptoms?.isExtracting,
      isHandwritingReading: handwritingOcr.isReading,
      isLabReading: labOcr.isReading,
      onResetSpeechStatus: () => { setSpeechStatusLabel(""); symptoms?.clearMessages?.(); },
      onResetHandwriting: () => { handwritingOcr.clearError(); handwritingOcr.resetOcrMeta(); },
      onResetLab: () => { labOcr.clearError(); labOcr.resetOcrMeta(); },
    });
  }

  // Xóa dữ liệu phiếu xét nghiệm của ca đang mở nếu hồ sơ chưa bị khóa
  function handleClearLab() {
    if (drafts.isLocked) return;
    labOcr.clearLabFile();
    drafts.clearLabDraft();
  }

  return { handleManualSpeechChange, handleToggleSymptom, handleFillSample, handleClearLab };
}
