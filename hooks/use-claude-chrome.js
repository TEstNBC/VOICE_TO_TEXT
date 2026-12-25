"use client";

// Hook điều phối Khu vực cho Claude: tạo/sao chép câu lệnh, hậu kiểm 3 ô kết quả và nối vào ca khám đang mở.
// Không dùng window.confirm (tránh treo tiện ích), không gọi mạng, không dùng localStorage.

import { useState } from "react";
import { buildChromePrompt } from "@/lib/claude-chrome/chrome-prompt";
import {
  readHandwritingResult,
  readLabResult,
  readSymptomResult,
} from "@/lib/claude-chrome/chrome-results";
import { formatLabStatus, formatSymptomStatus } from "@/lib/claude-chrome/status-messages";
import { buildSymptomState } from "@/lib/symptoms/symptom-selection";

const EMPTY_BOX = { raw: "", statusMessage: "", errorMessage: "", pendingRaw: null };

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
  hasHandwriting = false,
  hasLab = false,
  onHandwritingRecognized,
  onLabRecognized,
  onUpdateDraftById,
}) {
  const [boxes, setBoxes] = useState(createInitialBoxes);
  const [copyStatus, setCopyStatus] = useState("");
  const [showPromptFallback, setShowPromptFallback] = useState(false);

  const speechText = currentDraft?.speechText ?? "";
  const isAllDisabled = Boolean(isLocked || isSourceBusy);
  const isSymptomDisabled = Boolean(isAllDisabled || isRecordingBusy || !speechText.trim());
  const promptText = buildChromePrompt({ caseId, speechText, hasHandwriting, hasLab });

  // Kiểm tra mục đích trên ca khám đã có dữ liệu sẵn hay chưa để hỏi xác nhận ngay dưới ô
  function hasExistingTargetData(kind) {
    if (kind === "handwriting") return Boolean(currentDraft?.handwritingText?.trim());
    if (kind === "lab") return Array.isArray(currentDraft?.labItems) && currentDraft.labItems.length > 0;
    if (kind === "symptom") return Array.isArray(currentDraft?.symptoms?.items) && currentDraft.symptoms.items.length > 0;
    return false;
  }

  // Phân tích dữ liệu thô và tạo hàm ghi tương ứng cho từng loại ô
  function evaluateBox(kind, rawValue) {
    if (kind === "handwriting") {
      const res = readHandwritingResult(rawValue);
      if (!res.ok) return res;
      return {
        ok: true,
        statusMessage: "Đã nhận kết quả chữ viết tay. Hãy đối chiếu với ảnh gốc ở mục 2.",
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
    const res = readSymptomResult(rawValue, speechText);
    if (!res.ok) return res;
    const nextSymptoms = buildSymptomState({ sourceText: speechText, mode: "live", items: res.items });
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
      [kind]: { raw: value, statusMessage: "", errorMessage: "", pendingRaw: null },
    }));
  }

  // Bấm "Dùng kết quả": kiểm lỗi trước, đích đã có dữ liệu thì hỏi thay thế (chỉ bác sĩ bấm), xong thì xóa ô
  function applyBox(kind, { replaceConfirmed = false } = {}) {
    if (!caseId || isKindDisabled(kind)) return;
    const currentRaw = boxes[kind].raw;
    const evaluated = evaluateBox(kind, currentRaw);
    let nextBox = { raw: "", errorMessage: "", statusMessage: evaluated.statusMessage, pendingRaw: null };

    if (!evaluated.ok) {
      nextBox = { raw: currentRaw, errorMessage: evaluated.error, statusMessage: "", pendingRaw: null };
    } else if (hasExistingTargetData(kind) && !replaceConfirmed) {
      nextBox = { raw: currentRaw, errorMessage: "", statusMessage: "", pendingRaw: currentRaw };
    } else {
      evaluated.commit();
    }
    setBoxes((prev) => ({ ...prev, [kind]: nextBox }));
  }

  const confirmReplace = (kind) => applyBox(kind, { replaceConfirmed: true });

  // Bác sĩ bấm "Giữ cái cũ" để không ghi đè dữ liệu hiện có
  function cancelReplace(kind) {
    setBoxes((prev) => ({
      ...prev,
      [kind]: { ...prev[kind], pendingRaw: null, errorMessage: "", statusMessage: "Đã giữ dữ liệu cũ." },
    }));
  }

  // Sao chép câu lệnh vào clipboard; nếu trình duyệt chặn thì mở ô chỉ đọc để chép tay
  async function copyPrompt() {
    if (!promptText) return;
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
  };
}
