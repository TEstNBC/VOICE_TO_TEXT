// Tiện ích xử lý chữ nói (Soniox) cho trang Hỏi bệnh. Thuần JS, không React, không log nội dung.

import { normalizeNoAccent } from "../merge/pii-and-rx-guard.js";

export const SILENCE_MS_DEFAULT = 1200;

// Bỏ nhãn "[Người nói X]:" do transcript-assembler gắn, gom khoảng trắng
export function stripSpeakerLabels(text) {
  return String(text ?? "")
    .replace(/\[Người nói[^\]]*\]\s*:?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Chuẩn hoá để so khớp: bỏ nhãn, bỏ dấu, bỏ dấu câu, chữ thường
function normalizeSpoken(text) {
  return normalizeNoAccent(stripSpeakerLabels(text))
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Chỉ chọn_một: CẢ câu nói phải bằng đúng một keyword của đúng MỘT đáp án, ngược lại trả null
export function matchSpokenOption(question, text) {
  if (!question || question.kind !== "chon_mot" || !Array.isArray(question.options)) return null;
  const spoken = normalizeSpoken(text);
  if (!spoken) return null;
  const matched = new Set();
  for (const option of question.options) {
    const keywords = Array.isArray(option.keywords) ? option.keywords : [];
    if (keywords.some((k) => normalizeSpoken(k) === spoken)) matched.add(option.id);
  }
  return matched.size === 1 ? [...matched][0] : null;
}

export function isSilenceElapsed({ lastChangeAt, now, silenceMs = SILENCE_MS_DEFAULT } = {}) {
  if (lastChangeAt === null || lastChangeAt === undefined) return false;
  return now - lastChangeAt >= silenceMs;
}

// Soniox trả chuỗi DỒN của cả phiên, nên cắt theo từng câu bằng một "mốc" (vị trí ký tự).
export function createSpeechSegmenter() {
  let boundary = 0; // mốc: chữ trước mốc thuộc câu cũ
  let lastLen = 0; // độ dài chuỗi đầy đủ lần gần nhất
  let lastText = ""; // chữ câu hiện tại lần gần nhất (để biết có đổi không)

  return {
    update(fullText, { discard = false } = {}) {
      const full = String(fullText ?? "");
      lastLen = full.length;
      if (discard) {
        // Đang đọc to bằng loa: bỏ hết chữ nghe được, dời mốc tới cuối
        boundary = full.length;
        lastText = "";
        return { text: "", changed: false };
      }
      // Phần tạm thời bị Soniox thay làm chuỗi ngắn lại: kéo mốc về cuối chuỗi
      if (full.length < boundary) boundary = full.length;
      const text = stripSpeakerLabels(full.slice(boundary));
      const changed = text !== lastText;
      lastText = text;
      return { text, changed };
    },
    // Sang câu mới: mốc = cuối chuỗi đã thấy gần nhất, xoá chữ hiện tại
    markBoundary() {
      boundary = lastLen;
      lastText = "";
    },
    // Mở lại phiên mic mới: chuỗi bắt đầu lại từ 0
    resetSession() {
      boundary = 0;
      lastLen = 0;
      lastText = "";
    },
  };
}
