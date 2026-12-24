// Tìm dòng nháp ứng với từng hàng của bảng nhiệt (4d) và bảng PI (4e).
// Luật "dòng nào thuộc hàng nào" được hỏi thẳng bộ đọc của Word, không chép lại, để hai bên không bao giờ lệch.

import { toWordSafeDraft } from "../auto-draft/word-safe-draft.js";
import { VIET_Y_PI_MERIDIANS, VIET_Y_THERMAL_ZONES } from "../merge/viet-y-extractor.js";
import { extractEditableBlocksFromDraft } from "../merge/viet-y-editor-sync.js";
import { parseDraftForVietYTemplate } from "../word-export/viet-y-draft-parser.js";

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

// Các dòng trong ô 4d/4e mà tờ Word không in ra (chữ gõ tự do), để màn hình vẫn báo cho bác sĩ biết
export function listHiddenLines(draft, blockKey) {
  const items = readBlockLines(draft, blockKey) ?? [];
  const references = new Set(parseBlockLines(blockKey, items.map((item) => item.line)).tempReferenceLines);
  const seen = new Set();
  return items
    .filter(({ line, claims }) => {
      const isShown = [...claims].some((key) => !seen.has(key));
      claims.forEach((key) => seen.add(key));
      return line.trim() && !isShown && !references.has(line.trim()) && !isNoPiLine(line);
    })
    .map(({ line }) => line.trim());
}
