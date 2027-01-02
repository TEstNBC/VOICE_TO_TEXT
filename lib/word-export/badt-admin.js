// T131: điền Phần I (Hành chính), II.1 (Vào viện) và cập nhật khung B.VI của form BADT mới.
// Tách từ badt-history.js để mỗi tệp dưới 200 dòng; bỏ dòng PII theo luật ẩn danh và không mất dòng Mục 1 còn lại.

import { getParaSize, getParaXml, insertAfterPara, replaceParaXml, setParaRuns } from "./ooxml-edit.js";
import { run } from "./ooxml-xml.js";
import { cleanFinalLine, dropSessionDashes, isBlankLine, isIdentityLine, isPlaceholderText, textRuns, toParas } from "./viet-y-inline-fill.js";

const REAL_DATE_RE = /\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}\s*[.-]\s*\d{1,2}\s*[.-]\s*\d{2,4}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*tháng\s*\d/i;
const plain = (text, size, opts = {}) => run(text, { size, color: "000000", ...opts });
const stripAge = (s) => s.replace(/\s*tuổi$/i, "").trim();
const stripKg = (s) => s.replace(/\s*kg$/i, "").trim();
const normGender = (s) => (/^nam$/i.test(s) ? "nam" : /^nữ$/i.test(s) ? "nữ" : s);

// Chuẩn hóa giá trị hành chính an toàn (trả rỗng nếu là dấu gạch ngang hoặc chữ giữ chỗ)
export function safeField(raw) {
  const s = cleanFinalLine(raw);
  return !s || s === "—" || isPlaceholderText(s) ? "" : s;
}

// Tìm giá trị theo nhãn trong các dòng Mục 1
export function pickSec1Value(sec1Lines, labelRe) {
  for (const raw of sec1Lines ?? []) {
    for (const part of cleanFinalLine(raw).split("|")) {
      const m = part.trim().match(/^([^:=]+)[:=]\s*(.*)$/);
      if (m && labelRe.test(m[1].trim())) return safeField(m[2]);
    }
  }
  return "";
}

// So bằng nhau với đúng giá trị vừa điền cho từng nhãn (đã bỏ [Nguồn], đơn vị kg, chữ "tuổi"); khác thì trả false để in tiếp
function isAlreadyFilledInSec1(filled, part) {
  const m = part.trim().match(/^([^:=]+)[:=]\s*(.*)$/);
  if (!m) return false;
  const [label, val] = [m[1].trim(), cleanFinalLine(m[2])];
  if (!val || isPlaceholderText(val)) return true;
  if (/^Mã\s*ca(?:\s*khám)?$/i.test(label)) return Boolean(filled.caseCode) && val === filled.caseCode;
  if (/^Mã\s*hồ\s*sơ$/i.test(label)) return Boolean(filled.caseCode && filled.recCode) && val === filled.recCode;
  if (/^Ngày\s*khám$/i.test(label)) return Boolean(filled.examDate) && val === filled.examDate;
  if (/^Giới(?:\s*tính)?$/i.test(label)) return Boolean(filled.gender) && normGender(val) === normGender(filled.gender);
  if (/^(?:Ngày\s*(?:tháng\s*năm\s*)?sinh|Năm\s*sinh)$/i.test(label)) return Boolean(filled.birth) && val === filled.birth;
  if (/^Tuổi$/i.test(label)) return Boolean(filled.age) && stripAge(val) === stripAge(filled.age);
  if (/^Nghề(?:\s*nghiệp)?$/i.test(label)) return Boolean(filled.job) && val === filled.job;
  if (/^(?:Cân\s*nặng|Thể\s*trọng)$/i.test(label)) return Boolean(filled.weight) && stripKg(val) === stripKg(filled.weight);
  if (/^Chiều\s*cao$/i.test(label)) return Boolean(filled.height) && val === filled.height;
  return false;
}

// Điền mã người bệnh, hành chính I.2–I.4, vào viện II.1 và (khi includeRest) các mảnh Mục 1 còn lại sau 0C2A34BE
export function fillAdminAndVisit(templateXml, data, { includeRest = true } = {}) {
  let xml = templateXml;
  const { parsedDraft } = data;
  const sz = (id) => getParaSize(xml, id, 24);
  const caseCode = safeField(data.caseId);
  const recCode = safeField(data.recordCode);

  if (caseCode) {
    const s = sz("68522C01");
    const recXml = recCode && recCode !== caseCode ? textRuns(recCode, s) : plain("……………", s);
    xml = setParaRuns(xml, "68522C01", plain("Số vào viện: ……………  Số lưu trữ: ", s) + recXml + plain("  Mã người bệnh: ", s) + textRuns(caseCode, s) + plain("  Mã YT: …………", s));
  }

  // T140: bỏ năm 2026 in sẵn ở dòng ngày dưới ảnh (4A360197), giữ nguyên <w:pPr>, <w:rPr> và dòng "Hình ảnh bệnh nhân"
  const photoDateXml = getParaXml(xml, "4A360197");
  if (photoDateXml) {
    xml = replaceParaXml(xml, "4A360197", photoDateXml.replace(/Ngày:\s*……\/……\/2026/, "Ngày: ……/……/……"));
  }

  const birth = safeField(parsedDraft.metrics?.birthYearText) || pickSec1Value(parsedDraft.sec1, /^(?:Ngày\s*(?:tháng\s*năm\s*)?sinh|Năm\s*sinh)$/i);
  const ageRaw = safeField(data.ageText) || stripAge(pickSec1Value(parsedDraft.sec1, /^Tuổi$/i));
  if (birth || ageRaw) {
    const s = sz("1F150B82");
    xml = setParaRuns(xml, "1F150B82", plain("2. Ngày tháng năm sinh: ", s, { bold: true }) + (birth ? textRuns(birth, s) : plain("……/……/……", s)) + plain("   Tuổi: ", s, { bold: true }) + (ageRaw ? textRuns(ageRaw, s) : plain("………", s)));
  }

  const gender = safeField(data.genderText) || pickSec1Value(parsedDraft.sec1, /^Giới(?:\s*tính)?$/i);
  if (gender) {
    const s = sz("056743BC");
    const gChoice = /^nam$/i.test(gender) ? "1. Nam" : /^nữ$/i.test(gender) ? "2. Nữ" : gender;
    xml = setParaRuns(xml, "056743BC", plain("3. Giới: ", s, { bold: true }) + textRuns(gChoice, s));
  }

  const job = pickSec1Value(parsedDraft.sec1, /^Nghề(?:\s*nghiệp)?$/i);
  if (job) {
    const s = sz("659E3E0A");
    xml = setParaRuns(xml, "659E3E0A", plain("4. Nghề nghiệp: ", s, { bold: true }) + textRuns(job, s));
  }

  const examDate = safeField(parsedDraft.metrics?.examDateText);
  const visitTime = safeField(data.visitTimeText);
  const hasExamDate = REAL_DATE_RE.test(examDate);
  if (hasExamDate) {
    const s = sz("4F70EB27");
    const hm = visitTime.match(/^(\d{1,2}):(\d{2})$/);
    const timeXml = hm ? textRuns(`${hm[1]} giờ ${hm[2]} phút`, s) : plain("……giờ……phút", s);
    xml = setParaRuns(xml, "4F70EB27", plain("1. Vào viện", s, { bold: true }) + plain(": ", s) + timeXml + plain(", ngày ", s) + textRuns(examDate, s));
  }

  if (!includeRest) return xml;
  const mt = parsedDraft.metrics ?? {};
  const filled = {
    caseCode, recCode, birth, age: ageRaw, gender, job, examDate: hasExamDate ? examDate : "",
    weight: !isPlaceholderText(mt.weightText) && /\d/.test(mt.weightText ?? "") ? cleanFinalLine(mt.weightText) : "",
    height: !isPlaceholderText(mt.heightText) && /\d/.test(mt.heightText ?? "") ? cleanFinalLine(mt.heightText) : "",
  };
  const rest = (parsedDraft.sec1 ?? [])
    .map(cleanFinalLine)
    .filter((line) => !/^(?:#\s*)?1\s*\/\s*THÔNG\s+TIN\s+CÁ\s+NHÂN[^:]*$/i.test(line))
    .map((line) => line.split("|").map(dropSessionDashes).filter((seg) => !isBlankLine(seg) && !isIdentityLine(seg) && !isAlreadyFilledInSec1(filled, seg)).join(" | "))
    .filter((line) => !isBlankLine(line));
  return rest.length > 0 ? insertAfterPara(xml, "0C2A34BE", toParas(rest, sz("0C2A34BE"))) : xml;
}

// Cập nhật đoạn khung B.VI (4D98CB53): thay "BN nam, xx tuổi" theo ca khám, tô vàng "ăn uống được, tiêu tiểu thông", giữ màu gốc
export function updateB6TemplatePara(xml, data) {
  const pXml = getParaXml(xml, "4D98CB53");
  if (!pXml) return xml;
  const sz = getParaSize(xml, "4D98CB53", 24);
  const genderRaw = safeField(data.genderText) || pickSec1Value(data.parsedDraft.sec1, /^Giới(?:\s*tính)?$/i);
  const gWord = /^nữ$/i.test(genderRaw) ? "BN nữ" : /^nam$/i.test(genderRaw) ? "BN nam" : genderRaw ? `BN ${genderRaw}` : "BN";
  const ageRaw = safeField(data.ageText) || pickSec1Value(data.parsedDraft.sec1, /^Tuổi$/i).replace(/\s*tuổi$/i, "").trim();
  const agePart = ageRaw ? `${ageRaw} tuổi` : "…… tuổi";
  const headRuns = run(`(0) ${gWord}, ${agePart}, `, { bold: true, size: sz, color: "FF0000" })
    + run("ăn uống được, tiêu tiểu thông", { bold: true, size: sz, color: "FF0000", highlight: true })
    + run(" - (?), (1) Việt Y quan tâm =", { bold: true, size: sz, color: "FF0000" });
  const replaced = pXml.replace(
    /<w:r><w:rPr><w:b\/><w:bCs\/><w:color w:val="FF0000"\/><\/w:rPr><w:t>\(0\) BN nam, xx tuổi, ăn uống được, tiêu tiểu thông - \(\?\), \(1\) Việt Y quan tâm =<\/w:t><\/w:r>/,
    headRuns
  );
  return replaceParaXml(xml, "4D98CB53", replaced);
}
