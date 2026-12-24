"use client";

// Thao tác của bác sĩ trên các khối nguồn: tự sửa lời trao đổi, điền mẫu và xóa phiếu xét nghiệm.

export function useSourceActions({ drafts, recorder, handwritingOcr, labOcr, setSpeechStatusLabel }) {
  // Cập nhật ô lời trao đổi khi bác sĩ tự chỉnh sửa trực tiếp
  function handleManualSpeechChange(speechText) {
    drafts.updateCurrentCaseDraft({ speechText });
    if (!recorder.isBusy && !speechText.trim()) setSpeechStatusLabel("");
  }

  // Điền dữ liệu mẫu cho từng khối nguồn khi ca chưa khóa và luồng tương ứng đang rảnh
  function handleFillSample(kind) {
    drafts.fillSample(kind, {
      isRecorderBusy: recorder.isBusy,
      isHandwritingReading: handwritingOcr.isReading,
      isLabReading: labOcr.isReading,
      onResetSpeechStatus: () => setSpeechStatusLabel(""),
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

  return { handleManualSpeechChange, handleFillSample, handleClearLab };
}
