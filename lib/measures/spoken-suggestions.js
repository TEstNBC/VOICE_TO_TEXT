// Chuyển số đo nghe được từ lời nói (spokenVitals) thành danh sách đề xuất chờ bác sĩ xác nhận.
// Hàm thuần, không lưu database hay trình duyệt; số ngoài khoảng MEASURE_RANGES hoặc cặp huyết áp sai thì bỏ qua.

import { extractVietYClinicalData } from "../merge/viet-y-extractor.js";
import { MEASURE_SOURCES, getMeasure } from "./measures-state.js";
import { MEASURE_RANGES, formatMeasure, isBpPair } from "./ranges.js";

const BP_SLOTS = [
  { key: "bpLeft", side: "left", label: "Huyết áp Trái" },
  { key: "bpRight", side: "right", label: "Huyết áp Phải" },
];

const THERMAL_SLOTS = [
  { key: "forehead", label: "Trán" },
  { key: "palm", label: "Lòng bàn tay" },
  { key: "sole", label: "Lòng bàn chân" },
];

const INTEGER_KINDS = new Set(["sys", "dia"]);

// Kiểm tra một số có nằm trong khoảng hợp lệ của MEASURE_RANGES hay không
function isValidValue(kind, value) {
  if (!Number.isFinite(value)) return false;
  if (INTEGER_KINDS.has(kind) && !Number.isInteger(value)) return false;
  const [min, max, excludeMin] = MEASURE_RANGES[kind];
  return !(value > max || value < min || (excludeMin && value === min));
}

const finiteVal = (entry) => (entry && Number.isFinite(entry.value) ? entry.value : null);
const sourceName = (entry) => (entry?.source ? MEASURE_SOURCES[entry.source] ?? "" : "");
const withSource = (text, sources) => {
  const unique = [...new Set(sources.filter(Boolean))];
  return unique.length > 0 ? `${text} (${unique.join(", ")})` : text;
};

// Tạo đề xuất huyết áp cho một bên tay; trả null nếu không hợp lệ hoặc trùng số đang có
function buildBpSuggestion(slot, item, measures) {
  if (!item || !isValidValue("sys", item.sys) || !isValidValue("dia", item.dia) || !isBpPair(item.sys, item.dia)) {
    return null;
  }
  const sysPath = ["bp", slot.side, "sys"];
  const diaPath = ["bp", slot.side, "dia"];
  const curSysEntry = getMeasure(measures, sysPath);
  const curDiaEntry = getMeasure(measures, diaPath);
  const curSys = finiteVal(curSysEntry);
  const curDia = finiteVal(curDiaEntry);

  // Đủ cả hai số và trùng khít với số nghe được: không cần đề xuất
  if (curSys === item.sys && curDia === item.dia) return null;

  let current = "";
  if (curSys !== null && curDia !== null) {
    current = withSource(`${curSys}/${curDia}`, [sourceName(curSysEntry), sourceName(curDiaEntry)]);
  } else if (curSys !== null) {
    current = withSource(`tâm thu ${curSys}`, [sourceName(curSysEntry)]);
  } else if (curDia !== null) {
    current = withSource(`tâm trương ${curDia}`, [sourceName(curDiaEntry)]);
  }

  return {
    key: slot.key,
    label: slot.label,
    display: `${item.sys}/${item.dia} mmHg`,
    entries: [[sysPath, item.sys], [diaPath, item.dia]],
    current,
    changedFrom: item.changed && item.previous ? String(item.previous) : "",
  };
}

// Tạo đề xuất nhiệt độ cho một vùng; trả null nếu không hợp lệ hoặc trùng số đang có
function buildThermalSuggestion(slot, item, measures) {
  if (!item || !isValidValue("temp", item.value)) return null;
  const path = ["thermals", slot.key];
  const curEntry = getMeasure(measures, path);
  const curVal = finiteVal(curEntry);
  if (curVal === item.value) return null;

  return {
    key: slot.key,
    label: slot.label,
    display: `${formatMeasure(item.value)} °C`,
    entries: [[path, item.value]],
    current: curVal !== null ? withSource(formatMeasure(curVal), [sourceName(curEntry)]) : "",
    changedFrom: item.changed && item.previous ? String(item.previous) : "",
  };
}

// Dựng danh sách đề xuất theo thứ tự cố định từ đối tượng spokenVitals đã trích
export function buildSuggestionsFromVitals(spokenVitals, measures = null) {
  if (!spokenVitals || typeof spokenVitals !== "object") return [];
  const list = [];
  for (const slot of BP_SLOTS) {
    const suggestion = buildBpSuggestion(slot, spokenVitals[slot.key], measures);
    if (suggestion) list.push(suggestion);
  }
  for (const slot of THERMAL_SLOTS) {
    const suggestion = buildThermalSuggestion(slot, spokenVitals[slot.key], measures);
    if (suggestion) list.push(suggestion);
  }
  return list;
}

// Chỉ đọc từ speechText (không nhận ghi chú viết tay) và đối chiếu với số đang có trong measures
export function buildSpokenSuggestions(speechText, measures = null) {
  if (typeof speechText !== "string" || !speechText.trim()) return [];
  const { spokenVitals } = extractVietYClinicalData({ speechText });
  return buildSuggestionsFromVitals(spokenVitals, measures);
}

// Chữ ký giá trị của một đề xuất để so sánh khi bác sĩ bấm "Bỏ qua"
export function getSuggestionSignature(item) {
  if (!item || !Array.isArray(item.entries)) return "";
  return item.entries.map(([, value]) => String(value)).join("/");
}

// Ghi nhớ đã bỏ qua đúng vị trí và số đó; trả bản mới để dễ kiểm thử và cập nhật state React
export function dismissSuggestion(dismissed, item) {
  const base = dismissed && typeof dismissed === "object" ? dismissed : {};
  if (!item?.key) return base;
  return { ...base, [item.key]: getSuggestionSignature(item) };
}

// Ẩn đề xuất trùng đúng vị trí và số đã bỏ qua; nếu bác sĩ nói số khác thì đề xuất mới lại hiện
export function filterVisibleSuggestions(suggestions, dismissed) {
  if (!Array.isArray(suggestions)) return [];
  if (!dismissed || typeof dismissed !== "object") return suggestions;
  return suggestions.filter((item) => dismissed[item.key] !== getSuggestionSignature(item));
}
