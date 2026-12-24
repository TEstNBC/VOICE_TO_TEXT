// Đọc Chuẩn I (huyết áp, nhịp tim, SpO2) từ văn bản đã che PII, kể cả khi nhiều chỉ số nằm chung một dòng.
// Nguyên tắc: không lấy tâm thu làm nhịp tim, không nhảy qua chỉ số khác; chỗ mơ hồ thì để trống.

import { DROPPED, normalizeArmLine } from "./viet-y-vitals-arm-text.js";
import { extractSafeSpo2, findValidBpInCell, isPrecededByDoWord, isSafeMeasuredMatch, isValidBloodPressure, matchSafeGroup, stripReferenceParens } from "./viet-y-reference-guard.js";
import { makeOldValueFilter } from "./viet-y-vitals-scope.js";
import { isOtherArmDoubtful, splitBySide, unclearArmAt } from "./viet-y-vitals-side.js";

// Số nhịp tim: trọn 2–3 chữ số, sau nó không phải "/số" (huyết áp) hay phần thập phân;
// riêng "82 / 115/74" thì "/" chỉ là dấu ngăn trước một cặp huyết áp trọn vẹn.
// Số đứng ngay trước phút/giờ/ngày là thời gian ("10 phút sau")
const HR_VALUE = "(?:\\(viết tay\\)\\s*)?((?:\\d{2,3}(?!\\d|[.,]\\d(?!\\d))|\\[[^\\]\\n]+\\?\\])(?!(?!\\s+\\/\\s*\\d{2,3}\\/(?:\\d{2,3}|\\[))\\s*\\/\\s*(?:\\d{2}|\\[))(?!\\s*(?:phút|giờ|ngày)(?![\\p{L}])))";
// Giữa từ khóa nhịp tim và số không được có chỉ số khác hay một cặp huyết áp
// Dùng (?![\p{L}]) thay \b vì \b không hiểu chữ có dấu ("pH" sẽ khớp vào "phải")
const OTHER_METRIC =
  "Áp\\s*huyết|Huyết\\s*áp|(?<![\\p{L}])(?:HA|BP|PR|PI|RR|BMI|pH)(?![\\p{L}])|SpO|Nhịp\\s*thở|Thở\\s*(?:[TP](?![\\p{L}])|[:=])|Nhiệt|Trán|Đầu\\s*[:=]|(?:Tay|Chân)\\s*[:=]|Bàn\\s*(?:tay|chân)\\s*[:=\\d]|Glucose|Đường\\s*huyết|Cân\\s*nặng|Chiều\\s*cao|(?:[7-9]\\d|[12]\\d\\d)\\s*\\/\\s*(?:\\d{2}|\\[)";
const hrSideRe = (side, max) =>
  new RegExp(`(?:Nhịp\\s*tim|Nhịp\\s*mạch|HR)(?:(?!${OTHER_METRIC})[^.\\n;]){0,${max}}?(?<![\\p{L}\\p{M}\\p{N}_])(?:Tay\\s*)?(?:${side})\\s*[:=]\\s*${HR_VALUE}`, "iu");
const HR_LEFT_RE = hrSideRe("T|Trái", 50);
const HR_RIGHT_RE = hrSideRe("P|Phải", 70);
// "Tay T: Nhịp tim: 64" sau dấu ngăn, số hoặc đơn vị: nhãn tay đứng ngay trước nên số thuộc đúng tay đó
const hrLabelRe = (side) =>
  new RegExp(`(?<=(?:^|[|;,.]|(?:\\d|\\]|%|°C|mmHg|l\\/p|phút|bpm)(?=\\s))\\s{0,3}(?:[-*•]\\s{0,3})?)Tay\\s*(?:${side})\\s*[:=]\\s*(?:Nhịp\\s*tim|Nhịp\\s*mạch|HR)\\s*[:=]?\\s*${HR_VALUE}`, "iu");
const HR_LEFT_LABEL_RE = hrLabelRe("T|Trái");
const HR_RIGHT_LABEL_RE = hrLabelRe("P|Phải");
const HR_GENERAL_RE = new RegExp(`(?:Nhịp\\s*tim|Nhịp\\s*mạch|HR)(?:\\s*chung)?\\s*(?:[:=]\\s*)?${HR_VALUE}`, "iu");
const HR_CELL_RE = new RegExp(`(?:Nhịp\\s*tim|Nhịp\\s*mạch|Mạch|HR)\\s*[:=]\\s*${HR_VALUE}`, "iu");
// Dòng ghi cả hai tay thì nhận cả "nhịp tim 82" không có dấu ":"
const HR_TWO_ARM_RE = new RegExp(`(?:Nhịp\\s*tim|Nhịp\\s*mạch|Mạch|HR)\\s*(?:[:=]\\s*)?${HR_VALUE}`, "iu");
// Nhịp tim đứng ngay sau nhãn tay ("Tay phải: Nhịp tim: 80") thì chắc chắn của tay đó
const MARK_ONLY_RE = /^\s*(?:(?:tay|bên)\s*)?(?:trái|phải|T|P)\s*(?:\([^()\n]{0,40}\)\s*)?(?:[:=]\s*)?$/iu;

// Chuyển chuỗi số thập phân (dấu phẩy hoặc chấm) sang Number hữu hạn; bỏ qua (trống) và thẻ [...]
export function parseDecimal(raw) {
  const s = String(raw ?? "").replace(/\(viết tay\)/gi, "").trim();
  if (!s || /^\(trống\)$/i.test(s) || /^\[/.test(s)) return null;
  const cleaned = s.replace(/\.+$/, "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

// Làm sạch ô dữ liệu đơn, trả "" nếu là (trống)
export function cleanCellText(raw) {
  const s = String(raw ?? "").replace(/\(viết tay\)/gi, "").trim().replace(/[.;,]+$/, "").trim();
  return !s || /^\(trống\)$/i.test(s) ? "" : s;
}

// Nhãn tham chiếu đứng ngay sau số ở cuối mục ("Tay trái: Nhịp tim 84 tham khảo") không kèm số riêng
const TRAILING_REF_GROUP = "(?:(?:[:\\-–][ \\t]{0,3}|[ \\t]{1,3})(?:(?:cho|của|ở|với)[ \\t]{1,3})?(?:người[ \\t]{1,3}(?:lớn(?:[ \\t]{1,3}tuổi)?|già|cao[ \\t]{1,3}tuổi)|trẻ[ \\t]{1,3}(?:em|nhỏ)|phụ[ \\t]{1,3}nữ|(?:nam|nữ)(?:[ \\t]{1,3}giới)?)(?![\\p{L}])(?:[ \\t]{1,3}(?:19|20)\\d\\d(?!\\d)|[ \\t]{0,3}\\([ \\t]{0,3}WHO(?:[ \\t]{1,3}(?:19|20)\\d\\d)?[ \\t]{0,3}\\))?)";
const TRAILING_REF_RE = new RegExp(
  `^[ \\t,.;\\-–]{0,6}(?:mm[ \\t]{0,2}Hg|l\\/p|bpm|lần\\/ph(?:út)?|%)?[ \\t,.;\\-–]{0,6}(?:(?:số|giá[ \\t]{1,3}trị|chỉ[ \\t]{1,3}số|trị[ \\t]{1,3}số)[ \\t]{1,3})?tham[ \\t]{1,3}chi[ếê]u(?:[ \\t]{1,3}WHO)?(?:[ \\t]{1,3}(?:19|20)\\d\\d)?(?:${TRAILING_REF_GROUP})?[ \\t]*(?:$|[|;,.])`,
  "iu",
);
const SPO2_VAL_RE = /(?:SpO2|SpO₂)\s*[:=]?\s*(?:\(viết tay\)\s*)?(\d{2,3}(?:[.,]\d+)?)\s*%?/i;
const isTrailingRefAt = (text, end) => TRAILING_REF_RE.test(text.slice(end, end + 80));
const isTrailingRefBp = (text, val) => {
  if (!val) return false;
  const [a, b] = val.split("/");
  const m = text.match(new RegExp(`${a}\\s*\\/\\s*${b.replace(/[[\]?]/g, "\\$&")}`));
  return Boolean(m && isTrailingRefAt(text, m.index + m[0].length));
};
const pickSafeHr = (str, re, opts) => {
  const raw = matchSafeGroup(str, re, opts);
  if (!raw) return "";
  const m = str.match(re);
  const end = m ? m.index + m[0].lastIndexOf(m[1]) + m[1].length : -1;
  return end >= 0 && isTrailingRefAt(str, end) ? "" : cleanCellText(raw);
};
const pickSafeSpo2 = (line) => {
  const val = extractSafeSpo2(line, parseDecimal);
  if (!val) return "";
  const m = line.match(SPO2_VAL_RE);
  return m && isTrailingRefAt(line, m.index + m[0].length) ? "" : val;
};

// Trích xuất Chuẩn I: Áp huyết T/P hoặc chung, Nhịp tim T/P hoặc chung, SpO2 (chặn tham chiếu theo ô '|', bỏ khoảng a - b)
export function extractVitals4a(maskedText) {
  let [bpLeft, bpRight, bpGeneral, hrLeft, hrRight, hrGeneral, spo2] = ["", "", "", "", "", "", ""];
  let [labelLeft, labelRight] = ["", ""];
  const pickSideBp = (line, re) => {
    const m = line.match(re);
    if (!m) return "";
    const idx = m.index + m[0].lastIndexOf(m[1]);
    if (isTrailingRefAt(line, idx + m[1].length)) return "";
    const compact = m[1].replace(/\s+/g, "");
    return isSafeMeasuredMatch(line, idx, m[1]) && !isPrecededByDoWord(line, idx) && isValidBloodPressure(compact) ? compact : "";
  };
  // "(mục tiêu)" đứng riêng nói chính con số bên cạnh là số đích, không được bỏ như ngoặc ghi khoảng chuẩn
  const marked = String(maskedText ?? "").replace(/\(\s*mục\s*tiêu\s*\)/giu, "(đích)");
  for (const line of stripReferenceParens(marked).split(/\r?\n/).map(normalizeArmLine)) {
    // Từ chỗ số của tay kia không chắc trở đi thì không đọc theo bên, cũng không lấy huyết áp chung
    const clear = line.slice(0, unclearArmAt(line));
    // Dùng ranh giới Unicode thay \b để chữ có dấu kết thúc bằng t/p trước ":" (vd "đạt:", "thấp:", "áp:") không bị hiểu là T:/P:
    if (!bpLeft) bpLeft = pickSideBp(clear, /(?:Áp\s*huyết|Huyết\s*áp|HA)[^.\n;]{0,60}?(?<![\p{L}\p{M}\p{N}_])(?:Tay\s*)?(?:T|Trái)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/iu);
    if (!bpRight) bpRight = pickSideBp(clear, /(?:Áp\s*huyết|Huyết\s*áp|HA)[^.\n;]{0,90}?(?<![\p{L}\p{M}\p{N}_])(?:Tay\s*)?(?:P|Phải)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/iu)
      || pickSideBp(clear, /(?<![\p{L}\p{M}\p{N}_])HA\s*(?:Tay\s*)?(?:P|Phải)\s*[:=]\s*(?:\(viết tay\)\s*)?(\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3}))/iu);
    if (!hrLeft) hrLeft = pickSafeHr(clear, HR_LEFT_RE);
    if (!labelLeft) labelLeft = pickSafeHr(clear, HR_LEFT_LABEL_RE);
    if (!hrRight) hrRight = pickSafeHr(clear, HR_RIGHT_RE);
    if (!labelRight) labelRight = pickSafeHr(clear, HR_RIGHT_LABEL_RE);
    for (const cell of (line.includes(DROPPED) ? "" : clear).split("|")) {
      if (!bpGeneral && /(?:Áp\s*huyết|Huyết\s*áp|HA)(?![\p{L}\p{M}\p{N}_])/iu.test(cell)) bpGeneral = findValidBpInCell(cell, { rejectIfCellHasRef: true, isOld: makeOldValueFilter() });
    }
    for (const cell of line.split("|")) {
      if (!hrGeneral) hrGeneral = pickSafeHr(cell, HR_GENERAL_RE, { rejectIfCellHasRef: true });
    }
    if (!spo2) spo2 = pickSafeSpo2(line);
  }
  hrGeneral ||= parsePhieuVitals(maskedText).hrShared;
  // Nhịp tim chung đọc được chính là số có nhãn tay (hoặc không có số chung) thì trả về đúng tay
  if (!hrLeft && !hrRight && (!hrGeneral || hrGeneral === labelLeft || hrGeneral === labelRight)) [hrLeft, hrRight] = [labelLeft, labelRight];
  return { bpLeft, bpRight, bpGeneral: bpLeft || bpRight ? "" : bpGeneral, hrLeft, hrRight, hrGeneral: hrLeft || hrRight ? "" : hrGeneral, spo2 };
}

// Đọc Chuẩn I theo từng dòng "- Tay trái: ... | Nhịp tim: ..." và "- Tay phải: ... | Nhịp tim: ..."
export function parsePhieuVitals(maskedText) {
  let [bpLeft, bpRight, hrLeft, hrRight, spo2, inChuan1] = ["", "", "", "", "", false];
  let hrShared = "";
  for (const rawLine of String(maskedText ?? "").split(/\r?\n/).map(normalizeArmLine)) {
    const line = stripReferenceParens(rawLine).trim();
    if (!line) continue;
    // Tắt inChuan1 khi gặp tiêu đề Chuẩn II/III/IV hoặc Tóm lược kể cả khi thiếu số đầu dòng
    if (/^(?:\d+\.\s+|[-*•]\s*)?(?:Chuẩn\s*(?:II|III|IV)\b|Tóm\s*lược\b)/i.test(line)) { inChuan1 = false; continue; }
    if (/Chuẩn\s*I\b|Huyết\s*áp\s*&?\s*Nhịp\s*tim/i.test(line)) { inChuan1 = true; continue; }

    const sideMatch = line.match(inChuan1
      ? /^(?:[-*•]\s*)?(?:Tay\s*)?(trái|phải|T|P)\s*[:=]\s*(.+)$/iu
      : /^(?:[-*•]\s*)?Tay\s*(trái|phải|T|P)\s*[:=]\s*(.+)$/iu);
    if (sideMatch) {
      const headIsLeft = /^t/i.test(sideMatch[1]);
      let isLeft = headIsLeft;
      // Phần đổi sang tay kia để trống khi không chắc số đó là số đo
      const doubtful = isOtherArmDoubtful(rawLine, headIsLeft);
      let openList = false;
      const parts = [];
      for (const cell of sideMatch[2].split("|")) {
        // Ô có ghi bên riêng ("Tay phải: ...") thì đổi bên từ chỗ đó trở đi
        const split = splitBySide(cell, isLeft, openList);
        ({ isLeft, openList } = split);
        parts.push(...split.parts);
      }
      const twoArms = parts.some((part) => part.isLeft === !headIsLeft);
      let [seenOther, seenHr] = [false, false];
      for (const part of parts) {
        seenOther ||= part.isLeft === !headIsLeft;
        if (part.isLeft === null || part.afterReference || (doubtful && part.isLeft !== headIsLeft)) continue;
        const bpRaw = findValidBpInCell(part.text);
        const bpVal = isTrailingRefBp(part.text, bpRaw) ? "" : bpRaw;
        if (bpVal) { if (part.isLeft && !bpLeft) bpLeft = bpVal; if (!part.isLeft && !bpRight) bpRight = bpVal; }
        const re = twoArms ? HR_TWO_ARM_RE : HR_CELL_RE;
        const hrVal = pickSafeHr(part.text, re);
        if (!hrVal) continue;
        // Một nhịp tim không ghi bên, đứng sau khi đã nhắc cả hai tay: không gán cho tay nào
        if (seenOther && !seenHr && !MARK_ONLY_RE.test(part.text.slice(0, part.text.search(re)))) { hrShared ||= hrVal; continue; }
        seenHr = true;
        if (part.isLeft && !hrLeft) hrLeft = hrVal; if (!part.isLeft && !hrRight) hrRight = hrVal;
      }
    }
    if (!spo2) spo2 = pickSafeSpo2(line);
  }
  return { bpLeft, bpRight, hrLeft, hrRight, hrShared, spo2 };
}
