// Nhận nhãn bên tay chen giữa một dòng phiếu. Không chắc nhãn đó nói về số đo thì để trống.

import { hasReferenceKeyword } from "./viet-y-reference-guard.js";
import { isOtherArmClean } from "./viet-y-vitals-trust.js";

// Theo sau nhãn phải là huyết áp hoặc tên chỉ số; "tay trái: 73" trơ là một mục trong danh sách
const AFTER_MARK = "(?:\\((?!viết tay)[^()\\n]{0,40}\\)\\s*)?(?:(?:là|đo(?:\\s*được)?)\\s*)?(?:[:=]\\s*)?(?:\\(viết tay\\)\\s*)?(?:\\d{2,3}\\s*\\/\\s*(?:\\d{2,3}|\\[)|HA(?![\\p{L}])|Huyết|Áp|Nhịp|HR(?![\\p{L}])|Mạch)";
// "Tay phải:" / "tay T 103/64" (không tính "bàn tay"), hoặc "P:" / "bên phải:"
const SIDE_MARK_RE = new RegExp(
  `(?<![\\p{L}])(?<!bàn\\s{0,3})(?:tay\\s*(trái|phải|T|P)(?![\\p{L}])(?=\\s*${AFTER_MARK})|(?:bên\\s*)?(trái|phải|T|P)(?=\\s*[:=]\\s*${AFTER_MARK}))`,
  "giu",
);
// Chỉ là nhãn đổi bên khi đứng đầu ô, sau dấu ngăn, số, đơn vị, "và" hoặc tên chỉ số; sau lời kể ("đau", "đích:") thì không
const ANCHOR_RE = /(?:[|;,.\/\-–\]\)%•+>]|\d|mmHg|phút|l\/p|bpm|°\s*C|°|℃|(?<![\p{L}])(?:HA|HR|tim|mạch|áp|và)(?:\s{0,3}:)?)$/iu;
const isAnchored = (text, index) => {
  const head = text.slice(Math.max(0, index - 40), index).trimEnd();
  return head ? ANCHOR_RE.test(head) : index <= 40;
};
// "T: 72", "P: 95": nhãn ngắn theo sau là một số trơ (không phải huyết áp "118/74")
const NUM_MARK_RE = /(?<![\p{L}])(?<!bàn\s{0,3})(T|P)\s*[:=]\s*\d{2,3}(?![\d\/])/giu;
const isLeftMark = (m) => /^t/i.test(m[1] || m[2]);

// "(BT)", "(bình thường)" chỉ là nhận xét nên không nằm trong danh sách này
const REF_LINE_RE = /tham\s*(?:chiếu|khảo)|(?<![\p{L}])(?:ref|reference|target|who|range)(?![\p{L}])|mục\s*tiêu|ngưỡng/iu;
const HEAD_RE = /^\s*(?:[-*•]\s*)?(?:Tay\s*)?(trái|phải|T|P)\s*[:=]/iu;

// Vị trí nhãn tay kia đầu tiên nếu xung quanh có chữ lạ, ngược lại -1
function doubtfulMarkAt(line, headEnd, headIsLeft) {
  const rest = line.slice(headEnd);
  for (const m of rest.matchAll(SIDE_MARK_RE)) {
    if (isLeftMark(m) !== headIsLeft) return isOtherArmClean(rest, m.index) ? -1 : headEnd + m.index;
  }
  return -1;
}

// Dòng này có lý do để không tin số của tay kia hay không (xét cả chữ trong ngoặc)
export function isOtherArmDoubtful(rawLine, headIsLeft) {
  const line = String(rawLine ?? "").normalize("NFC");
  const head = line.match(HEAD_RE);
  return REF_LINE_RE.test(line) || (Boolean(head) && doubtfulMarkAt(line, head[0].length, headIsLeft) >= 0);
}

// Vị trí trong dòng mà từ đó trở đi không rõ số của tay nào (hết dòng nếu không có)
export function unclearArmAt(line) {
  const head = line.match(HEAD_RE);
  // Dòng không mở đầu bằng "Tay" chỉ bị cắt khi có nhãn tay KHÁC đứng sau lời kể
  if (!head || !/tay/iu.test(head[0])) {
    let side = null;
    // Cả "T: 72"/"P: 95" (số trơ như nhịp tim) cũng là nhãn tay; chỉ dùng để cắt khi đứng sau lời kể
    const marks = [...line.matchAll(SIDE_MARK_RE), ...line.matchAll(NUM_MARK_RE)].sort((a, b) => a.index - b.index);
    for (const m of marks) {
      if (isAnchored(line, m.index)) side = isLeftMark(m);
      else if (side !== null && isLeftMark(m) !== side) return m.index;
    }
    return line.length;
  }
  const headIsLeft = /^t/i.test(head[1]);
  let isLeft = headIsLeft;
  for (const m of line.matchAll(SIDE_MARK_RE)) {
    if (m.index < head[0].length) continue;
    if (isAnchored(line, m.index)) isLeft = isLeftMark(m);
    else if (isLeftMark(m) !== isLeft) return m.index;
  }
  const doubtfulAt = doubtfulMarkAt(line, head[0].length, headIsLeft);
  return doubtfulAt >= 0 ? doubtfulAt : line.length;
}

// "HA tay phải: 104/65", "HA: P: 110/70, T: 111/71": bên chỉ thuộc đúng cặp số đó, không đổi tay của đầu mục
const AFTER_BP_WORD_RE = /(?<![\p{L}])(?:HA|huyết\s*áp)(?:\s{0,3}:)?\s{0,3}$/iu;
const SCOPED_VALUE_RE = /^[^\d\[]{0,40}\d{2,3}\s*\/\s*(?:\[\d{2,3}\?\]|\d{2,3})(?:\s*mm\s*Hg)?/iu;

const LIST_GAP_RE = /^[\s,;\/.\-–]*$/;

// Cắt một ô theo nhãn bên; đoạn đứng sau chữ tham chiếu trong cùng ô không được coi là số đo
export function splitBySide(cell, isLeft, openList) {
  const parts = [];
  // listEnd: chỗ kết thúc cặp số của danh sách HA; 0 nghĩa là danh sách còn mở từ ô trước
  let [from, side, listEnd] = [0, isLeft, openList ? 0 : -1];
  let afterReference = false;
  const push = (to, partSide = side) => {
    if (to <= from) return;
    const text = cell.slice(from, to);
    parts.push({ text, isLeft: partSide, afterReference });
    afterReference ||= hasReferenceKeyword(text);
    from = to;
  };
  for (const m of cell.matchAll(SIDE_MARK_RE)) {
    if (m.index < from) continue;
    push(m.index);
    const markLeft = isLeftMark(m);
    if (!isAnchored(cell, m.index)) {
      // Tay kia chỉ được nhắc trong lời kể: phần sau không rõ của tay nào (null)
      if (markLeft !== side) side = null;
      continue;
    }
    // "Tay ..." viết hoa là mở đầu mục mới; "tay ...", "T:", "P:" liền sau danh sách là mục tiếp theo
    const inList = listEnd >= 0 && !m[0].startsWith("Tay") && LIST_GAP_RE.test(cell.slice(listEnd, m.index));
    const scoped = (inList || AFTER_BP_WORD_RE.test(cell.slice(Math.max(0, m.index - 16), m.index))) && cell.slice(m.index, m.index + 80).match(SCOPED_VALUE_RE);
    if (scoped) {
      listEnd = m.index + scoped[0].length;
      push(listEnd, markLeft);
    } else side = markLeft;
  }
  push(cell.length);
  return { parts, isLeft: side, openList: listEnd >= 0 && LIST_GAP_RE.test(cell.slice(listEnd)) };
}
