// Quản lý trạng thái tích chọn triệu chứng trên trình duyệt và kiểm tra mảng keptSymptoms gửi lên server.
// Xuất getKeptSymptoms, isSymptomsStale, buildSymptomState, toggleSymptomKeep và normalizeKeptSymptomsPayload.

import { SYMPTOM_MAX_ITEMS, SYMPTOM_MAX_TEXT_LEN } from "./constants.js";

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const INLINE_SOURCE_TAG_RE = /\[Nguồn:[^\]]*\]/gi;

// Kiểm tra lời trao đổi hiện tại đã thay đổi so với lúc bấm Tìm triệu chứng hay chưa
export function isSymptomsStale({ symptoms, speechText } = {}) {
  if (!symptoms || typeof symptoms !== "object" || !Array.isArray(symptoms.items)) return false;
  const currentSpeech = typeof speechText === "string" ? speechText : "";
  return symptoms.sourceText !== currentSpeech;
}

// Trả về mảng chữ triệu chứng đang được giữ, hoặc null khi chưa tìm / lời ghi âm đã đổi (quay về ghép từng câu)
export function getKeptSymptoms({ symptoms, speechText } = {}) {
  if (!symptoms || typeof symptoms !== "object" || !Array.isArray(symptoms.items)) return null;
  if (typeof symptoms.sourceText !== "string") return null;
  const currentSpeech = typeof speechText === "string" ? speechText : "";
  if (symptoms.sourceText !== currentSpeech) return null;

  return symptoms.items
    .filter((item) => item && item.keep === true && typeof item.text === "string" && item.text.trim() !== "")
    .map((item) => item.text.trim());
}

// Đóng gói danh sách triệu chứng từ API thành trạng thái lưu trong bộ nhớ ca khám (rỗng thì trả null)
export function buildSymptomState({ sourceText, mode, items } = {}) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const normalizedItems = items
    .filter((item) => item && typeof item.text === "string" && item.text.trim() && typeof item.quote === "string")
    .slice(0, SYMPTOM_MAX_ITEMS)
    .map((item, idx) => {
      const certain = item.certain === true;
      return {
        id: `sym_${idx + 1}`,
        text: item.text.trim().slice(0, SYMPTOM_MAX_TEXT_LEN),
        quote: item.quote.trim(),
        certain,
        keep: certain,
      };
    });
  if (normalizedItems.length === 0) return null;
  return {
    sourceText: typeof sourceText === "string" ? sourceText : "",
    mode: mode === "demo" ? "demo" : "live",
    items: normalizedItems,
  };
}

// Đảo trạng thái giữ/bỏ (keep) của một dòng triệu chứng theo id
export function toggleSymptomKeep(symptoms, itemId) {
  if (!symptoms || typeof symptoms !== "object" || !Array.isArray(symptoms.items)) return symptoms;
  return {
    ...symptoms,
    items: symptoms.items.map((item) => (item?.id === itemId ? { ...item, keep: !item.keep } : item)),
  };
}

// Xác thực trường keptSymptoms trong payload gộp hồ sơ: vắng mặt -> null; mảng chuỗi <= 40 dòng, mỗi dòng <= 200 ký tự
export function normalizeKeptSymptomsPayload(rawValue) {
  if (rawValue === undefined || rawValue === null) return { ok: true, value: null };
  if (!Array.isArray(rawValue)) {
    return { ok: false, status: 400, error: "Danh sách triệu chứng đã chọn phải là mảng chuỗi." };
  }
  if (rawValue.length > SYMPTOM_MAX_ITEMS) {
    return { ok: false, status: 400, error: `Danh sách triệu chứng đã chọn không được vượt quá ${SYMPTOM_MAX_ITEMS} dòng.` };
  }

  const cleaned = [];
  for (const item of rawValue) {
    if (typeof item !== "string") {
      return { ok: false, status: 400, error: "Mỗi triệu chứng đã chọn phải là chuỗi văn bản." };
    }
    if (item.length > SYMPTOM_MAX_TEXT_LEN) {
      return { ok: false, status: 400, error: `Mỗi triệu chứng đã chọn không được vượt quá ${SYMPTOM_MAX_TEXT_LEN} ký tự.` };
    }
    const singleLine = item
      .replace(CONTROL_CHARS_RE, "")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/^[-*•]\s+/, "")
      .replace(INLINE_SOURCE_TAG_RE, "")
      .replace(/\s+/g, " ")
      .trim();
    if (singleLine) cleaned.push(singleLine);
  }

  return { ok: true, value: cleaned };
}
