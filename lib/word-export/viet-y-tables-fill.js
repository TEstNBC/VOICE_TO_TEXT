// Điền dữ liệu bản nháp vào đúng ô của 4 bảng trong mẫu Word gốc Việt Y (neo theo w14:paraId của mẫu).
// Mã ca & mã hồ sơ ẩn danh thay cho tên bệnh nhân; ô ngoài chuẩn tô hồng, ô trống / chưa chắc tô vàng.

import { setParaText, shadeCellOfPara } from "./ooxml-edit.js";
import { DRAFT_COLORS } from "./ooxml-xml.js";

const UNCERTAIN_RE = /\?|không\s+rõ|trống/i;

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

// Điền một ô số liệu: tô hồng nếu ngoài chuẩn, tô vàng nếu trống/chưa chắc
function fillValueCell(xml, paraId, value, outOfRange) {
  const text = String(value ?? "").trim() || "[trống]";
  const uncertain = UNCERTAIN_RE.test(text);
  let next = setParaText(xml, paraId, text, { highlight: uncertain });
  if (outOfRange) next = shadeCellOfPara(next, paraId, DRAFT_COLORS.alertFill);
  else if (uncertain) next = shadeCellOfPara(next, paraId, DRAFT_COLORS.yellowFill);
  return next;
}

// Bảng 1: Thông tin cá nhân — chỉ ô không định danh; tên/điện thoại/địa chỉ/email để trống theo quy chế bảo mật
export function fillPersonalTable(xml, data) {
  const { caseId, recordCode, genderText, ageText, visitTimeText, parsedDraft } = data;
  const m = parsedDraft.metrics;
  let out = xml;
  const apply = (id, text, opts) => { out = text && text !== "—" ? setParaText(out, id, text, opts) : out; };
  apply("2BF7F6C7", m.examDateText || visitTimeText);
  apply("11734588", `[Ẩn danh theo quy chế bảo mật] · Mã ca ${caseId} · Mã hồ sơ ${recordCode}`);
  apply("27BF9F39", genderText);
  apply("56EA42A2", m.birthYearText);
  apply("6A2B3D0A", ageText);
  const kg = m.weightText ? (/kg/i.test(m.weightText) ? m.weightText : `${m.weightText} kg`) : "";
  apply("0F2344E3", kg ? `${kg}${m.bmiText ? ` (BMI ${m.bmiText})` : ""}` : "");
  apply("11EA31B8", m.heightText);
  return out;
}

// Bảng 2: Nhiệt Lưu chuẩn 3 vùng; ghi chú nháp nối vào cột YBS Nhận xét, giữ chữ gợi ý xanh lá gốc
export function fillTemperatureTable(xml, tempRows) {
  let out = xml;
  for (const row of tempRows) {
    const [valueId, noteId] = TEMP_CELLS[row.key] ?? [];
    if (!valueId) continue;
    out = fillValueCell(out, valueId, row.tempRaw, row.outOfRange);
    if (row.note) out = setParaText(out, noteId, ` NHÁP: ${row.note}`, { append: true, color: DRAFT_COLORS.boxText });
  }
  return out;
}

// Bảng 3: PI 8 kinh × 5 cột
export function fillPiTable(xml, piRows) {
  let out = xml;
  for (const row of piRows) {
    const ids = PI_CELLS[row.key];
    if (!ids) continue;
    const values = [row.piLeft, row.piRight, row.prLeft, row.prRight, row.wave];
    const outFlags = [row.piLeftOut, row.piRightOut, false, false, false];
    values.forEach((value, i) => { out = fillValueCell(out, ids[i], value, outFlags[i]); });
  }
  return out;
}

// Bảng 4: Lục bộ mạch lý — chỉ điền định danh mạch viết tay vào ô Trái; ô Phải để bác sĩ xác nhận
export function fillPulseTable(xml, sec5Lines) {
  const line = sec5Lines.find((l) => /Định\s+danh\s+mạch\s+viết\s+tay\s*:/i.test(l));
  const summary = line?.split(":").slice(1).join(":").replace(/\[Nguồn:[^\]]+\]/gi, "").trim();
  if (!summary || /chưa\s+có/i.test(summary)) return xml;
  const out = setParaText(xml, "5710399F", summary, { highlight: UNCERTAIN_RE.test(summary) });
  return setParaText(out, "47A2CC59", "[BS xác nhận]", { highlight: true });
}
