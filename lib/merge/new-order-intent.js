// T112: nhận ra ý "ra lệnh/kê thêm" trong một vế đã bỏ dấu, nhưng không nhầm "tăng huyết áp" (tên bệnh) là kê thêm.

import { NEW_ORDER_PATTERN } from "./pii-guard-patterns.js";

// Danh sách ĐÓNG (người dùng đã duyệt): chỉ chữ "tăng" đứng ngay trước các tên này mới được hiểu là tên bệnh.
// "vô căn" phía sau phải xóa cùng: bỏ dấu thành "vo can", trùng chữ "cần" (ra lệnh) trong NEW_ORDER_PATTERN.
const DISEASE_AFTER_TANG_RE =
  /\btang\s+(?:huyet\s+ap|men\s+gan|duong\s+huyet|mo\s+mau|lipid\s+mau|cholesterol|triglycerid|(?:acid|axit)\s+uric|nhan\s+ap|tieu\s+cau|bach\s+cau|men\s+tim|ap\s+luc\s+dong\s+mach\s+phoi)(?:\s+vo\s+can)?\b/g;

// Vế có liều hoặc tần suất thì KHÔNG nới: "tăng huyết áp đang uống 2 viên" vẫn xử lý chặt như trước
const DOSE_OR_FREQUENCY_RE =
  /(?:\d|\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua)\b)\s*(?:mg|mcg|ug|g|ml|ui|iu|don\s+vi|vien|ong|goi|giot|nhat|lan)\b|\b(?:moi|hang)\s+(?:ngay|sang|trua|chieu|toi|tuan|gio)\b|\b(?:sang|trua|chieu|toi)\s+(?:sang|trua|chieu|toi)\b|\bq\.?\d+\.?h\b|\b(?:bid|tid|qid)\b|\b(?:moi|cach)\s+\d+\s*(?:gio|h)\b/;

// normClause: văn bản đã qua normalizeNoAccent (bỏ dấu, chữ thường)
export function hasNewOrderIntent(normClause) {
  const text = String(normClause ?? "");
  if (DOSE_OR_FREQUENCY_RE.test(text)) return NEW_ORDER_PATTERN.test(text);
  // Xóa cụm tên bệnh rồi mới soát; "tăng" còn lại (tăng liều, tăng amlodipin) vẫn bị bắt
  return NEW_ORDER_PATTERN.test(text.replace(DISEASE_AFTER_TANG_RE, " "));
}
