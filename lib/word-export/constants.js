// Hằng số định dạng, tiêu đề mẫu Việt Y, ngưỡng Bộ tứ chuẩn và bảng màu dùng cho xuất hồ sơ Word (.docx) trên RAM.
// Tất cả mã màu là hex 6 ký tự (không dấu #), giữ nguyên hằng số kiểm soát độ dài và tuyên bố an toàn.

export const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const CLINIC_HEADER_TITLE =
  "CÔNG TY CỔ PHẦN ĐẦU TƯ VIỆT Y — PHÒNG KHÁM VIỆT Y";

export const CLINIC_SUB_ADDRESS =
  "Số 61 đường Phạm Thị Tánh, Phường Chánh Hưng, TP. Hồ Chí Minh · Website: phongkhamviety.com";

export const DOCUMENT_MAIN_TITLE = "BỆNH ÁN VÀ HƯỚNG DẪN ĐIỀU TRỊ";

export const WORD_EXPORT_DISCLAIMER =
  "Lưu ý an toàn: Tài liệu được tổng hợp từ nguồn ghi nhận buổi khám có gắn nhãn nguồn gốc và đã được bác sĩ kiểm tra, ký xác nhận. Hệ thống phần mềm không tự chẩn đoán và không tự kê đơn thuốc. (Dữ liệu mẫu Giai đoạn 1).";

export const WORD_FONT_FAMILY = "Be Vietnam Pro";
export const WORD_MAX_DRAFT_LEN = 12000;
export const WORD_MAX_LAB_ITEMS = 100;
export const WORD_MAX_LAB_FIELD_LEN = 160;
export const WORD_MAX_APPROVED_AT_LEN = 5;

export const WORD_COLORS = {
  ink: "202A3B",
  muted: "64748B",
  brand: "2563EB",
  ok: "26866F",
  alert: "AD4A27",
  line: "D8E0EB",
  headerBg: "EFF3FF",
  pageBg: "F8FAFC",
  aiBoxBg: "EBF3FF",
  aiBoxBorder: "2563EB",
  aiBoxSoftBorder: "BFDBFE",
  aiText: "1E3A8A",
  warnYellowBg: "FFF3CD",
  warnYellowText: "92400E",
  alertRedBg: "FADBD8",
  alertRedText: "922B21",
  highBg: "FCE4EC",
  highText: "9B1C1C",
  lowBg: "E3F2FD",
  lowText: "1E40AF",
  headingBlue: "1D4ED8",
  headingRed: "B91C1C",
};

// Chuẩn 3 vùng đo của Bảng Nhiệt Lưu Việt Y
export const TEMP_ZONES = [
  { key: "head", label: "Đầu (đo tại trán)", normalText: "36,50°C - 36,90°C", min: 36.5, max: 36.9 },
  { key: "palm", label: "Lòng bàn tay Phải", normalText: "36,00°C - 36,40°C", min: 36.0, max: 36.4 },
  { key: "sole", label: "Lòng bàn chân", normalText: "35,70°C - 36,00°C", min: 35.7, max: 36.0 },
];

// Chuẩn 8 kinh của Bảng Lưu lượng thẩm thấu máu nuôi tế bào (PI) Việt Y
export const PI_MERIDIANS = [
  { key: "phoi", group: "TAY (>3,5 - <9)", label: "Phổi (N.cái)", min: 3.5, max: 9 },
  { key: "tambao", group: "TAY (>3,5 - <9)", label: "Tâm bào (N.giữa)", min: 3.5, max: 9 },
  { key: "daitrang", group: "TAY (>3,5 - <9)", label: "Đ.tràng (N.trỏ)", min: 3.5, max: 9 },
  { key: "cotim", group: "TAY (>3,5 - <9)", label: "Cơ tim (N.út)", min: 3.5, max: 9 },
  { key: "canty", group: "CHÂN (>2,5 - <7)", label: "Can tỳ (N.cái)", min: 2.5, max: 7 },
  { key: "daday", group: "CHÂN (>2,5 - <7)", label: "Dạ Dày (kế cái)", min: 2.5, max: 7 },
  { key: "than", group: "CHÂN (>2,5 - <7)", label: "Thận (N.giữa)", min: 2.5, max: 7 },
  { key: "mat", group: "CHÂN (>2,5 - <7)", label: "Mật (N.áp út)", min: 2.5, max: 7 },
];
