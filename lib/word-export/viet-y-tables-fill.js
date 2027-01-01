// Điền dữ liệu bản nháp vào đúng ô của 4 bảng trong mẫu Word gốc Việt Y (neo theo w14:paraId của mẫu).
// Mã ca & mã hồ sơ ẩn danh thay cho tên bệnh nhân; ô ngoài chuẩn tô hồng, ô chưa chắc tô vàng.
// Hỗ trợ hai chế độ: draft (mặc định, giữ khung & [BS điền]/[trống]) và final (chữ thật, xóa chữ mẫu 1m & 8 ô mạch).

import { clearNegativeRightIndent, clearParaText, getParaSize, setParaRuns, setParaText, shadeCellOfPara } from "./ooxml-edit.js";
import { DRAFT_COLORS } from "./ooxml-xml.js";
import { cleanFinalLine, finalRuns, isPlaceholderText, splitSec5FinalLines } from "./viet-y-inline-fill.js";

// "chưa có" chỉ tính khi nằm trong ngoặc vuông: "phù hoạt, chưa có lực" là dữ liệu thật
const UNCERTAIN_RE = /\?|không\s+rõ|trống|\[\s*chưa\s+có/i;
const UNCERTAIN_FINAL_RE = /\?|không\s+rõ/i;
const DOCTOR_FILL = "[BS điền]";
// Ngày thật: dạng 24/12/2026, 2026-12-24 hoặc "24 tháng 12"; giờ khám (08:30) không được tính
const REAL_DATE_RE = /\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*[.-]\s*\d{1,2}\s*[.-]\s*\d{2,4}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*tháng\s*\d/i;
// Cả chuỗi chỉ là chỗ trống; "phù hoạt, chưa có lực" vẫn là dữ liệu mạch thật
const NO_PULSE_RE = /^[[(]?\s*(?:chưa\s+có(?:\s+(?:trong\s+nguồn|dữ\s+liệu|thông\s+tin))?|không\s+có|trống|BS\s+điền[^\])]*|[—–-]+)\s*[\])]?\.?$/i;

// Bảng Lục bộ: ô Trái, ô Phải và 6 ô thốn / quan / xích có chữ mạch in sẵn trong mẫu
const PULSE_LEFT = "5710399F";
const PULSE_RIGHT = "47A2CC59";
const PULSE_POSITIONS = ["368380E5", "2242ABBD", "4037AC5D", "33F23B9E", "51209852", "638933B1"];

// Ô Nhiệt Lưu: 3 ô nhập + 3 ô "YBS Nhận xét" theo thứ tự đầu / bàn tay / bàn chân
const TEMP_CELLS = {
  head: ["33254030", "5224E41D"],
  palm: ["13118918", "7C1AA961"],
  sole: ["3970DBBA", "53278725"],
};

// Bảng PI: mỗi kinh 5 ô PI(T), PI(P), PR(T), PR(P), Sóng (theo thứ tự PI_MERIDIANS)
const PI_CELLS = {
  phoi: ["3CE86C37", "3B8C3BEB", "0DE37A38", "6AD473A2", "7364FE04"],
  tambao: ["7E5B1B41", "083179A3", "6D1420C7", "383A65D5", "336179D1"],
  daitrang: ["2A9EBC21", "26A4125C", "7F611B20", "4B5A944F", "6CF873F0"],
  cotim: ["7BD51230", "3827B9FE", "6717172B", "7BE0BAEA", "776F8B3B"],
  canty: ["1A5F5283", "55ED39AA", "08CA12F1", "4B455568", "3DEA56EA"],
  daday: ["6B36C480", "2F1D5059", "12A024E6", "24B458BC", "35BCDB38"],
  than: ["16F7D453", "3C992502", "5A2D81AF", "1ED50D1D", "6E64D2A5"],
  mat: ["6C16784D", "35121DC1", "130C51A7", "5AA533A8", "0EBB9285"],
};

// Điền một ô số liệu: tô hồng nếu ngoài chuẩn; chế độ final giữ trống ô chưa có số, chỉ tô vàng chữ chưa chắc
function fillValueCell(xml, paraId, value, outOfRange, { final = false } = {}) {
  if (final) {
    const text = cleanFinalLine(value);
    if (!text || isPlaceholderText(text)) return xml;
    const uncertain = UNCERTAIN_FINAL_RE.test(text);
    let next = setParaRuns(xml, paraId, finalRuns(text, getParaSize(xml, paraId, 24)));
    if (outOfRange) next = shadeCellOfPara(next, paraId, DRAFT_COLORS.alertFill);
    else if (uncertain) next = shadeCellOfPara(next, paraId, DRAFT_COLORS.yellowFill);
    return next;
  }
  const text = String(value ?? "").trim() || "[trống]";
  const uncertain = UNCERTAIN_RE.test(text);
  let next = setParaText(xml, paraId, text, { highlight: uncertain });
  if (outOfRange) next = shadeCellOfPara(next, paraId, DRAFT_COLORS.alertFill);
  else if (uncertain) next = shadeCellOfPara(next, paraId, DRAFT_COLORS.yellowFill);
  return next;
}

// Bảng 1: Thông tin cá nhân — chỉ ô không định danh; chế độ final không in [BS điền] và xóa chữ mẫu "1m" khi trống
export function fillPersonalTable(xml, data, { final = false } = {}) {
  const { caseId, recordCode, genderText, ageText, parsedDraft } = data;
  const m = parsedDraft.metrics;
  let out = xml;
  const apply = (id, text, opts) => { out = text && text !== "—" ? setParaText(out, id, text, opts) : out; };
  const applyOrBlank = (id, text, valid, clearSample = false) => {
    if (final) {
      if (valid) out = setParaRuns(out, id, finalRuns(text, getParaSize(out, id, 24)));
      else if (clearSample) out = clearParaText(out, id);
      return;
    }
    apply(id, valid ? text : DOCTOR_FILL, { highlight: !valid || UNCERTAIN_RE.test(text) });
  };
  applyOrBlank("2BF7F6C7", m.examDateText, REAL_DATE_RE.test(m.examDateText));
  apply("11734588", `[Ẩn danh theo quy chế bảo mật] · Mã ca ${caseId} · Mã hồ sơ ${recordCode}`);
  apply("27BF9F39", final && isPlaceholderText(genderText) ? "" : genderText);
  apply("56EA42A2", final && isPlaceholderText(m.birthYearText) ? "" : m.birthYearText);
  apply("6A2B3D0A", final && isPlaceholderText(ageText) ? "" : ageText);
  const kg = m.weightText ? (/kg/i.test(m.weightText) ? m.weightText : `${m.weightText} kg`) : "";
  // Nháp cũ ghi BMI bằng dấu chấm: đổi sang dấu phẩy khi đưa vào Word
  const bmi = m.bmiText.replace(/(\d)\.(\d)/, "$1,$2");
  applyOrBlank("0F2344E3", `${kg}${bmi ? ` (BMI ${bmi})` : ""}`, /\d/.test(m.weightText));
  applyOrBlank("11EA31B8", m.heightText, /\d/.test(m.heightText), true);
  return out;
}

// Bảng 2: Nhiệt Lưu chuẩn 3 vùng; chế độ final nối ghi chú bằng chữ đen, bỏ tiền tố "NHÁP:"
export function fillTemperatureTable(xml, tempRows, { final = false } = {}) {
  let out = xml;
  for (const row of tempRows) {
    const [valueId, noteId] = TEMP_CELLS[row.key] ?? [];
    if (!valueId) continue;
    out = fillValueCell(out, valueId, row.tempRaw, row.outOfRange, { final });
    if (!row.note) continue;
    if (final) {
      const cleanNote = cleanFinalLine(row.note);
      if (!cleanNote || isPlaceholderText(cleanNote)) continue;
      out = setParaRuns(out, noteId, finalRuns(` ${cleanNote}`, getParaSize(out, noteId, 24)), { append: true });
    } else {
      out = setParaText(out, noteId, ` NHÁP: ${row.note}`, { append: true, color: DRAFT_COLORS.boxText });
    }
    out = clearNegativeRightIndent(out, noteId);
  }
  return out;
}

// Bảng 3: PI 8 kinh × 5 cột
export function fillPiTable(xml, piRows, { final = false } = {}) {
  let out = xml;
  for (const row of piRows) {
    const ids = PI_CELLS[row.key];
    if (!ids) continue;
    const values = [row.piLeft, row.piRight, row.prLeft, row.prRight, row.wave];
    const outFlags = [row.piLeftOut, row.piRightOut, false, false, false];
    values.forEach((value, i) => { out = fillValueCell(out, ids[i], value, outFlags[i], { final }); });
  }
  return out;
}

// Bảng 4: Lục bộ mạch lý — xóa chữ mạch mẫu in sẵn ở cả 8 ô; chế độ final lấy dòng mạch thật đầu tiên vào ô, để trống ô chưa có dữ liệu
export function fillPulseTable(xml, sec5Lines, { final = false } = {}) {
  if (final) {
    const { cellPulse } = splitSec5FinalLines(sec5Lines);
    let out = cellPulse ? setParaRuns(xml, PULSE_LEFT, finalRuns(cellPulse, getParaSize(xml, PULSE_LEFT, 24))) : clearParaText(xml, PULSE_LEFT);
    out = clearParaText(out, PULSE_RIGHT);
    return PULSE_POSITIONS.reduce((acc, id) => clearParaText(acc, id), out);
  }
  const line = sec5Lines.find((l) => /Định\s+danh\s+mạch\s+viết\s+tay\s*:/i.test(l));
  const summary = line?.split(":").slice(1).join(":").replace(/\[Nguồn:[^\]]+\]/gi, "").trim();
  const hasData = Boolean(summary) && !NO_PULSE_RE.test(summary);
  const blank = (out, id, text = DOCTOR_FILL) => setParaText(out, id, text, { highlight: true });
  let out = hasData ? setParaText(xml, PULSE_LEFT, summary, { highlight: UNCERTAIN_RE.test(summary) }) : blank(xml, PULSE_LEFT);
  out = blank(out, PULSE_RIGHT, hasData ? "[BS xác nhận]" : DOCTOR_FILL);
  return PULSE_POSITIONS.reduce((acc, id) => blank(acc, id), out);
}
