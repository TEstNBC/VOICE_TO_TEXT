// Chuẩn bị nháp trước khi xuất Word: bộ đọc của Word coi dòng như "5/12 tái khám" hay "Huyết áp ở nhà 130/80" là tiêu đề
// nên có thể bỏ dòng đó hoặc chuyển sang mục khác. Ở đây thêm dấu "–" đầu các dòng này để Word giữ đúng chữ, đúng mục.

import { listDraftLines } from "../merge/viet-y-editor-sync.js";
import { parseDraftForVietYTemplate } from "../word-export/viet-y-draft-parser.js";
import { shouldSkipDraftLine } from "../word-export/viet-y-draft-parser-helpers.js";

const WORD_BUCKETS = { sec3: "sec3Notes", sec4d: "sec4dLines", sec4e: "sec4eLines", sec4f: "sec4fg" };
const PROBE = "zzz";
// Mục 4(d), 4(e) trong Word chỉ có bảng số đo: giữ thêm dòng chữ ở đây có thể che mất số đo thật
const TABLE_ONLY_KEYS = new Set(["sec4d", "sec4e"]);

// Hỏi thẳng bộ đọc Word: dòng này có làm nó đổi mục hoặc bị bỏ mất không
function isMisreadByWord(line, key) {
  const major = `${key.charAt(3)}/ X`;
  const letter = key === "sec4fg" ? "(g)" : /^sec[24][a-f]$/.test(key) ? `(${key.charAt(4)})` : "";
  const targetBucket = WORD_BUCKETS[key] ?? key;
  const bucket = parseDraftForVietYTemplate([major, letter, line, PROBE])[targetBucket] ?? [];
  if (!bucket.includes(PROBE)) return true;
  // Dùng chung shouldSkipDraftLine để chỉ bỏ qua đúng dòng chờ điền/xét nghiệm/Mục 7–12 do code sinh
  return !TABLE_ONLY_KEYS.has(key) && !bucket.includes(line) && !shouldSkipDraftLine(targetBucket, line);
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
