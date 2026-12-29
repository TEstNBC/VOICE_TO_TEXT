// T150: nhận ra ý "ra lệnh/kê thêm" trong một vế đã bỏ dấu, nhưng không nhầm "tăng huyết áp" (tên bệnh) là kê thêm.

import { COMMON_DRUG_NAMES, isRecognizedDrugName } from "./bare-drug-order-data.js";
import { NEW_ORDER_PATTERN } from "./pii-guard-patterns.js";

// Danh sách ĐÓNG (người dùng đã duyệt): chỉ chữ "tăng" đứng ngay trước các tên này mới được hiểu là tên bệnh.
const DISEASE_NAMES =
  "huyet\\s+ap|men\\s+gan|duong\\s+huyet|mo\\s+mau|lipid\\s+mau|cholesterol|triglycerid|(?:acid|axit)\\s+uric|" +
  "nhan\\s+ap|tieu\\s+cau|bach\\s+cau|men\\s+tim|ap\\s+luc\\s+dong\\s+mach\\s+phoi";
// "vô căn" phía sau phải xóa cùng: bỏ dấu thành "vo can", trùng chữ "cần" (ra lệnh) trong NEW_ORDER_PATTERN.
const DISEASE_AFTER_TANG_RE = new RegExp(`\\btang\\s+(?:${DISEASE_NAMES})(?:\\s+vo\\s+can)?\\b`, "g");

// Dòng MỞ ĐẦU bằng "Tăng <tên bệnh>" (văn bản đã bỏ dấu): bộ soát cặp dòng dùng để không nối sát làm mất ranh giới từ
export const TANG_DISEASE_LINE_START_RE = new RegExp(`^tang\\s+(?:${DISEASE_NAMES})\\b`);

// DANH SÁCH CHO PHÉP: ngoài tên bệnh ở trên, dòng được nới chỉ được chứa các phần dưới đây, tên thuốc và dấu câu.
// Mốc thời gian phải có chữ số đứng trước ("5 năm"); chữ "năm" đứng một mình cũng là số 5 nên không tính
const TIME_SPAN_RE = /(?<![\p{L}\p{N}.,/])\d{1,3}(?:[.,]\d)?\s*(?:nam|thang|tuan|tuoi|ngay\s+tuoi)\b/gu;
// Cụm tự khai và từ nối. "dùng" đứng một mình KHÔNG được: bỏ dấu trùng với "dừng"
const SELF_REPORT_PHRASE_RE = /\b(?:tien\s+su|dang\s+dung|dang\s+uong|tu\s+mua|co|va|kem\s+theo)\b/g;
const PUNCTUATION_RE = /[.,;:!?()–—-]/g;

// Chữ CÓ DẤU được phép: chặn từ trùng dạng bỏ dấu ("đáng dùng", "đang dừng", "cố"...)
const ACCENTED_WORDS = new Set(
  (
    "tiền sử đang dùng uống tự có và kèm năm tháng tuần ngày tuổi tăng huyết áp đường mỡ máu " +
    "nhãn tiểu cầu bạch lực động mạch phổi vô căn"
  ).split(" "),
);
const stripAccent = (word) => word.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

// rawText: dòng gốc còn dấu. Chữ gõ không dấu thì giữ nguyên, chữ có dấu phải nằm trong danh sách
export function hasOnlyAllowedAccents(rawText) {
  const words = String(rawText ?? "").normalize("NFC").toLowerCase().match(/\p{L}+/gu) ?? [];
  return words.every((word) => stripAccent(word) === word || ACCENTED_WORDS.has(word));
}

// T151/T152: isRecognizedDrugName khớp theo đuôi nên "stoplosartan" cũng là "thuốc". Riêng phần nới chỉ nhận token toàn
// chữ cái; tên khớp theo đuôi không được mở đầu bằng chữ ra lệnh (gồm mọi chữ ra lệnh 1 từ của NEW_ORDER_PATTERN như
// "ke", "cho", "can"... để "kelosartan", "cholosartan" không lọt). Tên có sẵn nguyên chữ trong danh sách thì luôn nhận.
const GLUED_COMMAND_PREFIX_RE =
  /^(?:them|ngung|dung|stop|gap|bid|tang|giam|doi|thoi|cat|bo|add|x|ke|toa|nen|cho|hay|phai|can|thi|se|len|nang|bs|uong)/;
const isCleanDrugName = (token) =>
  COMMON_DRUG_NAMES.has(token) ||
  (/^[a-z]+$/.test(token) && !GLUED_COMMAND_PREFIX_RE.test(token) && isRecognizedDrugName(token));

// Cả dòng (mọi vế) bỏ hết phần cho phép thì không được còn chữ hay số nào ngoài tên thuốc
function isAllowedLine(normFull) {
  const rest = normFull
    .replace(DISEASE_AFTER_TANG_RE, " . ")
    .replace(TIME_SPAN_RE, " . ")
    .replace(SELF_REPORT_PHRASE_RE, " . ")
    .replace(PUNCTUATION_RE, " ");
  // Thuốc phối hợp viết "losartan/amlodipin", "perindopril+amlodipin": token phải là tên thuốc như T150
  // và từng phần quanh "/" "+" đều là tên thuốc sạch (phần rỗng như "+amlodipin" thì không qua)
  return rest.split(/\s+/).every((token) => !token ||
    (isRecognizedDrugName(token) && token.split(/[/+]/).every(isCleanDrugName)));
}

// Cách soát cũ: chữ "tăng" nào cũng tính, không nới tên bệnh
export const hasStrictNewOrderIntent = (normClause) => NEW_ORDER_PATTERN.test(String(normClause ?? ""));

// normClause: vế đã qua normalizeNoAccent (bỏ dấu, chữ thường); normFull: cả dòng chứa vế đó.
// Còn sót bất kỳ token lạ nào thì xử lý chặt như cũ.
export function hasNewOrderIntent(normClause, normFull = normClause) {
  const text = String(normClause ?? "");
  if (!isAllowedLine(String(normFull ?? ""))) return NEW_ORDER_PATTERN.test(text);
  return NEW_ORDER_PATTERN.test(text.replace(DISEASE_AFTER_TANG_RE, " "));
}
