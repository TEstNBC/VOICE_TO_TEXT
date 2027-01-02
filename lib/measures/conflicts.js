// So số bác sĩ nhập với số đọc từ ghi chú. Khác nhau thì nháp dùng số nhập và khối Số đo hiện cảnh báo.

import { VIET_Y_PI_MERIDIANS, extractVietYClinicalData } from "../merge/viet-y-extractor.js";
import { formatMeasure, isBpPair } from "./ranges.js";

const val = (entry) => (entry && Number.isFinite(entry.value) ? entry.value : null);
const SIDE = { left: "Trái", right: "Phải" };
const ZONE = { forehead: "Trán", palm: "Lòng bàn tay", sole: "Lòng bàn chân" };
const PR_UNIT_RE = /\s*(?:l\/p|bpm|lần\/phút|nhịp\/phút)\s*$/iu;

// Ghép các nhãn phụ (chưa chắc, không rõ tay) vào một cặp ngoặc duy nhất, cách nhau bởi dấu phẩy
const withTags = (text, ...tags) => {
  const list = tags.filter(Boolean);
  return list.length ? `${text} (${list.join(", ")})` : text;
};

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
    const raw = String(rawNoted ?? "").trim();
    if (!raw) return;
    const noted = parseNoteBp(raw);
    if (noted) {
      if (noted.text !== entered) {
        out.push(`${label}: ghi chú ghi ${withTags(noted.text, noted.uncertain && "chưa chắc")}, khác số vừa nhập ${entered}`);
      }
      return;
    }
    // Ghi chú có chữ nhưng không đọc được thành cặp số: báo bằng nguyên văn
    if (raw !== entered) out.push(`${label}: ghi chú ghi ${raw}, khác số vừa nhập ${entered}`);
  };
  const warnNum = (label, noted, entered) => {
    if (entered !== null && noted && noted.value !== entered) {
      out.push(`${label}: ghi chú ghi ${withTags(formatMeasure(noted.value), noted.uncertain && "chưa chắc")}, khác số vừa nhập ${formatMeasure(entered)}`);
    }
  };
  const warnHr = (label, rawNoted, entered) => {
    const raw = String(rawNoted ?? "").trim();
    if (!raw || entered === null) return;
    const noted = parseNoteNumber(raw, { stripPrUnit: true });
    if (noted) {
      warnNum(label, noted, entered);
      return;
    }
    // Ghi chú nhịp tim có chữ lạ (vd [7x?], [76 hoặc 78?]) không đọc được thành số: báo nguyên văn
    out.push(`${label}: ghi chú ghi ${raw}, khác số vừa nhập ${formatMeasure(entered)}`);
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
      warnHr(`Nhịp tim ${SIDE[side]}`, note[`hr${key}`], val(hr));
    }
  }
  // Số chung trong ghi chú (không rõ tay): cảnh báo nếu khác mọi tay bác sĩ đã nhập; chữ lạ không đọc được thành số thì báo nguyên văn
  const rawBpGeneral = String(note.bpGeneral ?? "").trim();
  if (rawBpGeneral && enteredBp.length > 0) {
    const bpGeneral = parseNoteBp(rawBpGeneral);
    if (bpGeneral) {
      if (!enteredBp.includes(bpGeneral.text)) {
        out.push(`Huyết áp: ghi chú ghi ${withTags(bpGeneral.text, bpGeneral.uncertain && "chưa chắc", "không rõ tay")}, khác số vừa nhập`);
      }
    } else if (!enteredBp.includes(rawBpGeneral)) {
      out.push(`Huyết áp: ghi chú ghi ${withTags(rawBpGeneral, "không rõ tay")}, khác số vừa nhập`);
    }
  }
  const rawHrGeneral = String(note.hrGeneral ?? "").trim();
  if (rawHrGeneral && enteredHr.length > 0) {
    const hrGeneral = parseNoteNumber(rawHrGeneral, { stripPrUnit: true });
    if (hrGeneral) {
      if (!enteredHr.includes(hrGeneral.value)) {
        out.push(`Nhịp tim: ghi chú ghi ${withTags(formatMeasure(hrGeneral.value), hrGeneral.uncertain && "chưa chắc", "không rõ tay")}, khác số vừa nhập`);
      }
    } else {
      out.push(`Nhịp tim: ghi chú ghi ${withTags(rawHrGeneral, "không rõ tay")}, khác số vừa nhập`);
    }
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
