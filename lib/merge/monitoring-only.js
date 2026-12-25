// Ngoại lệ hẹp của bộ lọc: CẢ câu chỉ gồm "theo dõi / kiểm tra / đo lại" + tên chỉ số + từ nối.
// Có thêm bất kỳ chữ nào (tên bệnh, thuốc, liều, "tăng huyết áp", "uống", "dùng"...) thì không được miễn.

const VERB = "(?:theo dõi|kiểm tra|đo lại)";
const METRIC = "(?:huyết áp|đường huyết|nhịp tim|nhịp mạch|nhịp thở|mạch|spo2|cân nặng|nhiệt độ|bmi)";
const JOIN = "(?: ?, ?và | ?, ?| và )";
// Mỗi vòng lặp bắt buộc bắt đầu bằng từ nối nên không backtracking cấp số nhân
const ONLY_RE = new RegExp(`^(?:[-*•] ?)?${VERB} ${METRIC}(?:${JOIN}(?:${VERB} )?${METRIC})* ?[.;]?$`, "u");

export function isMonitoringOnly(text) {
  return ONLY_RE.test(String(text ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim());
}
