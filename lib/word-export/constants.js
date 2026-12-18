// Hằng số định dạng, tiêu đề mẫu và bảng màu chuẩn dùng cho xuất hồ sơ Word (.docx) trên RAM.
// Tất cả mã màu là hex 6 ký tự (không dấu #) khớp bảng màu @theme của app/globals.css.

export const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const CLINIC_HEADER_TITLE = "PHÒNG KHÁM AN TÂM — CƠ SỞ 01";

export const DOCUMENT_MAIN_TITLE = "PHIẾU TỔNG HỢP THÔNG TIN BUỔI KHÁM";

export const WORD_EXPORT_DISCLAIMER =
  "Lưu ý an toàn: Tài liệu được tổng hợp từ nguồn ghi nhận buổi khám có gắn nhãn nguồn gốc và đã được bác sĩ kiểm tra, ký xác nhận. Hệ thống phần mềm không tự chẩn đoán và không tự kê đơn thuốc. (Dữ liệu mẫu Giai đoạn 1).";

export const WORD_FONT_FAMILY = "Be Vietnam Pro";
export const WORD_MAX_DRAFT_LEN = 12000;
export const WORD_MAX_LAB_ITEMS = 100;
export const WORD_MAX_LAB_FIELD_LEN = 160;
export const WORD_MAX_APPROVED_AT_LEN = 32;

export const WORD_COLORS = {
  ink: "202A3B",
  muted: "778194",
  brand: "4168C8",
  ok: "26866F",
  alert: "AD4A27",
  line: "E5E8ED",
  headerBg: "EFF3FF",
  pageBg: "F6F7F8",
};
