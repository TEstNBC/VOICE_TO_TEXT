"use client";

// Hook điều phối Khu vực cho Claude: tạo/sao chép câu lệnh, hậu kiểm 3 ô kết quả và nối vào ca khám đang mở.
// Không dùng hộp xác nhận của trình duyệt (tránh treo tiện ích), không gọi mạng, không lưu trữ cục bộ.

import { useState } from "react";
import { buildChromePrompt } from "@/lib/claude-chrome/chrome-prompt";
import {
  readHandwritingResult,
  readLabResult,
  readSymptomResult,
} from "@/lib/claude-chrome/chrome-results";
import { takeCaseCode } from "@/lib/claude-chrome/case-code";
import {
  buildConfirmMessage,
  formatHandwritingStatus,
  formatLabStatus,
  formatSymptomStatus,
} from "@/lib/claude-chrome/status-messages";
import { buildSymptomState } from "@/lib/symptoms/symptom-selection";

const EMPTY_BOX = { raw: "", statusMessage: "", errorMessage: "", confirmMessage: "" };

function createInitialBoxes() {
  return {
    handwriting: { ...EMPTY_BOX },
    lab: { ...EMPTY_BOX },
    symptom: { ...EMPTY_BOX },
  };
}

// Hook quản lý trạng thái 3 ô nhận kết quả và ghi vào ca đang mở qua các hàm chuẩn sẵn có
export function useClaudeChrome({
  caseId,
  currentDraft,
  isLocked = false,
  isSourceBusy = false,
  isRecordingBusy = false,
  handwritingCount = 0,
  hasLab = false,
  onHandwritingRecognized,
  onLabRecognized,
  onUpdateDraftById,
}) {
  const [boxes, setBoxes] = useState(createInitialBoxes);
  const [copyStatus, setCopyStatus] = useState("");
  // Lời trao đổi lúc sao chép câu lệnh; null = chưa sao chép (dán tay)
  const [copiedSpeech, setCopiedSpeech] = useState(null);
  const [showPromptFallback, setShowPromptFallback] = useState(false);

  const speechText = currentDraft?.speechText ?? "";
  const isAllDisabled = Boolean(isLocked || isSourceBusy);
  const isSymptomDisabled = Boolean(isAllDisabled || isRecordingBusy || !speechText.trim());
  const promptText = buildChromePrompt({ caseId, speechText, hasHandwriting: handwritingCount > 0, handwritingCount, hasLab });

  // Kiểm tra mục đích trên ca khám đã có dữ liệu sẵn hay chưa để hỏi xác nhận ngay dưới ô
  function hasExistingTargetData(kind) {
    if (kind === "handwriting") return Boolean(currentDraft?.handwritingText?.trim());
    if (kind === "lab") return Array.isArray(currentDraft?.labItems) && currentDraft.labItems.length > 0;
    if (kind === "symptom") return Array.isArray(currentDraft?.symptoms?.items) && currentDraft.symptoms.items.length > 0;
    return false;
  }

  // Phân tích dữ liệu thô và tạo hàm ghi tương ứng cho từng loại ô
  function evaluateBox(kind, rawValue, hasCaseCode) {
    if (kind === "handwriting") {
      const res = readHandwritingResult(rawValue);
      if (!res.ok) return res;
      return {
        ok: true,
        statusMessage: formatHandwritingStatus(res.isTooLong),
        commit: () => onHandwritingRecognized?.(caseId, res.text),
      };
    }
    if (kind === "lab") {
      const res = readLabResult(rawValue);
      if (!res.ok) return res;
      return {
        ok: true,
        statusMessage: formatLabStatus(res.items.length, res.skipped),
        commit: () => onLabRecognized?.(caseId, res.items),
      };
    }
    // Lời nói thêm sau khi sao chép chưa được Claude đọc; nhận kết quả cũ sẽ làm mất phần đó khỏi nháp
    // Kết quả có mã ca là do Claude làm; đổi ca rồi quay lại thì bản ghi nhớ đã mất nên cũng phải sao chép lại
    const isSpeechOutdated = copiedSpeech === null ? hasCaseCode : copiedSpeech !== speechText;
    if (isSpeechOutdated) {
      return { ok: false, error: "Không chắc kết quả này khớp lời trao đổi hiện tại (lời đã đổi hoặc bạn đã chuyển ca sau khi sao chép câu lệnh). Hãy sao chép lại câu lệnh và cho Claude làm lại." };
    }
    const res = readSymptomResult(rawValue, speechText);
    if (!res.ok) return res;
    const nextSymptoms = buildSymptomState({ sourceText: speechText, mode: "live", items: res.items });
    if (!nextSymptoms && hasExistingTargetData("symptom")) {
      return { ok: true, keepOld: true, statusMessage: "Không tìm thấy triệu chứng nào trong kết quả mới, giữ danh sách cũ." };
    }
    return {
      ok: true,
      statusMessage: formatSymptomStatus(nextSymptoms, res.skipped),
      commit: () => onUpdateDraftById?.(caseId, { symptoms: nextSymptoms }),
    };
  }

  function isKindDisabled(kind) {
    return kind === "symptom" ? isSymptomDisabled : isAllDisabled;
  }

  // Cập nhật nội dung người dùng hoặc Claude gõ vào ô, xóa cảnh báo cũ của ô đó
  function setBoxRaw(kind, value) {
    setBoxes((prev) => ({
      ...prev,
      [kind]: { ...EMPTY_BOX, raw: value },
    }));
  }

  // Bấm "Dùng kết quả": kiểm lỗi trước, đích đã có dữ liệu thì hỏi thay thế (chỉ bác sĩ bấm), xong thì xóa ô
  function applyBox(kind, { replaceConfirmed = false } = {}) {
    if (!caseId || isKindDisabled(kind)) return;
    const currentRaw = boxes[kind].raw;
    const caseCheck = takeCaseCode(currentRaw, caseId);
    const evaluated = caseCheck.ok ? evaluateBox(kind, caseCheck.text, caseCheck.hasCaseCode) : caseCheck;
    const confirmMessage = replaceConfirmed || !evaluated.ok || evaluated.keepOld
      ? ""
      : buildConfirmMessage({ caseId, hasCaseCode: caseCheck.hasCaseCode, hasExisting: hasExistingTargetData(kind) });
    let nextBox = { ...EMPTY_BOX, statusMessage: evaluated.statusMessage };

    if (!evaluated.ok) {
      nextBox = { ...EMPTY_BOX, raw: currentRaw, errorMessage: evaluated.error };
    } else if (confirmMessage) {
      nextBox = { ...EMPTY_BOX, raw: currentRaw, confirmMessage };
    } else {
      evaluated.commit?.();
    }
    setBoxes((prev) => ({ ...prev, [kind]: nextBox }));
  }

  const confirmReplace = (kind) => applyBox(kind, { replaceConfirmed: true });

  // Bác sĩ bấm "Giữ cái cũ" / "Không dùng": không ghi gì vào ca
  function cancelReplace(kind) {
    setBoxes((prev) => ({
      ...prev,
      [kind]: { ...prev[kind], confirmMessage: "", errorMessage: "", statusMessage: "Chưa ghi gì, dữ liệu của ca giữ nguyên." },
    }));
  }

  // Ghi nhớ lời đã gửi cho Claude, cả khi bác sĩ tự chép từ ô chỉ đọc
  function markPromptCopied() {
    setCopiedSpeech(speechText);
  }

  // Sao chép câu lệnh vào clipboard; nếu trình duyệt chặn thì mở ô chỉ đọc để chép tay
  async function copyPrompt() {
    if (!promptText) return;
    markPromptCopied();
    try {
      if (typeof navigator === "undefined" || typeof navigator.clipboard?.writeText !== "function") {
        throw new Error("Clipboard blocked");
      }
      await navigator.clipboard.writeText(promptText);
      setShowPromptFallback(false);
      setCopyStatus("Đã sao chép câu lệnh cho Claude.");
    } catch {
      setShowPromptFallback(true);
      setCopyStatus("Không tự sao chép được. Hãy chép câu lệnh trong ô chỉ đọc bên dưới.");
    }
  }

  return {
    boxes,
    promptText,
    copyStatus,
    showPromptFallback,
    isAllDisabled,
    isSymptomDisabled,
    setBoxRaw,
    applyBox,
    confirmReplace,
    cancelReplace,
    copyPrompt,
    markPromptCopied,
  };
}
