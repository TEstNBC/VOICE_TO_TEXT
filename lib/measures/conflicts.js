// So số bác sĩ nhập với số đọc từ ghi chú. Khác nhau thì nháp dùng số nhập và khối Số đo hiện cảnh báo.

import { VIET_Y_PI_MERIDIANS, extractVietYClinicalData } from "../merge/viet-y-extractor.js";
import { formatMeasure, isBpPair } from "./ranges.js";

const val = (entry) => (entry && Number.isFinite(entry.value) ? entry.value : null);
const SIDE = { left: "Trái", right: "Phải" };
const ZONE = { forehead: "Trán", palm: "Lòng bàn tay", sole: "Lòng bàn chân" };

// Đổi chuỗi số trong ghi chú sang Number để so bằng giá trị số, tránh lệch dấu phẩy và dấu chấm
function parseNoteNumber(raw) {
  const cleaned = String(raw ?? "").trim().replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

// Trả danh sách câu cảnh báo, ví dụ "Huyết áp Trái: ghi chú ghi 130/85, khác số vừa nhập 128/82"
export function findMeasureConflicts({ speechText = "", handwritingText = "", doctorNote = "" } = {}, measures) {
  if (!measures) return [];
  const { boTuChuan: note } = extractVietYClinicalData({ speechText, handwritingText, doctorNote });
  const out = [];
  const warn = (label, noted, entered) => {
    if (noted && noted !== entered) out.push(`${label}: ghi chú ghi ${noted}, khác số vừa nhập ${entered}`);
  };
  const warnNum = (label, noted, entered) => {
    if (entered !== null && Number.isFinite(noted) && noted !== entered) {
      out.push(`${label}: ghi chú ghi ${formatMeasure(noted)}, khác số vừa nhập ${formatMeasure(entered)}`);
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
      warn(`Huyết áp ${SIDE[side]}`, note[`bp${key}`], bp);
    }
    if (val(hr) !== null) {
      const hrText = String(val(hr));
      enteredHr.push(hrText);
      warn(`Nhịp tim ${SIDE[side]}`, note[`hr${key}`], hrText);
    }
  }
  // Số chung trong ghi chú (không rõ tay): cảnh báo nếu khác mọi tay bác sĩ đã nhập
  if (note.bpGeneral && enteredBp.length > 0 && !enteredBp.includes(note.bpGeneral)) {
    out.push(`Huyết áp: ghi chú ghi ${note.bpGeneral} (không rõ tay), khác số vừa nhập`);
  }
  if (note.hrGeneral && enteredHr.length > 0 && !enteredHr.includes(note.hrGeneral)) {
    out.push(`Nhịp tim: ghi chú ghi ${note.hrGeneral} (không rõ tay), khác số vừa nhập`);
  }

  warnNum("SpO2", parseNoteNumber(note.spo2.replace("%", "")), val(measures.spo2));
  for (const zone of Object.keys(ZONE)) {
    warnNum(ZONE[zone], note.thermals[zone]?.value, val(measures.thermals?.[zone]));
  }

  // So bảng PI 8 kinh (PI và PR hai bên) theo giá trị số
  const piByKey = new Map((note.piMeridians ?? []).map((row) => [row.key, row]));
  for (const meta of VIET_Y_PI_MERIDIANS) {
    const notedRow = piByKey.get(meta.key);
    const enteredRow = measures.pi?.[meta.key];
    if (!notedRow || !enteredRow) continue;
    for (const [side, short, cap] of [["left", "T", "Left"], ["right", "P", "Right"]]) {
      warnNum(`${meta.name} PI(${short})`, notedRow[side]?.value, val(enteredRow[side]?.pi));
      warnNum(`${meta.name} PR(${short})`, parseNoteNumber(notedRow[`pr${cap}`]), val(enteredRow[side]?.pr));
    }
  }
  return out;
}
