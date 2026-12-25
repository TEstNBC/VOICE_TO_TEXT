// Ngoại lệ hẹp của bộ lọc: CẢ câu chỉ gồm "theo dõi / kiểm tra / đo lại" + tên chỉ số (+ tối đa 1 cụm tần suất cố định ở cuối).
// Có thêm bất kỳ chữ nào (tên bệnh, thuốc, liều, "tăng huyết áp", "uống", "dùng"...) thì không được miễn.

const VERB = "(?:theo dõi|kiểm tra|đo lại)";
const METRIC = "(?:huyết áp|đường huyết|nhịp tim|nhịp mạch|nhịp thở|mạch|spo2|cân nặng|nhiệt độ|bmi)";
const JOIN = "(?: ?, ?và | ?, ?| và )";
// Chỉ cho phép số tối đa 2 chữ số đi kèm đơn vị thời gian cố định, tránh lọt liều thuốc hoặc chuỗi dài
const NUM = "\\d{1,2}";
const UNIT = "(?:ngày|tuần|tháng|giờ)";
const FREQ = `(?:(?:hàng|hằng|mỗi) (?:ngày|tuần|tháng|giờ)|mỗi (?:sáng|trưa|chiều|tối)|(?:tại|ở) nhà|(?:trước|sau) ăn|${NUM} lần(?: ?\\/ ?| mỗi )${UNIT}|(?:sau|mỗi) ${NUM} ${UNIT})`;

// Mỗi vòng lặp bắt buộc bắt đầu bằng từ nối nên không backtracking cấp số nhân
const ONLY_RE = new RegExp(
  `^(?:[-*•] ?)?${VERB} ${METRIC}(?:${JOIN}(?:${VERB} )?${METRIC})*(?:(?: ?,)? ${FREQ})? ?[.;]?$`,
  "u",
);

export function isMonitoringOnly(text) {
  return ONLY_RE.test(String(text ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim());
}
