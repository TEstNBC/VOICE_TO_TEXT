import test from "node:test";
import assert from "node:assert/strict";
import {
  MASKED_PII_TOKEN,
  CCCD_PATTERN,
  VN_MOBILE_PHONE_PATTERN,
  VN_LANDLINE_PHONE_PATTERN,
  LABELED_PII_PATTERN,
  NAME_AFTER_PATIENT_PATTERN,
  ADDRESS_NO_COLON_PATTERN,
  EMAIL_PATTERN,
  LEADING_CONCLUSION_PATTERN,
  INLINE_DIAGNOSIS_RX_PATTERN,
  NEGATION_CONTEXT_PATTERN,
  HISTORY_CONTEXT_PATTERN,
  SELF_REPORT_PATTERN,
  NEW_ORDER_PATTERN,
  BLOCKED_HEADING_PATTERN,
} from "../lib/merge/pii-guard-patterns.js";

// Tạo RegExp mới mỗi lần kiểm tra để tránh dính lastIndex với mẫu có cờ g
function hasMatch(pattern, text) {
  return new RegExp(pattern.source, pattern.flags).test(text);
}

function getMatches(pattern, text) {
  return text.match(new RegExp(pattern.source, pattern.flags)) || [];
}

test("MASKED_PII_TOKEN là chuỗi không rỗng", () => {
  assert.equal(typeof MASKED_PII_TOKEN, "string");
  assert.ok(MASKED_PII_TOKEN.trim().length > 0);
});

test("CCCD_PATTERN khớp đúng 12 chữ số, không khớp 11 hoặc 13 chữ số", () => {
  assert.deepEqual(getMatches(CCCD_PATTERN, "Mã ca CA-001 có số giả 012345678901"), ["012345678901"]);
  assert.equal(hasMatch(CCCD_PATTERN, "Số 11 chữ số 01234567890"), false);
  assert.equal(hasMatch(CCCD_PATTERN, "Số 13 chữ số 0123456789012"), false);
});

test("VN_MOBILE_PHONE_PATTERN khớp SĐT di động giả, không chạm ngày giờ và huyết áp", () => {
  assert.equal(hasMatch(VN_MOBILE_PHONE_PATTERN, "Liên hệ 0900123456"), true);
  assert.equal(hasMatch(VN_MOBILE_PHONE_PATTERN, "Số quốc tế +84 912 345 678"), true);
  assert.equal(hasMatch(VN_MOBILE_PHONE_PATTERN, "Số ngăn cách 098.123.4567"), true);
  assert.equal(hasMatch(VN_MOBILE_PHONE_PATTERN, "Khám lúc 12/05/2026 14:30, huyết áp 120/80 mmHg"), false);
  assert.equal(hasMatch(VN_MOBILE_PHONE_PATTERN, "Số cố định giả 02812345678"), false);
});

test("VN_LANDLINE_PHONE_PATTERN khớp SĐT cố định giả, không chạm ngày giờ và huyết áp", () => {
  assert.equal(hasMatch(VN_LANDLINE_PHONE_PATTERN, "Tổng đài giả 02812345678"), true);
  assert.equal(hasMatch(VN_LANDLINE_PHONE_PATTERN, "Số bàn +84 24 3825 1234"), true);
  assert.equal(hasMatch(VN_LANDLINE_PHONE_PATTERN, "Khám lúc 12/05/2026 14:30, huyết áp 120/80 mmHg"), false);
  assert.equal(hasMatch(VN_LANDLINE_PHONE_PATTERN, "Số di động giả 0900123456"), false);
});

test("LABELED_PII_PATTERN khớp nhãn định danh có dấu hai chấm và dừng trước dấu câu", () => {
  assert.deepEqual(
    getMatches(LABELED_PII_PATTERN, "Họ và tên: Nguyễn Văn Giả, mạch 80 lần/phút"),
    ["Họ và tên: Nguyễn Văn Giả"],
  );
  assert.deepEqual(
    getMatches(LABELED_PII_PATTERN, "SĐT: 0900123456; Địa chỉ: 12 Đường Giả"),
    ["SĐT: 0900123456", "Địa chỉ: 12 Đường Giả"],
  );
  assert.equal(hasMatch(LABELED_PII_PATTERN, "Mã ca: CA-001, nhiệt độ: 37.2 độ C"), false);
});

test("NAME_AFTER_PATIENT_PATTERN khớp tên giả nhiều từ viết hoa, không khớp một từ viết hoa", () => {
  assert.deepEqual(
    getMatches(NAME_AFTER_PATIENT_PATTERN, "Bệnh nhân Nguyễn Văn Giả vào khám vì ho"),
    ["Bệnh nhân Nguyễn Văn Giả"],
  );
  assert.equal(hasMatch(NAME_AFTER_PATIENT_PATTERN, "Họ tên là Trần Thị Mẫu"), true);
  assert.equal(hasMatch(NAME_AFTER_PATIENT_PATTERN, "Bệnh nhân Nam vào khám"), false);
  assert.equal(hasMatch(NAME_AFTER_PATIENT_PATTERN, "Bệnh nhân nam 40 tuổi"), false);
});

test("ADDRESS_NO_COLON_PATTERN khớp địa chỉ không dấu hai chấm có số nhà hoặc tên riêng", () => {
  assert.deepEqual(
    getMatches(ADDRESS_NO_COLON_PATTERN, "Địa chỉ 12 Đường Giả, Phường Mẫu; tiền sử khỏe"),
    ["Địa chỉ 12 Đường Giả, Phường Mẫu"],
  );
  assert.equal(hasMatch(ADDRESS_NO_COLON_PATTERN, "địa chỉ Khu Phố Giả"), true);
  assert.equal(hasMatch(ADDRESS_NO_COLON_PATTERN, "Địa chỉ chưa ghi nhận rõ"), false);
  assert.equal(hasMatch(ADDRESS_NO_COLON_PATTERN, "Địa chỉ: 12 Đường Giả"), false);
});

test("EMAIL_PATTERN khớp email giả và bỏ qua chuỗi không hợp lệ", () => {
  assert.deepEqual(
    getMatches(EMAIL_PATTERN, "Liên hệ bacsi.gia+test@example.vn để nhận lịch"),
    ["bacsi.gia+test@example.vn"],
  );
  assert.equal(hasMatch(EMAIL_PATTERN, "Mã ca CA-001 không có miền@localhost"), false);
});

test("LEADING_CONCLUSION_PATTERN chỉ khớp nhãn kết luận/kê toa ở đầu dòng (văn bản bỏ dấu)", () => {
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "chan doan: viem hong cap"), true);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "huong dieu tri ngoai tru"), true);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "thuoc: amlodipin 5mg"), true);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "dieu tri: amlodipin 5mg"), true);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "benh: tang huyet ap do 2"), true);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "dx: pneumonia"), true);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "rx: amoxicillin"), true);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "benh nhan bao chan doan o tuyen truoc"), false);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "thuoc cu benh nhan quen mang"), false);
  assert.equal(hasMatch(LEADING_CONCLUSION_PATTERN, "trieu chung sot nhe hai ngay"), false);
});

test("INLINE_DIAGNOSIS_RX_PATTERN khớp cụm chẩn đoán hoặc chỉ định giữa câu (văn bản bỏ dấu)", () => {
  assert.equal(hasMatch(INLINE_DIAGNOSIS_RX_PATTERN, "ghi nhan nghi ngo viem phoi"), true);
  assert.equal(hasMatch(INLINE_DIAGNOSIS_RX_PATTERN, "benh nhan nen dung thuoc ha sot"), true);
  assert.equal(hasMatch(INLINE_DIAGNOSIS_RX_PATTERN, "benh nhan bi tang huyet ap do 2"), true);
  assert.equal(hasMatch(INLINE_DIAGNOSIS_RX_PATTERN, "goi y viem phoi"), true);
  assert.equal(hasMatch(INLINE_DIAGNOSIS_RX_PATTERN, "ho khan; dx: pneumonia"), true);
  assert.equal(hasMatch(INLINE_DIAGNOSIS_RX_PATTERN, "sot nhe; rx: amoxicillin"), true);
  assert.equal(hasMatch(INLINE_DIAGNOSIS_RX_PATTERN, "benh nhan ho khan hai ngay, khong sot"), false);
});

test("NEGATION_CONTEXT_PATTERN khớp từ phủ định trong văn bản bỏ dấu", () => {
  assert.equal(hasMatch(NEGATION_CONTEXT_PATTERN, "khong sot, chua ghi nhan dau nguc"), true);
  // Mỗi từ phủ định đứng riêng đều phải được nhận ("không" và "chưa")
  assert.equal(hasMatch(NEGATION_CONTEXT_PATTERN, "khong sot nhe"), true);
  assert.equal(hasMatch(NEGATION_CONTEXT_PATTERN, "chua ghi nhan dau nguc"), true);
  assert.equal(hasMatch(NEGATION_CONTEXT_PATTERN, "sot nhe ve chieu"), false);
});

test("HISTORY_CONTEXT_PATTERN khớp ngữ cảnh tiền sử/tự dùng thuốc (văn bản bỏ dấu)", () => {
  assert.equal(hasMatch(HISTORY_CONTEXT_PATTERN, "tien su tang huyet ap, tu mua thuoc o nha"), true);
  assert.equal(hasMatch(HISTORY_CONTEXT_PATTERN, "kham hom nay ghi nhan ho khan"), false);
});

test("SELF_REPORT_PATTERN khớp lời bệnh nhân tự khai (văn bản bỏ dấu)", () => {
  assert.equal(hasMatch(SELF_REPORT_PATTERN, "benh nhan tu khai dang dung thuoc huyet ap"), true);
  assert.equal(hasMatch(SELF_REPORT_PATTERN, "ghi nhan mach 80 lan/phut"), false);
});

test("NEW_ORDER_PATTERN khớp từ khóa kê đơn/chỉ định mới (văn bản bỏ dấu)", () => {
  assert.equal(hasMatch(NEW_ORDER_PATTERN, "nen tang lieu va ke them thuoc"), true);
  assert.equal(hasMatch(NEW_ORDER_PATTERN, "benh nhan dang dung 1 vien moi sang"), false);
});

test("BLOCKED_HEADING_PATTERN khớp tiêu đề mục cấm và cho qua tiêu đề an toàn (văn bản bỏ dấu)", () => {
  assert.equal(hasMatch(BLOCKED_HEADING_PATTERN, "chan doan so bo"), true);
  assert.equal(hasMatch(BLOCKED_HEADING_PATTERN, "thong tin benh nhan"), true);
  assert.equal(hasMatch(BLOCKED_HEADING_PATTERN, "tien su va trieu chung"), false);
});
