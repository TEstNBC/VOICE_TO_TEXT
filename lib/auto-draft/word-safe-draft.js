// Chuẩn bị nháp trước khi xuất Word: bộ đọc của Word coi dòng như "5/12 tái khám" hay "Huyết áp ở nhà 130/80" là tiêu đề
// nên có thể bỏ dòng đó hoặc chuyển sang mục khác. Ở đây thêm dấu "–" đầu các dòng này để Word giữ đúng chữ, đúng mục.

import { listDraftLines } from "../merge/viet-y-editor-sync.js";
import { parseDraftForVietYTemplate } from "../word-export/viet-y-draft-parser.js";

const WORD_BUCKETS = { sec3: "sec3Notes", sec4d: "sec4dLines", sec4e: "sec4eLines", sec4f: "sec4fg" };
const PROBE = "zzz";
// Đúng các dòng Word chủ ý bỏ qua: chỗ chờ điền của mẫu và dòng xét nghiệm (đã có bảng riêng)
const INTENTIONALLY_SKIPPED_RE =
  /^[-•*]?\s*(?:YBS\s+(?:kết luận|nhận định)\s*[:=]\s*\[BS[^\]]*\]|Bảng\s+Lục\s+bộ.*\[BS[^\]]*\]|\(1\)\s*[–-]\s*\(10\).*\[BS[^\]]*\]|Mục\s*7\s*\/.*|.*\[Nguồn:\s*xét nghiệm\])$/i;
// Mục 4(d), 4(e) trong Word chỉ có bảng số đo: giữ thêm dòng chữ ở đây có thể che mất số đo thật
const TABLE_ONLY_KEYS = new Set(["sec4d", "sec4e"]);

// Hỏi thẳng bộ đọc Word: dòng này có làm nó đổi mục hoặc bị bỏ mất không
function isMisreadByWord(line, key) {
  const major = `${key.charAt(3)}/ X`;
  const letter = key === "sec4fg" ? "(g)" : /^sec[24][a-f]$/.test(key) ? `(${key.charAt(4)})` : "";
  const bucket = parseDraftForVietYTemplate([major, letter, line, PROBE])[WORD_BUCKETS[key] ?? key] ?? [];
  if (!bucket.includes(PROBE)) return true;
  return !TABLE_ONLY_KEYS.has(key) && !bucket.includes(line) && !INTENTIONALLY_SKIPPED_RE.test(line);
}

// Kiểm lại lần cuối: có số đo nào bản gốc đọc được mà bản đã sửa lại thành trống không
function losesMeasurement(original, safe, hasSec5Text) {
  const before = parseDraftForVietYTemplate(original.split(/\r?\n/));
  const after = parseDraftForVietYTemplate(safe.split(/\r?\n/));
  const isEmpty = (value) => !value || value === "[trống]";
  const lost = (a, b) => Object.keys(a).some((field) => !isEmpty(a[field]) && isEmpty(b[field]) && field !== "note" && typeof a[field] === "string");
  return (
    before.tempRows.some((row, i) => lost(row, after.tempRows[i])) ||
    before.piRows.some((row, i) => lost(row, after.piRows[i])) ||
    lost(before.metrics, after.metrics) ||
    (hasSec5Text && before.sec5.length > 0 && after.sec5.length === 0)
  );
}

// Trả về nháp an toàn để gửi xuất Word; nháp không có dòng dễ nhầm thì giữ nguyên từng ký tự
export function toWordSafeDraft(draft) {
  const lines = listDraftLines(draft);
  const original = String(draft ?? "");
  if (!lines.some(({ key }) => /^sec[1-6]/.test(key))) return original;
  const safe = lines
    .map(({ line, key, isHeading }) => {
      const text = line.trim();
      if (isHeading || !text || /^─+$/.test(text) || !/^sec[1-6]/.test(key) || !isMisreadByWord(text, key)) return line;
      return `– ${text.replace(/^[-*•#]\s*/, "")}`;
    })
    .join("\n");
  // Chỉ coi là mất mạch lý khi ô mục 5 thật của nháp có chữ, tránh nhầm dòng như "5/12 tái khám" ở mục khác
  const hasSec5Text = lines.some(({ key, isHeading, line }) => key === "sec5" && !isHeading && Boolean(line.trim()));
  return safe !== original && losesMeasurement(original, safe, hasSec5Text) ? original : safe;
}
