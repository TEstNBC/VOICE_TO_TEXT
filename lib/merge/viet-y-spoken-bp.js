// Đọc huyết áp hai tay từ chuỗi token lời nói (tách từ viet-y-spoken-vitals.js để giữ mỗi tệp dưới 200 dòng).
// Chứa luật chống nhầm tay khi số nói trước tên tay (vòng 4).

import { startsWith } from "./viet-y-spoken-context.js";
import { endsClause, parseNumberAt } from "./viet-y-spoken-number.js";

// Từ đệm giữa vị trí đo và con số (không bỏ qua "tay"/"trái"/"phải" để không nuốt nhãn tay kia)
export const BP_FILLER = new Set(["", "là", "khoảng", "đo", "được", "ở", ":", "="]);
// Từ đệm đứng trước nhãn tay (gồm "phía", "tay" cho "phía tay trái", "ở tay bên trái")
const PRE_HAND_FILLER = new Set(["ở", "bên", "đo", "là", "cánh", "của", "cho", "với", "phía", "tay"]);
const PULSE_FILLER = new Set(["", "là", "khoảng", "đo", "được", "đều", ":", "="]);
const PULSE_SINGLE_UNIT = new Set(["lần/phút", "l/p", "l/ph", "l/phút", "bpm", "phút", "%"]);
const PULSE_PER_MINUTE_WORDS = new Set(["/", "trên", "một", "mỗi", "1"]);
const NOT_BP_UNIT = new Set([
  "tuổi", "ngày", "tháng", "tuần", "năm", "mg", "g", "ml", "viên", "lần",
  "phút", "giờ", "kg", "cm", "mcg", "gói", "ống", "tiếng", "giây", "phần", "%", "h",
  "mm", "milimét", "milimet",
]);

const sideOf = (w) => (w === "trái" || w === "t" ? "left" : w === "phải" || w === "p" ? "right" : "");
export const bpKeywordLen = (tokens, k) => (startsWith(tokens, k, ["huyết", "áp"]) ? 2 : tokens[k]?.w === "ha" ? 1 : 0);

// Tiêu thụ đơn vị huyết áp hợp lệ: "mmHg", "mm Hg", "milimét thủy ngân"
function consumeBpUnit(tokens, next) {
  if (endsClause(tokens[next - 1])) return { next, validUnit: false };
  const w = tokens[next]?.w;
  if (w === "mmhg") return { next: next + 1, validUnit: true };
  if (w === "mm" && !endsClause(tokens[next]) && tokens[next + 1]?.w === "hg") return { next: next + 2, validUnit: true };
  if ((w === "milimét" || w === "milimet") && !endsClause(tokens[next]) && (tokens[next + 1]?.w === "thủy" || tokens[next + 1]?.w === "thuỷ") && !endsClause(tokens[next + 1]) && tokens[next + 2]?.w === "ngân") {
    return { next: next + 3, validUnit: true };
  }
  return { next, validUnit: false };
}

// Huyết áp: "128 trên 82", "128/82", "một trăm hai trên tám mươi"
export function readBloodPressure(tokens, i) {
  const slash = tokens[i]?.w.match(/^(\d{2,3})\/(\d{2,3})$/);
  let sys, dia, next;
  if (slash) [sys, dia, next] = [Number(slash[1]), Number(slash[2]), i + 1];
  else {
    const a = parseNumberAt(tokens, i);
    if (!a || endsClause(tokens[a.next - 1]) || !["trên", "/"].includes(tokens[a.next]?.w)) return null;
    const b = parseNumberAt(tokens, a.next + 1);
    if (!b) return null;
    [sys, dia, next] = [a.value, b.value, b.next];
  }
  const unit = consumeBpUnit(tokens, next);
  next = unit.next;
  if ((!unit.validUnit && !endsClause(tokens[next - 1]) && NOT_BP_UNIT.has(tokens[next]?.w)) || sys < 70 || sys > 260 || dia < 30 || dia > 150 || sys <= dia) return null;
  return { entry: { sys, dia, display: `${sys}/${dia}` }, next };
}

// Tìm mốc huyết áp có nhãn tay; hasLeadingBp = ngay trước tên tay là "huyết áp"/"ha"
export function bpAnchor(tokens, i, recentBp) {
  let len = bpKeywordLen(tokens, i);
  if (len) {
    let k = i + len;
    while (k < tokens.length && ["tay", "cánh", "ở", "đo", "bên"].includes(tokens[k].w) && !endsClause(tokens[k - 1])) k++;
    const side = !endsClause(tokens[k - 1]) ? sideOf(tokens[k]?.w) : "";
    return side ? { key: side === "left" ? "bpLeft" : "bpRight", next: k + 1, isBp: true, hasLeadingBp: true } : null;
  }
  if (tokens[i]?.w === "tay" && !endsClause(tokens[i]) && sideOf(tokens[i + 1]?.w) && (len = bpKeywordLen(tokens, i + 2)) && !bpAnchor(tokens, i + 2, false)) {
    return { key: sideOf(tokens[i + 1].w) === "left" ? "bpLeft" : "bpRight", next: i + 2 + len, isBp: true, hasLeadingBp: false };
  }
  if (recentBp && (tokens[i]?.w === "tay" || tokens[i]?.w === "bên") && !endsClause(tokens[i]) && sideOf(tokens[i + 1]?.w)) {
    return { key: sideOf(tokens[i + 1].w) === "left" ? "bpLeft" : "bpRight", next: i + 2, isBp: true, hasLeadingBp: false };
  }
  return null;
}

// Hai nhãn tay đứng liền nhau (cách bằng "và", "với", "," hoặc không có gì): trả vị trí kết thúc nhãn thứ hai
export function consecutiveHandEnd(tokens, bp) {
  if (tokens[bp.next - 1]?.stop) return null;
  let m = bp.next;
  if ((tokens[m]?.w === "và" || tokens[m]?.w === "với") && !tokens[m].stop) m++;
  const other = bpAnchor(tokens, m, true);
  if (other && other.key !== bp.key) return other.next;
  const bareSide = sideOf(tokens[m]?.w);
  return bareSide && (bareSide === "left" ? "bpLeft" : "bpRight") !== bp.key ? m + 1 : null;
}

// Bỏ một cụm mạch / nhịp / nhịp thở / SpO2 ("mạch 78 lần một phút", "mạch đều 78", "mạch 78 không đều", "nhịp thở 18", "SpO2 98") ngay trước end
function skipOnePulseBefore(tokens, end) {
  const from = Math.max(0, end - 14);
  for (let p = from; p < end; p++) {
    const w = tokens[p].w;
    const kwLen = w === "mạch" || w === "spo2"
      ? 1
      : startsWith(tokens, p, ["nhịp", "tim"]) || startsWith(tokens, p, ["nhịp", "thở"])
        ? 2
        : w === "nhịp" ? 1 : 0;
    if (!kwLen) continue;
    let k = p + kwLen;
    while (k < end && !endsClause(tokens[k - 1])) {
      if (PULSE_FILLER.has(tokens[k].w)) { k += 1; continue; }
      if (k + 1 < end && startsWith(tokens, k, ["không", "đều"])) { k += 2; continue; }
      break;
    }
    if (k >= end || endsClause(tokens[k - 1])) continue;
    const n = parseNumberAt(tokens, k);
    if (!n || n.next > end) continue;
    let u = n.next;
    if (u < end && !endsClause(tokens[u - 1])) {
      if (PULSE_SINGLE_UNIT.has(tokens[u].w)) u += 1;
      else if (tokens[u].w === "phần" && u + 1 < end && !endsClause(tokens[u]) && tokens[u + 1].w === "trăm") u += 2;
      else if (tokens[u].w === "lần") {
        if (u + 2 < end && !endsClause(tokens[u]) && PULSE_PER_MINUTE_WORDS.has(tokens[u + 1].w) && !endsClause(tokens[u + 1]) && tokens[u + 2].w === "phút") u += 3;
        else if (u + 1 < end && !endsClause(tokens[u]) && tokens[u + 1].w === "phút") u += 2;
        else u += 1;
      }
    }
    // Cho phép mô tả tính chất mạch đứng sau số hoặc đơn vị ("mạch 78 đều", "mạch 78 không đều")
    if (u < end && !endsClause(tokens[u - 1])) {
      if (tokens[u].w === "đều") u += 1;
      else if (u + 1 < end && startsWith(tokens, u, ["không", "đều"])) u += 2;
    }
    if (u === end) return p;
  }
  return end;
}

// Bỏ tối đa 3 cụm mạch / nhịp / nhịp thở / SpO2 liền nhau ngay trước end (cho phép dấu phẩy giữa các cụm, dừng ở dấu hết câu)
function skipPulseBefore(tokens, end) {
  let cur = end;
  for (let count = 0; count < 3 && cur > 0; count++) {
    const prev = skipOnePulseBefore(tokens, cur);
    if (prev === cur) break;
    cur = prev;
    if (cur > 0 && tokens[cur - 1].stop) break;
  }
  return cur;
}

// Luật 1(a): liền trước mốc tay không có "huyết áp"/"ha" đứng ngay trước (bỏ qua từ đệm trước tay, cụm mạch và dấu phẩy/chấm)
// có một số huyết áp chưa tay nào nhận -> số đó có thể của tay này, không đọc số phía sau
export function hasUnclaimedBpBefore(tokens, anchorIdx, claimedBpEnds) {
  let end = anchorIdx;
  while (end > 0 && PRE_HAND_FILLER.has(tokens[end - 1].w)) end--;
  end = skipPulseBefore(tokens, end);
  while (end > 0 && PRE_HAND_FILLER.has(tokens[end - 1].w)) end--;
  if (end === 0 || claimedBpEnds.has(end)) return false;
  const from = Math.max(0, end - 14);
  for (let s = from; s < end; s++) {
    const bp = readBloodPressure(tokens, s);
    if (bp && bp.next === end) return true;
  }
  return false;
}

// Luật 1(b): sau khi đọc số cho một tay, cùng vế (không có dấu phẩy/chấm) ngay sau số là tên tay kia
// và tay kia không có số riêng phía sau (cho phép dấu phẩy giữa tên tay kia và số của nó) -> hủy số đang xét và bỏ qua tay kia
export function trailingOtherHandEnd(tokens, afterNum, key, readAtAnchor) {
  if (afterNum >= tokens.length || endsClause(tokens[afterNum - 1])) return null;
  let q = afterNum;
  let other = bpAnchor(tokens, q, true);
  while (!other && q < tokens.length && PRE_HAND_FILLER.has(tokens[q].w) && !endsClause(tokens[q])) {
    q++;
    other = bpAnchor(tokens, q, true);
  }
  if (!other || other.key === key) return null;
  const otherNum = !tokens[other.next - 1]?.stop ? readAtAnchor(other) : null;
  const otherTrailingHand = Boolean(otherNum && !endsClause(tokens[otherNum.next - 1]) && bpAnchor(tokens, otherNum.next, true));
  return otherNum && !otherTrailingHand ? null : (other.skipTo ?? other.next);
}
