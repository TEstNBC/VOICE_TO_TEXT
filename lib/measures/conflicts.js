// So số bác sĩ nhập với số đọc từ ghi chú. Khác nhau thì nháp dùng số nhập và khối Số đo hiện cảnh báo.

import { extractVietYClinicalData } from "../merge/viet-y-extractor.js";
import { formatMeasure, isBpPair } from "./ranges.js";

const val = (entry) => (entry && Number.isFinite(entry.value) ? entry.value : null);
const SIDE = { left: "Trái", right: "Phải" };
const ZONE = { forehead: "Trán", palm: "Lòng bàn tay", sole: "Lòng bàn chân" };

// Trả danh sách câu cảnh báo, ví dụ "Huyết áp Trái: ghi chú ghi 130/85, khác số vừa nhập 128/82"
export function findMeasureConflicts({ speechText = "", handwritingText = "", doctorNote = "" } = {}, measures) {
  if (!measures) return [];
  const { boTuChuan: note } = extractVietYClinicalData({ speechText, handwritingText, doctorNote });
  const out = [];
  const warn = (label, noted, entered) => { if (noted && noted !== entered) out.push(`${label}: ghi chú ghi ${noted}, khác số vừa nhập ${entered}`); };
  for (const side of ["left", "right"]) {
    const { sys, dia, hr } = measures.bp?.[side] ?? {};
    const key = side === "left" ? "Left" : "Right";
    if (isBpPair(val(sys), val(dia))) warn(`Huyết áp ${SIDE[side]}`, note[`bp${key}`], `${val(sys)}/${val(dia)}`);
    if (val(hr) !== null) warn(`Nhịp tim ${SIDE[side]}`, note[`hr${key}`], String(val(hr)));
  }
  if (val(measures.spo2) !== null) warn("SpO2", note.spo2.replace("%", ""), String(val(measures.spo2)));
  for (const zone of Object.keys(ZONE)) {
    const v = val(measures.thermals?.[zone]);
    const noted = note.thermals[zone]?.value;
    if (v !== null && Number.isFinite(noted) && noted !== v) out.push(`${ZONE[zone]}: ghi chú ghi ${formatMeasure(noted)}, khác số vừa nhập ${formatMeasure(v)}`);
  }
  return out;
}
