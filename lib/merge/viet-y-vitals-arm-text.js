// Chuẩn hóa MỘT dòng trước khi đọc huyết áp hai tay. Không chắc thì xóa cặp số (để trống), không đoán.

import { isValidBloodPressure, stripReferenceParens } from "./viet-y-reference-guard.js";
import { clauseBefore, dropSincePhrase, isOldAfter, isOldBefore } from "./viet-y-vitals-scope.js";
import { isOtherArmClean, TAIL_RE } from "./viet-y-vitals-trust.js";

const PAIR = "\\d{2,3}\\s*\\/\\s*(?:\\[\\d{2,3}\\?\\]|\\d{2,3})";
const HAND = "(?:\\(viết tay\\)\\s*)?";
const END = "(?![\\p{L}])";
// Đánh dấu cặp số đã bị xóa vì không chắc; dòng có dấu này không được lấy huyết áp chung
export const DROPPED = "(bỏ)";
// Chặn chi phí bậc hai với dòng dài bất thường
const MAX_MARKS = 8;

// "HA T/P:", "HA (T/P):", "HA trái/phải:", "HA P/T:" (tay ghi trước ứng với cặp số trước)
const COMBINED_RE = new RegExp(
  `(?<![\\p{L}])(?:HA|huyết\\s*áp|áp\\s*huyết)${END}\\s*(?:(?:đích|mục\\s*tiêu)\\s*)?(?:(?:2|hai)\\s*tay\\s*)?\\(?\\s*(?:tay\\s*)?(T\\s*\\/\\s*P|P\\s*\\/\\s*T|trái\\s*\\/\\s*phải|phải\\s*\\/\\s*trái)${END}\\s*\\)?\\s*(?:[:=]\\s*)?`,
  "iu",
);
const TWO_PAIRS_RE = new RegExp(
  `^${HAND}(${PAIR})(?!\\d)(?:\\s*mm\\s*Hg)?\\s*(?:[\\/\\-–,;|]|và)\\s*${HAND}(${PAIR})(?!\\d|\\s*\\/)`,
  "iu",
);
// "Nhịp tim T/P: 80/82" không phải cặp huyết áp, khi kiểm tra coi như một số nhịp tim
const HR_COMBINED_RE = /(?<![\p{L}])(?:nhịp\s*tim|nhịp\s*mạch|mạch|HR)\s*\(?\s*(?:T\s*\/\s*P|P\s*\/\s*T)\s*\)?\s*[:=]?\s*\d{2,3}\s*\/\s*\d{2,3}/giu;
const ANY_PAIR_RE = /(?<!\d)(?:[7-9]\d|[12]\d\d)\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3})/g;

const ARM = `(?<![\\p{L}])(?<!bàn\\s{0,3})`;
// Nhãn tay không có ":" mà ngay sau là cặp số
const NO_COLON_RE = new RegExp(`${ARM}tay\\s*(?:trái|phải|T|P)${END}(?=\\s+${HAND}(${PAIR})(?!\\d|\\s*\\/\\s*[\\d\\[]|[.,]\\d))`, "giu");
// Nhãn tay kèm cặp số (có hoặc không có ":")
const MARK_PAIR_RE = new RegExp(`${ARM}((?:(?:tay|bên)\\s*)?(trái|phải|T|P))${END}(\\s*(?:(?:đích|mục\\s*tiêu)\\s*)?(?:[:=]\\s*)?(?:là\\s*)?${HAND})(${PAIR})`, "giu");
// Dòng phiếu mở đầu bằng "Tay ..." đã có luật T44 riêng
const TAY_HEAD_RE = /^\s*(?:[-*•]\s*)?Tay\s*(?:trái|phải|T|P)\s*[:=]/iu;

// Ngoặc tham chiếu không tính là chữ lạ. Ngoặc "tham khảo" còn lại tới đây là lời kể (nhãn đã đổi ở
// viet-y-reference-word.js), cũng không tính
const plain = (s) => stripReferenceParens(s).replace(/\(\s*tham\s*khảo[^()\n]{0,100}\)/giu, "");
const isClean = (text, markAt) => isOtherArmClean(plain(text), plain(text.slice(0, markAt)).length);
// Sau hai cặp là nhãn tham chiếu không kèm số của riêng nó (có thể kèm nhóm tuổi): nhãn nói về cả hai cặp
const REF_GROUP = "(?:(?:[:\\-–][ \\t]{0,3}|[ \\t]{1,3})(?:(?:cho|của|ở|với)[ \\t]{1,3})?(?:người[ \\t]{1,3}(?:lớn(?:[ \\t]{1,3}tuổi)?|già|cao[ \\t]{1,3}tuổi)|trẻ[ \\t]{1,3}(?:em|nhỏ)|phụ[ \\t]{1,3}nữ|(?:nam|nữ)(?:[ \\t]{1,3}giới)?))";
const REF_TAIL = "(?:[ \\t]{1,3}(?:19|20)\\d\\d|[ \\t]{0,3}\\([ \\t]{0,3}WHO(?:[ \\t]{1,3}(?:19|20)\\d\\d)?[ \\t]{0,3}\\))?";
const BOTH_REF_RE = new RegExp(
  `^[\\s,.;\\-–]{0,6}(?:mm\\s*Hg)?[\\s,.;\\-–]{0,6}(\\(\\s{0,3})?(?:(?:số|giá trị|chỉ số|trị số)\\s+)?tham\\s*chi[ếê]u(?:\\s+WHO)?(?:\\s+(?:19|20)\\d\\d)?(?:${REF_GROUP}${REF_TAIL})?\\s{0,3}(?:\\)(?!\\s{0,3}[:=]?\\s{0,3}[\\d<>≤≥])|(?=$|[.,;|]))`,
  "iu",
);
// "HA T/P: a / b" -> "HA T: a, HA P: b"; không đúng hai cặp đáng tin thì xóa hết cặp số phía sau nhãn
function splitCombined(line) {
  const m = line.match(COMBINED_RE);
  if (!m) return line;
  const head = line.slice(0, m.index);
  const rest = line.slice(m.index + m[0].length);
  const blank = head + "HA: " + rest.replace(ANY_PAIR_RE, DROPPED);
  const two = rest.match(TWO_PAIRS_RE);
  // Dạng viết gọn dễ lẫn nên chặt hơn: cùng mệnh đề phía trước hoặc bất kỳ đâu phía sau có chữ số cũ thì bỏ
  if (!two || isOldBefore(line, m.index) || TAIL_RE.test(dropSincePhrase(clauseBefore(line, m.index))) || TAIL_RE.test(m[0]) || TAIL_RE.test(rest.slice(two[0].length)) || BOTH_REF_RE.test(rest.slice(two[0].length))) return blank;
  const tail = rest.slice(two[0].length);
  // Cặp thứ ba (huyết áp hợp lệ) ở bất kỳ đâu phía sau thì không biết hai cặp nào là của hai tay
  const checkTail = tail.replace(HR_COMBINED_RE, "mạch 0");
  const extra = checkTail.split("|").some((cell) => !/tham\s*chiếu/iu.test(cell) && (cell.match(ANY_PAIR_RE) || []).some(isValidBloodPressure));
  const values = [two[1], two[2]].map((v) => v.replace(/\s+/g, ""));
  if (extra || !values.every(isValidBloodPressure)) return blank;
  const [left, right] = /^(?:P|phải)/iu.test(m[1]) ? [values[1], values[0]] : values;
  return `${head}HA T: ${left}, HA P: ${right}${tail}`;
}

// "Tay trái 130/80" -> "Tay trái: 130/80", chỉ khi từ đầu dòng tới đó toàn thành phần đã biết
function addColons(line) {
  let out = line;
  let added = 0;
  for (const m of line.matchAll(NO_COLON_RE)) {
    const at = m.index + added;
    if (added >= MAX_MARKS || !isValidBloodPressure(m[1]) || !isClean(out, at)) break;
    const end = at + m[0].length;
    out = `${out.slice(0, end)}:${out.slice(end)}`;
    added += 1;
  }
  return out;
}

// Giữa hai tay viết liền nhau chỉ có dấu ngăn, đơn vị ("T: 170/100, P: 160/90")
const SAME_LIST_RE = /^\s*(?:mm\s*Hg)?\s*(?:[,;\/\-–]|và)?\s*$/iu;

// Dòng không mở đầu bằng "Tay ...": chỉ xóa cặp số mà chữ đích / số cũ nói tới, chữ lạ khác không tính
function dropOld(line) {
  // Cả dòng không có chữ đích/số cũ thì khỏi xét từng nhãn (dòng rất dài vẫn nhanh)
  if (TAY_HEAD_RE.test(line) || !TAIL_RE.test(line)) return line;
  let [out, last] = ["", 0];
  // Cặp số trước là số cũ do chữ dẫn đầu cụm: { end, isLeft } để tay kia viết liền sau đó cũng bị xóa
  let led = null;
  for (const m of line.matchAll(MARK_PAIR_RE)) {
    const valueAt = m.index + m[1].length + m[3].length;
    const end = valueAt + m[4].length;
    const isLeft = /^t/i.test(m[2]);
    const inOldList = led !== null && led.isLeft !== isLeft && SAME_LIST_RE.test(line.slice(led.end, m.index));
    const oldBefore = isOldBefore(line, valueAt);
    led = oldBefore ? { end, isLeft } : null;
    if (!oldBefore && !inOldList && !isOldAfter(line, end)) continue;
    out += line.slice(last, valueAt) + DROPPED;
    last = end;
  }
  return out + line.slice(last);
}


// Trả nguyên dòng cũ nếu không phải sửa gì
export function normalizeArmLine(line) {
  const source = String(line ?? "");
  const nfc = source.normalize("NFC");
  const out = dropOld(addColons(splitCombined(nfc)));
  return out === nfc ? source : out;
}
