// Tìm dòng nháp ứng với từng hàng của bảng nhiệt (4d) và bảng PI (4e).
// Luật "dòng nào thuộc hàng nào" được hỏi thẳng bộ đọc của Word, không chép lại, để hai bên không bao giờ lệch.

import { toWordSafeDraft } from "../auto-draft/word-safe-draft.js";
import { VIET_Y_PI_MERIDIANS, VIET_Y_THERMAL_ZONES } from "../merge/viet-y-extractor.js";
import { extractEditableBlocksFromDraft } from "../merge/viet-y-editor-sync.js";
import { PI_MERIDIANS, TEMP_ZONES } from "../word-export/constants.js";
import { parseDraftForVietYTemplate } from "../word-export/viet-y-draft-parser.js";
import { splitTempClauses } from "../word-export/viet-y-temp-rows.js";

export const NO_DATA = "[chưa có trong nguồn]";
// Đúng câu của bản ghép khi chưa có hàng PI nào
export const NO_PI_LINE = "  Chưa ghi nhận bảng PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7).";
const NO_PI_RE = /^Chưa ghi nhận bảng PI/i;
const PROBE = "zzz";

const TEMP_ROWS = VIET_Y_THERMAL_ZONES.map(({ key, label, ref, min, max }) => ({
  key: key === "forehead" ? "head" : key, min, max, name: label, prefix: `  ${label} (${ref})`,
}));
const PI_ROWS = VIET_Y_PI_MERIDIANS.map(({ key, name, group, ref, min, max }) => ({
  key: key.toLowerCase(), min, max, name, prefix: `  ${name} (${group} ${ref})`,
}));

const TABLES = {
  sec4d: { rows: TEMP_ROWS, heading: "(d) X", bucket: "sec4dLines", parsedRows: "tempRows", field: "tempRaw" },
  sec4e: { rows: PI_ROWS, heading: "(e) X", bucket: "sec4eLines", parsedRows: "piRows", field: "piLeft" },
};

export const rowsOf = (blockKey) => TABLES[blockKey].rows;
export const blankLine = (row) => `${row.prefix}: ${NO_DATA}`;
export const isNoPiLine = (line) => NO_PI_RE.test(line.trim());

function parseBlockLines(blockKey, lines) {
  return parseDraftForVietYTemplate(["4/ X", TABLES[blockKey].heading, ...lines]);
}

// Các hàng mà bộ đọc Word sẽ gán cho dòng này: đặt dòng trước các dòng dò, hàng nào không đọc ra dòng dò là đã bị dòng này chiếm
export function claimedRows(blockKey, line) {
  const text = line.trim();
  const { rows, bucket, parsedRows, field } = TABLES[blockKey];
  if (!text) return new Set();
  const parsed = parseBlockLines(blockKey, [text, ...rows.map(({ name }) => `${name}: ${PROBE} | ${PROBE}`)]);
  if (!parsed[bucket].includes(text)) return new Set();
  return new Set(parsed[parsedRows].filter((row) => row[field] !== PROBE).map((row) => row.key));
}

// Đọc một hàng đúng như Word đọc, từ một dòng duy nhất
export function parseRow(blockKey, rowKey, line) {
  return parseBlockLines(blockKey, [line])[TABLES[blockKey].parsedRows].find((row) => row.key === rowKey);
}

// Dòng của một ô nháp, kèm bản đã qua toWordSafeDraft (chỉ khác dấu "–" đầu dòng) để tìm hàng; null nếu nháp không có ô này
export function readBlockLines(draft, blockKey) {
  const body = extractEditableBlocksFromDraft(draft).blocks[blockKey];
  if (body === undefined) return null;
  const safeBody = extractEditableBlocksFromDraft(toWordSafeDraft(draft)).blocks[blockKey] ?? body;
  const safeLines = safeBody.split("\n");
  return body.split("\n").map((line, i) => ({ line, claims: claimedRows(blockKey, safeLines[i] ?? line) }));
}

const wordsOf = (text) => String(text ?? "").toLowerCase().match(/\p{L}+|\p{N}+(?:[.,]\p{N}+)*/gu) ?? [];
const COLUMN_WORDS = new Set(["pi", "pr", "t", "p", "sóng", "wave", "c"]);
const ZONES = { sec4d: TEMP_ZONES, sec4e: PI_MERIDIANS };

// Kiểm tra một dòng đơn (hoặc một vế đã tách) có chữ hoặc số nào không vào bảng hay không
function isSinglePartlyHidden(blockKey, line, keys) {
  const text = line.replace(/\[(?:Nguồn:|ngoài chuẩn|chưa có)[^\]]*\]/gi, " ");
  const cut = text.search(/[:=|]/);
  const labels = keys.flatMap((key) => {
    const { name, prefix } = TABLES[blockKey].rows.find((row) => row.key === key);
    return [name, prefix, ZONES[blockKey].find((zone) => zone.key === key).label];
  });
  const labelWords = new Set(wordsOf(["nhiệt độ lưu đo tại pi", ...labels].join(" ")));
  if (cut < 0 || wordsOf(text.slice(0, cut)).some((word) => !labelWords.has(word))) return true;

  const shown = keys.flatMap((key) => {
    const row = parseRow(blockKey, key, line);
    return wordsOf([row.tempRaw, row.note, row.piLeft, row.piRight, row.prLeft, row.prRight, row.wave].filter(Boolean).join(" "));
  });
  return wordsOf(text.slice(cut)).some((word) => {
    const at = shown.indexOf(word);
    if (at >= 0) shown.splice(at, 1);
    return at < 0 && !COLUMN_WORDS.has(word) && word !== "trống";
  });
}

// Dòng có chữ hoặc số mà các hàng đọc ra không chứa: Word chỉ in một phần. Thà báo thừa còn hơn báo thiếu.
// Dòng nhiệt gộp nhiều vùng đọc đủ số thì tách theo từng vế trước khi đối chiếu để không báo thừa (T126f).
function isPartlyHidden(blockKey, line, keys) {
  if (blockKey === "sec4d") {
    const parts = splitTempClauses(line);
    if (parts.length > 1) {
      const allowed = new Set(keys);
      return parts.some((part) => {
        const partKeys = [...claimedRows("sec4d", part)].filter((key) => allowed.has(key));
        return partKeys.length === 0 || isSinglePartlyHidden("sec4d", part, partKeys);
      });
    }
  }
  return isSinglePartlyHidden(blockKey, line, keys);
}

// Các dòng trong ô 4d/4e mà tờ Word không in hoặc chỉ in một phần, để màn hình vẫn báo cho bác sĩ biết
export function listHiddenLines(draft, blockKey) {
  const items = readBlockLines(draft, blockKey) ?? [];
  const references = new Set(parseBlockLines(blockKey, items.map((item) => item.line)).tempReferenceLines);
  const seen = new Set();
  return items
    .filter(({ line, claims }) => {
      const keys = [...claims].filter((key) => !seen.has(key));
      const isShown = keys.length > 0 && !isPartlyHidden(blockKey, line.trim(), keys);
      claims.forEach((key) => seen.add(key));
      return line.trim() && !isShown && !references.has(line.trim()) && !isNoPiLine(line);
    })
    .map(({ line }) => line.trim());
}
