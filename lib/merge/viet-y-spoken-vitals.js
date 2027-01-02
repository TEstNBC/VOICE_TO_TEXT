// Lấy ĐỀ XUẤT nhiệt độ (trán, lòng bàn tay, lòng bàn chân) và huyết áp hai tay từ lời bác sĩ nói.
// Nguyên tắc: thà bỏ sót còn hơn đề xuất số sai; chỗ mơ hồ trả null.
// Kết quả chỉ là đề xuất: bác sĩ bấm xác nhận mới vào bệnh án (phần giao diện làm ở T127).

import {
  BP_FILLER, bpAnchor, bpKeywordLen, consecutiveHandEnd, hasUnclaimedBpBefore, readBloodPressure, trailingOtherHandEnd,
} from "./viet-y-spoken-bp.js";
import {
  isBpHistory, isConditionalContext, isContinuedOtherPerson, isOldContext, isOtherPersonContext, isPostNumberInvalid, otherPersonAfterBpEnd, startsWith,
} from "./viet-y-spoken-context.js";
import { applyCorrections, matchCorrectionPhrase } from "./viet-y-spoken-correction.js";
import { endsClause, parseFraction, parseNumberAt, tokenize } from "./viet-y-spoken-number.js";

// Đơn vị không phải nhiệt độ (loại mm, milimét, tiếng, giây, phần trăm, %, mmHg, h, nốt...)
const NOT_TEMP_UNIT = new Set([
  "tuổi", "ngày", "tháng", "tuần", "năm", "mg", "g", "ml", "viên", "lần",
  "phút", "giờ", "kg", "cm", "mcg", "gói", "ống", "tiếng", "giây", "phần", "%", "h",
  "mm", "milimét", "milimet", "mmhg", "nốt",
]);

const THERMAL_FILLER = new Set(["", "trái", "phải", "t", "p", "tay", "chân", "là", "khoảng", "đo", "được", "ở", "nhiệt", ":", "="]);
const AFTER_FRACTION_OK = new Set(["c", "và", "còn", "trán", "lòng", "huyết", "ha"]);
const TEMP_SEP = new Set(["độ", "phẩy", "chấm", "°", "°c", "℃"]);
const fmt = (n) => String(n).replace(".", ",");

const THERMAL_ANCHORS = [
  { key: "forehead", words: ["trán"] },
  { key: "palm", words: ["lòng", "bàn", "tay"] },
  { key: "palm", words: ["bàn", "tay"] },
  { key: "sole", words: ["lòng", "bàn", "chân"] },
  { key: "sole", words: ["bàn", "chân"] },
];

const matchThermalAnchor = (tokens, i) => {
  const th = THERMAL_ANCHORS.find((a) => startsWith(tokens, i, a.words));
  return th ? { key: th.key, next: i + th.words.length, isBp: false } : null;
};

// Bỏ các từ đệm giữa vị trí đo và con số; dừng nếu hết vế
function skipFiller(tokens, i, filler) {
  while (i < tokens.length && filler.has(tokens[i].w) && !endsClause(tokens[i - 1])) i++;
  return i;
}

// Kiểm tra sau phần lẻ nhiệt độ có hợp lệ không (hết vế, cuối câu, đơn vị/mốc đo kế tiếp hoặc cụm nói lại)
const fractionTailOk = (tokens, f) =>
  endsClause(tokens[f.next - 1]) || !tokens[f.next] || AFTER_FRACTION_OK.has(tokens[f.next].w) || matchCorrectionPhrase(tokens, f.next) !== null;

// Tiêu thụ đơn vị nhiệt độ đứng ngay sau số ("độ", "độ c", "°c", "°", "℃", "oC", "C")
function consumeTempUnit(tokens, next) {
  if (endsClause(tokens[next - 1])) return next;
  const w = tokens[next]?.w;
  if (w === "°c" || w === "℃" || w === "oc" || w === "c") return next + 1;
  if (w === "°" || w === "độ") {
    const k = next + 1;
    return !endsClause(tokens[k - 1]) && tokens[k]?.w === "c" ? k + 1 : k;
  }
  return next;
}

// Nhiệt độ: "36,5", "36 độ 2", "36°5", "36°C5", "36°rưỡi", "ba mươi sáu hai"; ngoài 34–42 °C hoặc đơn vị lạ trả null
function readTemperature(tokens, i) {
  const n = parseNumberAt(tokens, i);
  if (!n) return null;
  let value = n.value, next = n.next;
  if (!endsClause(tokens[next - 1]) && !(n.raw && /[.,]/.test(n.raw))) {
    let j = next;
    if (TEMP_SEP.has(tokens[j]?.w)) {
      const isDo = tokens[j].w === "độ";
      j++;
      if (isDo && !endsClause(tokens[j - 1]) && tokens[j]?.w === "c") j++;
    }
    if (!endsClause(tokens[j - 1]) && tokens[j]?.w === "rưỡi") { value += 0.5; next = j + 1; }
    else if (j > next && !endsClause(tokens[j - 1])) {
      const f = parseFraction(tokens, j);
      if (f?.bad || (f && !fractionTailOk(tokens, f))) return null;
      if (f) { value = Number(`${value}.${f.digits}`); next = f.next; }
      else next = j;
    } else if (j === next && n.raw === null && value >= 34 && value <= 42) {
      // Phần lẻ không có chữ "độ" sau số bằng chữ 34..42: không thỏa điều kiện đứng sau thì trả null
      const f = parseFraction(tokens, j, true);
      if (f?.bad || (f && !fractionTailOk(tokens, f))) return null;
      if (f) { value = Number(`${value}.${f.digits}`); next = f.next; }
    }
  }
  next = consumeTempUnit(tokens, next);
  if ((!endsClause(tokens[next - 1]) && NOT_TEMP_UNIT.has(tokens[next]?.w)) || value < 34 || value > 42) return null;
  const rounded = Math.round(value * 100) / 100;
  return { entry: { value: rounded, display: fmt(rounded) }, next };
}

// Đọc lời nói đã qua maskResidualPii; trả đề xuất cho từng chỉ số (null nếu chưa nghe được)
export function extractSpokenVitals(speechText) {
  const tokens = tokenize(speechText);
  const result = { forehead: null, palm: null, sole: null, bpLeft: null, bpRight: null };
  const keep = (key, entry) => {
    const prev = result[key];
    result[key] = { ...entry, changed: Boolean(prev && prev.display !== entry.display), previous: prev && prev.display !== entry.display ? prev.display : "" };
  };
  let lastBpAt = -99;
  let otherPersonBpAt = -1;
  let otherPersonBareHandOnly = false;
  const claimedBpEnds = new Set();
  const isRecentBp = (idx) => idx - lastBpAt <= 12;
  const matchAnchor = (idx, forceRecentBp) => bpAnchor(tokens, idx, forceRecentBp || isRecentBp(idx)) || matchThermalAnchor(tokens, idx);
  const readAtAnchor = (anchor) => {
    if (anchor.isBp) {
      const bothEnd = consecutiveHandEnd(tokens, anchor);
      if (bothEnd !== null) { anchor.skipTo = bothEnd; return null; }
      return readBloodPressure(tokens, skipFiller(tokens, anchor.next, BP_FILLER));
    }
    if (endsClause(tokens[anchor.next - 1])) return null;
    return readTemperature(tokens, skipFiller(tokens, anchor.next, THERMAL_FILLER));
  };
  const readBare = (idx, isBp) => (isBp ? readBloodPressure(tokens, idx) : readTemperature(tokens, idx));

  for (let i = 0; i < tokens.length; i++) {
    const anchor = matchAnchor(i, false);
    if (!anchor) {
      // Chỉ nhớ mốc "huyết áp"/"ha" khi không phải tiền sử người nhà và sau nó (qua từ đệm) không có ngay số huyết áp
      const kw = bpKeywordLen(tokens, i);
      if (kw) {
        const afterKw = i + kw;
        const otherBefore = isOtherPersonContext(tokens, i);
        const isHistory = otherBefore && isBpHistory(tokens, afterKw);
        if (otherBefore && !isHistory) {
          otherPersonBpAt = afterKw;
          otherPersonBareHandOnly = false;
        } else if (!otherBefore) {
          const rel = otherPersonAfterBpEnd(tokens, afterKw);
          if (rel) {
            otherPersonBpAt = rel.end;
            otherPersonBareHandOnly = rel.bareHandOnly;
          }
        }
        lastBpAt = isHistory || readBloodPressure(tokens, skipFiller(tokens, afterKw, BP_FILLER)) ? -99 : afterKw - 1;
        i += kw - 1;
      }
      continue;
    }
    // Luật 1(a): mốc tay không có "huyết áp"/"ha" ngay trước mà liền trước có số huyết áp chưa tay nào nhận -> bỏ
    if (anchor.isBp && !anchor.hasLeadingBp && hasUnclaimedBpBefore(tokens, i, claimedBpEnds)) {
      i = anchor.next - 1;
      continue;
    }
    if (anchor.isBp) lastBpAt = i;
    const isOtherPerson = isOtherPersonContext(tokens, i);
    // Sau "huyết áp của mẹ cao/thấp" không kèm số, chỉ chặn mốc tay đứng một mình; mốc có "huyết áp" nói lại đọc bình thường
    const continuedOther = anchor.isBp
      && !(otherPersonBareHandOnly && anchor.hasLeadingBp)
      && isContinuedOtherPerson(tokens, otherPersonBpAt, i);
    if (isOtherPerson || continuedOther) {
      if (isOtherPerson && anchor.isBp) {
        otherPersonBpAt = i;
        otherPersonBareHandOnly = false;
      }
      i = anchor.next - 1;
      continue;
    }
    if (anchor.isBp) {
      otherPersonBpAt = -1;
      otherPersonBareHandOnly = false;
    }
    if (isOldContext(tokens, i) || isConditionalContext(tokens, i)) { i = anchor.next - 1; continue; }
    const found = readAtAnchor(anchor);
    if (!found) { i = (anchor.skipTo ?? anchor.next) - 1; continue; }
    // Luật 1(b): cùng vế ngay sau số là tên tay kia không có số riêng -> hủy cả hai tay
    if (anchor.isBp) {
      const dropTo = trailingOtherHandEnd(tokens, found.next, anchor.key, readAtAnchor);
      if (dropTo !== null) { i = dropTo - 1; continue; }
    }
    const isOtherAnchorAt = (idx) => { const a = matchAnchor(idx, anchor.isBp); return Boolean(a && a.key !== anchor.key); };
    if (isPostNumberInvalid(tokens, found.next, isOtherAnchorAt)) { i = found.next - 1; continue; }
    keep(anchor.key, found.entry);
    if (anchor.isBp) claimedBpEnds.add(found.next);
    const nextPos = applyCorrections(tokens, { key: anchor.key, isBp: anchor.isBp, afterNum: found.next, result, keep, matchAnchor, readAtAnchor, readBare });
    if (anchor.isBp && result[anchor.key]) {
      claimedBpEnds.add(nextPos);
      lastBpAt = nextPos - 1;
    }
    i = nextPos - 1;
  }
  return result;
}
