// T119: che dòng chỉ có họ tên người không kèm nhãn (ví dụ "Nguyễn Văn An" đứng một mình).
// Chỉ nhận dòng gồm 2-5 từ viết hoa chữ đầu (hoặc IN HOA toàn bộ), từ đầu là họ phổ biến,
// từ thứ hai là tên đệm hợp lệ khi có từ 3 trở lên; giữ nguyên gạch đầu dòng, dấu câu và thẻ nguồn.

import { MASKED_PII_TOKEN } from "./pii-guard-patterns.js";

// Danh sách họ phổ biến (đã bỏ dấu, chữ thường)
const SURNAMES = new Set(
  (
    "nguyen tran le pham hoang huynh phan vu vo dang bui do ho ngo duong ly dinh dao doan " +
    "luong truong mai la phung to ta cao dong lam trinh tong thai than trang trieu tu vuong " +
    "dieu quach quang kieu khuc khuat lai lang luc ma mac man mang nhu ninh ong phi pho " +
    "quan que tam thach thang thieu tho thoi thong tien ton tra ung uong vi vien vinh xa xuan yen"
  ).split(" "),
);

// Tên đệm thường gặp (đã bỏ dấu, chữ thường)
const MIDDLE_NAMES = new Set(
  (
    "van thi duc ngoc minh quang huu thanh thu hoang gia bao tuan anh xuan dinh phu trong duy " +
    "khanh ba tan nhat quoc si the trung vinh viet hai kim le my nguyet phuong thuy tra uyen " +
    "yen hoa hong lan huong thuong tuyet bich diem ha hanh hien lien loan nga ngan nhung oanh " +
    "quynh tam thao trang truc tu cong phuc loc tri tai nhu"
  ).split(" "),
);

// Từ y khoa/hành chính có thể trùng tên gọi khi cả dòng viết hoa chữ đầu
const CLINICAL_TAIL = new Set(
  (
    "so benh nhan huyet ap viem suy tim phoi gan than mau sot ho dau met thuoc lieu ngay gio " +
    "ket qua xet nghiem chan doan dieu tri kham xuat loet trao nguoc roi loan thieu chung su do"
  ).split(" "),
);

const TITLE_WORD = /^\p{Lu}\p{Ll}*$/u;
const TITLE_MIDDLE = /^\p{Lu}\p{Ll}+$/u;
const CAPS_WORD = /^\p{Lu}+$/u;

function normalizeWord(word) {
  return word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function nameShape(words) {
  const titleShape = words.every((word, i) => {
    const re = i === words.length - 1 ? TITLE_WORD : TITLE_MIDDLE;
    return re.test(word);
  });
  if (titleShape) return "title";
  const capsShape = words.every((word, i) => CAPS_WORD.test(word) && (i === words.length - 1 || word.length >= 2));
  return capsShape ? "caps" : "";
}

function isBareName(words) {
  if (words.length < 2 || words.length > 5) return false;
  const shape = nameShape(words);
  if (!shape) return false;
  // Dòng IN HOA toàn bộ dễ trùng tiêu đề mục (NHẬN ĐỊNH, TRIỆU CHỨNG...) nên chỉ nhận họ tên từ 3 từ
  if (shape === "caps" && words.length < 3) return false;
  const norm = words.map(normalizeWord);
  if (!SURNAMES.has(norm[0])) return false;
  if (norm.length >= 3) return MIDDLE_NAMES.has(norm[1]);
  return !CLINICAL_TAIL.has(norm[1]);
}

function maskLine(line) {
  // Tách phần đầu (thụt lề, gạch đầu dòng) và phần đuôi (dấu câu, thẻ nguồn) để giữ nguyên
  const leadMatch = line.match(/^(\s*(?:[-*+•]\s+)?)(.*)$/u);
  const lead = leadMatch[1];
  let body = leadMatch[2];
  let tag = "";
  const tagMatch = body.match(/\s*\[Nguồn:[^\]]*\]\s*$/iu);
  if (tagMatch) {
    tag = ` ${tagMatch[0].trim()}`;
    body = body.slice(0, tagMatch.index);
  }
  let punct = "";
  const punctMatch = body.match(/([.,;:!?]+)\s*$/u);
  if (punctMatch) {
    punct = punctMatch[1];
    body = body.slice(0, punctMatch.index);
  }
  const core = body.trim();
  const words = core.split(/[ \t\u00a0]+/u);
  if (!core || !isBareName(words)) return line;
  return `${lead}${MASKED_PII_TOKEN}${punct}${tag}`;
}

// Che các dòng chỉ gồm họ tên người, giữ nguyên các dòng khác
export function maskBareNameLines(text) {
  if (typeof text !== "string" || !text) return "";
  return text
    .split("\n")
    .map((line) => {
      if (line.endsWith("\r")) return `${maskLine(line.slice(0, -1))}\r`;
      return maskLine(line);
    })
    .join("\n");
}
