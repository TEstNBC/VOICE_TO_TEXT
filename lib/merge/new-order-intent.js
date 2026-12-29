// T150: nhận ra ý "ra lệnh/kê thêm" trong một vế đã bỏ dấu, nhưng không nhầm "tăng huyết áp" (tên bệnh) là kê thêm.

import { NEW_ORDER_PATTERN } from "./pii-guard-patterns.js";

// Danh sách ĐÓNG (người dùng đã duyệt): chỉ chữ "tăng" đứng ngay trước các tên này mới được hiểu là tên bệnh.
const DISEASE_NAMES =
  "huyet\\s+ap|men\\s+gan|duong\\s+huyet|mo\\s+mau|lipid\\s+mau|cholesterol|triglycerid|(?:acid|axit)\\s+uric|" +
  "nhan\\s+ap|tieu\\s+cau|bach\\s+cau|men\\s+tim|ap\\s+luc\\s+dong\\s+mach\\s+phoi";
// "vô căn" phía sau phải xóa cùng: bỏ dấu thành "vo can", trùng chữ "cần" (ra lệnh) trong NEW_ORDER_PATTERN.
const DISEASE_AFTER_TANG_RE = new RegExp(`\\btang\\s+(?:${DISEASE_NAMES})(?:\\s+vo\\s+can)?\\b`, "g");

// Dòng MỞ ĐẦU bằng "Tăng <tên bệnh>" (văn bản đã bỏ dấu): bộ soát cặp dòng dùng để không nối sát làm mất ranh giới từ
export const TANG_DISEASE_LINE_START_RE = new RegExp(`^tang\\s+(?:${DISEASE_NAMES})\\b`);

// Số đi với năm/tháng/tuần/ngày tuổi/tuổi là mốc thời gian, không phải liều ("5 năm", "60 tuổi")
const TIME_SPAN_RE = /(?<![\p{L}\p{N}.,/])\p{N}+(?:[.,]\p{N}+)?\s*(?:nam|thang|tuan|ngay\s+tuoi|tuoi)\b/gu;
// Dấu hiệu liều hay cách dùng: chữ số còn lại, "/", số viết bằng chữ, đơn vị, thời điểm, tần suất, "khi ..."
const DOSE_SIGN_RE = new RegExp(
  "[\\p{N}/×]|\\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|chuc|tram|nghin|ngan|nua|ruoi|x|" +
    "mg|mcg|ug|g|ml|ui|iu|u|dv|don\\s+vi|vien|vi|v|ong|goi|giot|nhat|xit|tab|tabs|caps?|puffs?|" +
    "lieu|gap|lan|moi|hang|ngay|sang|trua|chieu|toi|dem|khuya|gio|tieng|phut|tuan|thang|truoc|ngu|khi|" +
    "bid|tid|qid|qd|od|bd|tds|qhs|prn|stat|" +
    // Ý đổi thuốc (ngưng, bỏ, thay, khởi trị, duy trì...) cũng là cách dùng
    "ngung|bo|giam|thay|ha|khoi|bat\\s+dau|duy\\s+tri|tiep|chi\\s+dinh|kem)\\b|\\b[qbt]\\.\\s*(?:\\d|[di]\\b)",
  "u",
);

// Cách soát cũ: chữ "tăng" nào cũng tính, không nới tên bệnh
export const hasStrictNewOrderIntent = (normClause) => NEW_ORDER_PATTERN.test(String(normClause ?? ""));

const removeDiseaseNames = (text) => text.replace(DISEASE_AFTER_TANG_RE, " ");

// normClause: vế đã qua normalizeNoAccent (bỏ dấu, chữ thường); normFull: cả dòng chứa vế đó.
// Chỉ nới khi cả dòng KHÔNG còn dấu hiệu liều/cách dùng; có nghi ngờ thì xử lý chặt như cũ.
export function hasNewOrderIntent(normClause, normFull = normClause) {
  const text = String(normClause ?? "");
  const rest = removeDiseaseNames(String(normFull ?? "")).replace(TIME_SPAN_RE, " ");
  if (DOSE_SIGN_RE.test(rest)) return NEW_ORDER_PATTERN.test(text);
  // Xóa cụm tên bệnh rồi mới soát; "tăng" còn lại (tăng liều, tăng amlodipin) vẫn bị bắt
  return NEW_ORDER_PATTERN.test(removeDiseaseNames(text));
}
