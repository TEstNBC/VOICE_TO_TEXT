// Xử lý chuỗi nói lại / sửa lời đứng ngay sau số đo vừa nhận.
// Chỉ qua danh sách từ đệm cố định để số của chỉ số khác không đè lên số đúng.

import { endsClause, isNumberToken } from "./viet-y-spoken-number.js";
import { isPostNumberInvalid, startsWith } from "./viet-y-spoken-context.js";

// Cụm sửa lời khớp thẳng ("không phải" + số mơ hồ nên đánh dấu ambiguous -> trả null; "à không"/"sai rồi" lấy số mới)
const CORR_DIRECT = [
  { words: ["à", "không", "phải"], invalidate: false, switchLoc: true, ambiguous: true },
  { words: ["à", "không"], invalidate: false, switchLoc: true },
  { words: ["không", "phải"], invalidate: false, switchLoc: true, ambiguous: true },
  { words: ["sai", "rồi"], invalidate: false, switchLoc: true },
];
// Cụm nói lại có thể kèm "xin lỗi", "à", "ờ" phía trước.
// "đọc lại"/"nói lại" không kèm số mới thì giữ số đang có; nhóm "nhầm"/"sửa lại"/"đính chính" không có số mới thì trả null.
const CORR_CORES = [
  { words: ["nói", "nhầm"], invalidate: true, switchLoc: true, hasNham: true },
  { words: ["đọc", "nhầm"], invalidate: true, switchLoc: true, hasNham: true },
  { words: ["nói", "lại"], invalidate: false, switchLoc: false },
  { words: ["đọc", "lại"], invalidate: false, switchLoc: false },
  { words: ["sửa", "lại"], invalidate: true, switchLoc: true },
  { words: ["đính", "chính"], invalidate: true, switchLoc: true },
  { words: ["không", "phải"], invalidate: false, switchLoc: true, ambiguous: true },
  { words: ["sai", "rồi"], invalidate: false, switchLoc: true },
  { words: ["nhầm"], invalidate: true, switchLoc: true, hasNham: true },
];

// Từ đệm cố định duy nhất được phép đứng giữa số vừa nhận và cụm nói lại
const CORR_GAP_WORDS = new Set(["", "độ", "c", "nhé", "ạ", "ấy", "à", "ờ", "ừ", "xin", "lỗi", "tôi", "em", "để", "bị"]);
const CORR_LINK = new Set(["", "là", "thành", "khoảng", "đo", "được", ":", "="]);
// Tránh bắt nhầm cụm đời thường như "uống nhầm thuốc" thành nói lại
const NON_CORR_BEFORE = new Set(["uống", "dùng", "ăn", "tiêm", "bôi", "nhỏ", "mua", "lấy", "gửi", "đưa", "chích", "xịt", "ngậm", "pha", "trộn"]);
const NON_CORR_AFTER = new Set(["thuốc", "liều", "tên", "chỗ", "người", "chai", "lọ", "viên", "gói", "ống", "phòng", "ngày", "giờ", "đường", "bệnh"]);

const toMatch = (item, end) => ({
  end, invalidate: item.invalidate, switchLoc: item.switchLoc, ambiguous: Boolean(item.ambiguous), hasNham: Boolean(item.hasNham),
});

// Khớp cụm nói lại tại startIdx. Trả { end, invalidate, switchLoc, ambiguous, hasNham } hoặc null.
export function matchCorrectionPhrase(tokens, startIdx) {
  for (const d of CORR_DIRECT) {
    if (startsWith(tokens, startIdx, d.words)) return toMatch(d, startIdx + d.words.length);
  }
  let k = startIdx;
  for (let n = 0; n < 3 && k < tokens.length; n++) {
    if (startsWith(tokens, k, ["xin", "lỗi"])) { k += 2; continue; }
    if (tokens[k].w === "à" || tokens[k].w === "ờ") { k++; continue; }
    break;
  }
  for (const core of CORR_CORES) {
    if (!startsWith(tokens, k, core.words)) continue;
    if (core.words.length === 1 && core.words[0] === "nhầm") {
      if (k > 0 && !endsClause(tokens[k - 1]) && NON_CORR_BEFORE.has(tokens[k - 1].w)) return null;
      if (!endsClause(tokens[k]) && NON_CORR_AFTER.has(tokens[k + 1]?.w)) return null;
    }
    return toMatch(core, k + core.words.length);
  }
  return null;
}

// Tìm cụm nói lại đứng ngay sau số vừa nhận (tối đa 3 từ đệm trong danh sách cố định). Gặp số hoặc từ khác thì dừng.
function findFollowingCorrection(tokens, afterNum) {
  for (let gap = 0; gap <= 3 && afterNum + gap < tokens.length; gap++) {
    const pos = afterNum + gap;
    const matched = matchCorrectionPhrase(tokens, pos);
    if (matched) return matched;
    if (!CORR_GAP_WORDS.has(tokens[pos].w)) return null;
  }
  return null;
}

// Cùng vế (chưa qua phẩy/chấm), tối đa 3 từ đệm lạ không chứa số hay vị trí đo khác rồi tới "nhầm":
// nếu ngay sau có số cùng loại thì mơ hồ -> trả null thay vì giữ số cũ
function findUnknownGapNham(tokens, afterNum, isBp, matchAnchor) {
  if (afterNum >= tokens.length || endsClause(tokens[afterNum - 1])) return null;
  for (let gap = 0; gap < 3 && afterNum + gap < tokens.length; gap++) {
    const pos = afterNum + gap;
    if (isNumberToken(tokens[pos].w) || matchAnchor(pos, isBp) || endsClause(tokens[pos])) return null;
    const matched = pos + 1 < tokens.length ? matchCorrectionPhrase(tokens, pos + 1) : null;
    if (matched?.hasNham) return { ...matched, invalidate: false, switchLoc: false, ambiguous: true };
  }
  return null;
}

const TRAILING_LOC_FILLER = new Set(["là", "ở", "của", "bên"]);

// Kiểm tra vị trí khác nói ngay sau số sửa (cho phép "là", "ở", "của", "bên"):
// kiểm tra mốc trước khi bỏ qua từ đệm để vẫn khớp được "bên phải"/"bên trái"
function trailingOtherLocationEnd(tokens, afterNum, { key, isBp, matchAnchor, readAtAnchor }) {
  if (afterNum >= tokens.length || tokens[afterNum - 1]?.stop) return null;
  let q = afterNum;
  let other = matchAnchor(q, isBp);
  while (!other && q < tokens.length && TRAILING_LOC_FILLER.has(tokens[q].w) && !tokens[q].stop) {
    q++;
    other = matchAnchor(q, isBp);
  }
  if (!other || other.isBp !== isBp || other.key === key) return null;
  return readAtAnchor(other) ? null : (other.skipTo ?? other.next);
}

// Xử lý chuỗi nói lại đứng ngay sau số vừa nhận (hỗ trợ nói lại nhiều lần liên tiếp).
// Trả về chỉ số token kế tiếp để vòng lặp chính đi tiếp.
export function applyCorrections(tokens, { key, isBp, afterNum, result, keep, matchAnchor, readAtAnchor, readBare }) {
  const isOtherAnchorAt = (idx) => { const a = matchAnchor(idx, isBp); return Boolean(a && a.key !== key); };
  let cursor = afterNum;
  while (cursor < tokens.length) {
    const first = findFollowingCorrection(tokens, cursor) || findUnknownGapNham(tokens, cursor, isBp, matchAnchor);
    if (!first) break;
    let { end: corrEnd, invalidate, switchLoc, ambiguous } = first;
    let more;
    while ((more = matchCorrectionPhrase(tokens, corrEnd)) !== null) {
      corrEnd = more.end;
      invalidate = invalidate || more.invalidate;
      switchLoc = switchLoc || more.switchLoc;
      ambiguous = ambiguous || more.ambiguous;
    }
    let p = corrEnd;
    while (p < tokens.length && CORR_LINK.has(tokens[p].w)) p++;

    const anchor = matchAnchor(p, isBp);
    if (anchor) {
      if (anchor.key !== key) {
        if (switchLoc) result[key] = null;
        return p;
      }
      const nextFound = readAtAnchor(anchor);
      if (!nextFound) {
        if (invalidate) result[key] = null;
        return anchor.skipTo ?? anchor.next;
      }
      if (ambiguous || isPostNumberInvalid(tokens, nextFound.next, isOtherAnchorAt)) {
        result[key] = null;
        return nextFound.next;
      }
      keep(key, nextFound.entry);
      cursor = nextFound.next;
      continue;
    }

    const nextFound = readBare(p, isBp);
    if (!nextFound) {
      const maskedOld = Boolean(tokens[p]?.w?.startsWith("‹"));
      if (invalidate || maskedOld) result[key] = null;
      return maskedOld ? p + 1 : corrEnd;
    }
    if (ambiguous || isPostNumberInvalid(tokens, nextFound.next, isOtherAnchorAt)) {
      result[key] = null;
      return nextFound.next;
    }
    const dropTo = trailingOtherLocationEnd(tokens, nextFound.next, { key, isBp, matchAnchor, readAtAnchor });
    if (dropTo !== null) {
      result[key] = null;
      return dropTo;
    }
    keep(key, nextFound.entry);
    cursor = nextFound.next;
  }
  return cursor;
}
