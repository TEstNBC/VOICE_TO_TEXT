// Chế độ "final" (T126), mục 4a-4c: điền số vào đúng chỗ trống in sẵn; số không khớp chỗ nào thì in nguyên xuống dưới.

import { getParaSize, getParaXml, insertAfterPara, replaceParaXml } from "./ooxml-edit.js";
import { cleanLines, isBlankLine, isPlaceholderText, textRuns, toParas } from "./viet-y-inline-fill.js";

const YBS_STOP = "YBS kết luận";
// Dòng kết luận / nhận định của bác sĩ: giữ nguyên cả câu, không tách, không đọc thành số đo
const YBS_LINE_RE = /^YBS\s+(?:kết luận|nhận định)/i;
// Đúng một run có chữ: rPr không được vắt sang run khác, <w:tab/> không được nhận nhầm là <w:t>
const RUN_RE = /<w:r\b[^>]*>(<w:rPr>(?:(?!<\/w:rPr>)[\s\S])*<\/w:rPr>)?<w:t(?:\s[^>]*)?>([^<]*)<\/w:t><\/w:r>/g;

// Tìm một mẫu trong từng <w:r> trước "YBS kết luận" và tách run để chèn giá trị chữ thật đúng vị trí
function replaceSlotInPara(paraXml, matcher, value, size, { padBefore = "", padAfter = "", startAfter = "", stopBefore = YBS_STOP } = {}) {
  const stopAt = stopBefore ? paraXml.indexOf(stopBefore) : -1;
  const boundEnd = stopAt >= 0 ? stopAt : paraXml.length;
  const startAt = startAfter ? paraXml.indexOf(startAfter) : 0;
  if (startAfter && (startAt < 0 || startAt >= boundEnd)) return { xml: paraXml, replaced: false };
  const from = startAfter ? startAt + startAfter.length : 0;

  let replaced = false;
  const nextSlice = paraXml.slice(from, boundEnd).replace(RUN_RE, (full, rPr = "", text) => {
    if (replaced) return full;
    const match = text.match(matcher);
    if (!match) return full;
    replaced = true;
    const head = text.slice(0, match.index) + (match[1] ?? "");
    const tail = (match[3] ?? "") + text.slice(match.index + match[0].length);
    const before = head + (padBefore === " " && head.endsWith(" ") ? "" : padBefore);
    const after = (padAfter === " " && tail.startsWith(" ") ? "" : padAfter) + tail;
    const keep = (part) => (part ? `<w:r>${rPr}<w:t xml:space="preserve">${part}</w:t></w:r>` : "");
    return keep(before) + textRuns(value, size) + keep(after);
  });
  return replaced ? { xml: paraXml.slice(0, from) + nextSlice + paraXml.slice(boundEnd), replaced: true } : { xml: paraXml, replaced: false };
}

// Áp danh sách [giá trị, regex, tùy chọn, câu dự phòng] vào đoạn neo; thiếu chỗ trống thì đưa xuống dưới
function applySlotsAndFallback(xml, paraId, ops, fallback) {
  let paraXml = getParaXml(xml, paraId);
  const size = getParaSize(xml, paraId, 24);
  for (const [val, re, opts, fallbackText] of ops) {
    if (!val) continue;
    const res = paraXml ? replaceSlotInPara(paraXml, re, val, size, opts) : { replaced: false };
    if (res.replaced) paraXml = res.xml;
    else fallback.push(fallbackText);
  }
  return insertAfterPara(paraXml ? replaceParaXml(xml, paraId, paraXml) : xml, paraId, toParas(fallback, size));
}

// Tách trị số hai tay (Trái/Phải) cho huyết áp hoặc nhịp tim; thiếu nhãn tay thì không tự đoán
export function parseArmPair(raw, valuePattern) {
  const cleaned = raw.replace(/\b(?:mm\s*\/?\s*Hg|l\/p|lần\/phút|nh\/ph|bpm)\b/gi, "").trim();
  // Cùng một tay có hơn 1 số thì không biết chọn số nào: trả null để cả câu xuống đoạn dưới
  const find = (sideRe) =>
    [...cleaned.matchAll(new RegExp(`(?<=^|[\\s/,;|])${sideRe}\\s*[:=]?\\s*(\\[[^\\]]+\\]|${valuePattern})`, "gi"))]
      .map((m) => m[1].trim())
      .filter((v) => !isPlaceholderText(v));
  const [left, right] = [find("(?:Trái|T)"), find("(?:Phải|P)")];
  if (left.length > 1 || right.length > 1) return null;
  const rest = cleaned
    .replace(new RegExp(`(?:^|[\\s/,;|])(?:Trái|Phải|T|P)\\s*[:=]?\\s*(?:\\[[^\\]]+\\]|${valuePattern})`, "gi"), " ")
    .replace(/\bvà\b/gi, " ").replace(/[\s/,;:|–—-]+/g, "").trim();
  return rest ? null : { left: left[0] ?? "", right: right[0] ?? "" };
}

// Mục 4a (0BEB4B30): điền huyết áp hai tay, nhịp tim hai tay, SpO2; số chung hoặc thiếu chỗ trống rơi xuống dưới
function fillSection4a(xml, lines = []) {
  const slots = { bpLeft: "", bpRight: "", hrLeft: "", hrRight: "", spo2: "" };
  const fallback = [];
  const tryArm = (raw, pat, lKey, rKey) => {
    const pair = parseArmPair(raw, pat);
    if (!pair || (pair.left && slots[lKey]) || (pair.right && slots[rKey])) return false;
    if (pair.left) slots[lKey] = pair.left;
    if (pair.right) slots[rKey] = pair.right;
    return true;
  };
  for (const line of cleanLines(lines)) {
    if (YBS_LINE_RE.test(line)) { fallback.push(line); continue; }
    for (const seg of line.split("|").map((s) => s.trim()).filter((s) => s && !isBlankLine(s))) {
      const bp = seg.match(/^(?:Áp\s*huyết|Huyết\s*áp|HA)\s*(?:[:=]\s*|\s+)(.+)$/i);
      const hr = !bp && seg.match(/^(?:Nhịp\s*tim|NT|HR)\s*(?:[:=]\s*|\s+)(.+)$/i);
      const sp = !bp && !hr && seg.match(/^SpO2\s*(?:[:=]\s*|\s+)(.+)$/i);
      if (bp && tryArm(bp[1], "\\d{2,3}\\s*\\/\\s*\\d{2,3}", "bpLeft", "bpRight")) continue;
      if (hr && tryArm(hr[1], "\\d{2,3}", "hrLeft", "hrRight")) continue;
      if (sp && !slots.spo2 && /^(?:\[[^\]]+\]|\d{2,3}(?:[.,]\d+)?\s*%?)$/.test(sp[1].trim())) { slots.spo2 = sp[1].trim(); continue; }
      fallback.push(seg);
    }
  }
  // Thay từ phải sang trái và chặn vượt qua "nhịp tim" khi điền huyết áp để tránh nhảy nhầm ô nếu mẫu thiếu chỗ trống
  const pad = { padBefore: " ", padAfter: " " };
  return applySlotsAndFallback(xml, "0BEB4B30", [
    [slots.hrRight, /(nhịp\s*tim[\s\S]*?P)([….]+)(\s*nh\/ph)/i, pad, `Nhịp tim P: ${slots.hrRight}`],
    [slots.hrLeft, /(nhịp\s*tim\s*=\s*T)([….]+)(\/)/i, pad, `Nhịp tim T: ${slots.hrLeft}`],
    [slots.bpRight, /(Áp\s*Huyết(?:(?!nhịp\s*tim)[\s\S])*?P)([….]+)(\/\s*mm\/Hg)/i, pad, `Áp huyết P: ${slots.bpRight}`],
    [slots.bpLeft, /(Áp\s*Huyết(?:(?!nhịp\s*tim)[\s\S])*?T)([….]+)(\/)/i, pad, `Áp huyết T: ${slots.bpLeft}`],
    [slots.spo2, /(=\s*)(\?\?\?)/, { padBefore: " ", startAfter: "SpO" }, `SpO2: ${slots.spo2}`],
  ], fallback);
}

// Mục 4b (5CB035E5): thay ??? thứ nhất bằng pH nước tiểu, ??? thứ hai bằng pH nước bọt (giữ nguyên YBS kết luận)
function fillSection4b(xml, lines = []) {
  let [phUrine, phSaliva] = ["", ""];
  const fallback = [];
  const simple = (v) => /^(?:\[[^\]]+\]|\d+(?:[.,]\d+)?)$/.test(v.trim());
  for (const line of cleanLines(lines)) {
    if (YBS_LINE_RE.test(line)) { fallback.push(line); continue; }
    for (const seg of line.split(/[|;]/).map((s) => s.trim()).filter((s) => s && !isBlankLine(s))) {
      const u = seg.match(/^pH\s*nước\s*tiểu\s*(?:[:=]\s*|\s+)(.+)$/i);
      const s = !u && seg.match(/^pH\s*nước\s*bọt\s*(?:[:=]\s*|\s+)(.+)$/i);
      if (u && !phUrine && simple(u[1])) phUrine = u[1].trim();
      else if (s && !phSaliva && simple(s[1])) phSaliva = s[1].trim();
      else fallback.push(seg);
    }
  }
  return applySlotsAndFallback(xml, "5CB035E5", [
    [phUrine, /(=\s*)(\?\?\?)([\s\S]*pH\s*nước\s*bọt)/i, { padBefore: " ", padAfter: " " }, `pH nước tiểu: ${phUrine}`],
    [phSaliva, /(=\s*)(\?\?\?)/, { padBefore: " ", padAfter: " ", startAfter: "pH nước bọt" }, `pH nước bọt: ${phSaliva}`],
  ], fallback);
}

// Mục 4c (6F107AA4): điền số mmol/l hoặc mg/dl đúng ô đơn vị, không tự quy đổi; cảnh báo/số thiếu đơn vị xuống dưới
function fillSection4c(xml, lines = []) {
  let [gluMmol, gluMg] = ["", ""];
  const fallback = [];
  for (const line of cleanLines(lines)) {
    const m = line.match(/^(?:Glucose(?:\s*huyết)?|Đường\s*huyết)\s*(?:[:=]\s*|\s+)(.+)$/i);
    if (!m) { fallback.push(line); continue; }
    const [valPart, warnPart] = m[1].split(/\s+[—–-]\s+(?=Cảnh\s*báo)/i);
    for (const item of valPart.split(";").map((s) => s.trim()).filter((s) => s && !isPlaceholderText(s))) {
      const g = item.match(/^(\[[^\]]+\]|\d+(?:[.,]\d+)?)\s*(mmol\/l|mg\/dl)(.*)$/i);
      if (!g) { fallback.push(`Glucose huyết: ${item}`); continue; }
      const [, num, unitRaw, tail] = g;
      const extra = tail.replace(/\(\s*mg\/dl\s*,\s*chưa\s*quy\s*đổi\s*\)/gi, "").trim();
      if (/^mmol\/l$/i.test(unitRaw) && !gluMmol) { gluMmol = num; if (extra) fallback.push(`Glucose huyết (${num} mmol/l) ${extra}`); }
      else if (/^mg\/dl$/i.test(unitRaw) && !gluMg) { gluMg = num; if (extra) fallback.push(`Glucose huyết (${num} mg/dl) ${extra}`); }
      else fallback.push(`Glucose huyết: ${item}`);
    }
    if (warnPart?.trim()) fallback.push(warnPart.trim());
  }
  return applySlotsAndFallback(xml, "6F107AA4", [
    [gluMg, /()(\.\s*\.\s*\.\s*\.)(\s*mg\/dl)/i, { padAfter: " " }, `Glucose huyết: ${gluMg} mg/dl`],
    [gluMmol, /()(\.\s*\.\s*\.\s*\.)(\s*mmol\/l)/i, { padAfter: " " }, `Glucose huyết: ${gluMmol} mmol/l`],
  ], fallback);
}

// Điền mục 4a, 4b, 4c vào mẫu
export function fillVietYInlineVitals(xml, parsedDraft) {
  return fillSection4c(fillSection4b(fillSection4a(xml, parsedDraft.sec4a), parsedDraft.sec4b), parsedDraft.sec4c);
}
