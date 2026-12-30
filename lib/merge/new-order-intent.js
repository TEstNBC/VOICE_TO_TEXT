// T150: nhận ra ý "ra lệnh/kê thêm" trong một vế đã bỏ dấu, nhưng không nhầm "tăng huyết áp" (tên bệnh) là kê thêm.

import { COMMON_DRUG_NAMES, isRecognizedDrugName } from "./bare-drug-order-data.js";
import { NEW_ORDER_PATTERN } from "./pii-guard-patterns.js";
import { RELAXED_DRUG_NAMES } from "./relaxed-drug-names.js";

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

// T152: isRecognizedDrugName khớp theo đuôi nên "kelosartan", "stoplosartan" cũng là "thuốc". Riêng phần nới chỉ nhận
// token có NGUYÊN trong danh sách tên thuốc, không khớp theo đuôi.
const isListedDrug = (word) => COMMON_DRUG_NAMES.has(word) || RELAXED_DRUG_NAMES.has(word);
// Soát cặp dòng có nối sát, nên "... amlodipin" + "losartan" thành "amlodipinlosartan": nhận đúng HAI tên nguyên dính nhau
const isCleanDrugName = (token) =>
  isListedDrug(token) ||
  (token.length <= 40 && [...token].some((_, i) => isListedDrug(token.slice(0, i)) && isListedDrug(token.slice(i))));

// Dòng dài hơn mức này thì không nới (soát chặt như trước T150): tiền sử thật không dài vậy, quét cả dòng cho
// từng vế sẽ chạy bậc hai và treo máy chủ
const MAX_RELAXED_LINE_LENGTH = 1000;
// Nhớ kết quả của dòng gần nhất: hasNewOrderIntent được gọi lại cho từng vế của cùng một dòng
let lastLine = null;
let lastAllowed = false;
function isAllowedLineCached(normFull) {
  if (normFull !== lastLine) [lastLine, lastAllowed] = [normFull, isAllowedLine(normFull)];
  return lastAllowed;
}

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
  const full = String(normFull ?? "");
  if (full.length > MAX_RELAXED_LINE_LENGTH || !isAllowedLineCached(full)) return NEW_ORDER_PATTERN.test(text);
  return NEW_ORDER_PATTERN.test(text.replace(DISEASE_AFTER_TANG_RE, " "));
}
