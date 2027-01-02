// So số bác sĩ nhập với số đọc từ ghi chú. Khác nhau thì nháp dùng số nhập và khối Số đo hiện cảnh báo.

import { VIET_Y_PI_MERIDIANS, extractVietYClinicalData } from "../merge/viet-y-extractor.js";
import { formatMeasure, isBpPair } from "./ranges.js";

const val = (entry) => (entry && Number.isFinite(entry.value) ? entry.value : null);
const SIDE = { left: "Trái", right: "Phải" };
const ZONE = { forehead: "Trán", palm: "Lòng bàn tay", sole: "Lòng bàn chân" };
const PR_UNIT_RE = /\s*(?:l\/p|bpm|lần\/phút|nhịp\/phút)\s*$/iu;

const markUncertain = (text, uncertain) => (uncertain ? `${text} (chưa chắc)` : text);

// Đọc số trong ghi chú (hỗ trợ dạng chưa chắc [..?] và bỏ đuôi đơn vị PR nếu có)
function parseNoteNumber(raw, { stripPrUnit = false } = {}) {
  let text = String(raw ?? "").normalize("NFC").trim();
  if (!text) return null;
  if (stripPrUnit) text = text.replace(PR_UNIT_RE, "").trim();
  const uncertainMatch = text.match(/^\[([^\]\n]+?)\?\]$/);
  const uncertain = Boolean(uncertainMatch);
  if (uncertainMatch) text = uncertainMatch[1].trim();
  if (stripPrUnit) text = text.replace(PR_UNIT_RE, "").trim();
  const cleaned = text.replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? { value, uncertain } : null;
}

// Đọc số từ ô có cấu trúc (nhiệt độ, PI): ưu tiên value, nếu là dạng chưa chắc [..?] thì đọc từ display
function parseStructuredNoteNumber(item) {
  if (!item) return null;
  if (Number.isFinite(item.value)) return { value: item.value, uncertain: false };
  return parseNoteNumber(item.display);
}

// Đọc cặp huyết áp trong ghi chú, gỡ vỏ [..?] để so đúng cặp số bên trong
function parseNoteBp(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const uncertain = /\[[^\]\n]+\?\]/.test(text);
  const unwrapped = text.replace(/\[([^\]\n]+?)\?\]/g, "$1").replace(/\s+/g, "");
  const m = unwrapped.match(/^(\d{2,3})\/(\d{2,3})$/);
  if (!m) return null;
  return { text: `${Number(m[1])}/${Number(m[2])}`, uncertain };
}

// Trả danh sách câu cảnh báo, ví dụ "Huyết áp Trái: ghi chú ghi 130/85, khác số vừa nhập 128/82"
export function findMeasureConflicts({ speechText = "", handwritingText = "", doctorNote = "" } = {}, measures) {
  if (!measures) return [];
  const { boTuChuan: note } = extractVietYClinicalData({ speechText, handwritingText, doctorNote });
  const out = [];
  const warnBp = (label, rawNoted, entered) => {
    const noted = parseNoteBp(rawNoted);
    if (noted && noted.text !== entered) {
      out.push(`${label}: ghi chú ghi ${markUncertain(noted.text, noted.uncertain)}, khác số vừa nhập ${entered}`);
    }
  };
  const warnNum = (label, noted, entered) => {
    if (entered !== null && noted && noted.value !== entered) {
      out.push(`${label}: ghi chú ghi ${markUncertain(formatMeasure(noted.value), noted.uncertain)}, khác số vừa nhập ${formatMeasure(entered)}`);
    }
  };

  const enteredBp = [];
  const enteredHr = [];
  for (const side of ["left", "right"]) {
    const { sys, dia, hr } = measures.bp?.[side] ?? {};
    const key = side === "left" ? "Left" : "Right";
    if (isBpPair(val(sys), val(dia))) {
      const bp = `${val(sys)}/${val(dia)}`;
      enteredBp.push(bp);
      warnBp(`Huyết áp ${SIDE[side]}`, note[`bp${key}`], bp);
    }
    if (val(hr) !== null) {
      enteredHr.push(val(hr));
      warnNum(`Nhịp tim ${SIDE[side]}`, parseNoteNumber(note[`hr${key}`], { stripPrUnit: true }), val(hr));
    }
  }
  // Số chung trong ghi chú (không rõ tay): cảnh báo nếu khác mọi tay bác sĩ đã nhập
  const bpGeneral = parseNoteBp(note.bpGeneral);
  if (bpGeneral && enteredBp.length > 0 && !enteredBp.includes(bpGeneral.text)) {
    out.push(`Huyết áp: ghi chú ghi ${markUncertain(bpGeneral.text, bpGeneral.uncertain)} (không rõ tay), khác số vừa nhập`);
  }
  const hrGeneral = parseNoteNumber(note.hrGeneral, { stripPrUnit: true });
  if (hrGeneral && enteredHr.length > 0 && !enteredHr.includes(hrGeneral.value)) {
    out.push(`Nhịp tim: ghi chú ghi ${markUncertain(formatMeasure(hrGeneral.value), hrGeneral.uncertain)} (không rõ tay), khác số vừa nhập`);
  }

  warnNum("SpO2", parseNoteNumber(note.spo2.replace("%", "")), val(measures.spo2));
  for (const zone of Object.keys(ZONE)) {
    warnNum(ZONE[zone], parseStructuredNoteNumber(note.thermals[zone]), val(measures.thermals?.[zone]));
  }

  // So bảng PI 8 kinh (PI và PR hai bên) theo giá trị số
  const piByKey = new Map((note.piMeridians ?? []).map((row) => [row.key, row]));
  for (const meta of VIET_Y_PI_MERIDIANS) {
    const notedRow = piByKey.get(meta.key);
    const enteredRow = measures.pi?.[meta.key];
    if (!notedRow || !enteredRow) continue;
    for (const [side, short, cap] of [["left", "T", "Left"], ["right", "P", "Right"]]) {
      warnNum(`${meta.name} PI(${short})`, parseStructuredNoteNumber(notedRow[side]), val(enteredRow[side]?.pi));
      warnNum(`${meta.name} PR(${short})`, parseNoteNumber(notedRow[`pr${cap}`], { stripPrUnit: true }), val(enteredRow[side]?.pr));
    }
  }
  return out;
}
