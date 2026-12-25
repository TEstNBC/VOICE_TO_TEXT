// Bộ lọc khoảng chen sau số cũ và chất xét nghiệm khác cho bộ đọc Đường huyết.

// Mỗi khoảng trắng chỉ đi kèm một thành phần phía sau, tránh backtracking chậm
export const KEYWORD = "(?:Glucose(?:\\s*(?:huyết|máu))?|Đường\\s*huyết)";
export const UNIT = "(?:mmol\\/l|mg\\/dl)";

// Danh sách chất xét nghiệm khác ngoài đường huyết (có thể đứng trước hoặc ngay sau số)
const ANALYTE_NAMES = [
  "Cholesterol", "Triglycerid(?:es?)?", "TG", "mỡ\\s*máu", "HbA1c", "LDL", "HDL",
  "Urea", "Ur[eê]", "Creatinine?", "Acid\\s*uric",
  "kali", "natri", "clo(?:rua)?", "canxi", "magie", "phosphat",
  "ceton", "keton", "lactat", "bilirubin", "albumin", "bicarbonat", "HCO3",
  "K\\+", "Na\\+", "Cl-", "Ca2?\\+", "Mg2?\\+",
].join("|");
export const OTHER_ANALYTE_RE = new RegExp(`(?<![\\p{L}])(?:${ANALYTE_NAMES})(?![\\p{L}\\d])`, "iu");

// Kiểm tra ngay sau số có tên chất khác (có hoặc không có ngoặc), không qua dấu ngăn cách và không mang số riêng của chất đó
const TRAILING_SKIP_RE = /^(?:\s*\((?:viết\s*tay|cao|thấp|tăng|giảm|bất\s*thường)\))*\s*/iu;
const TRAILING_PAREN_ANALYTE_RE = new RegExp(`^\\(\\s*(?:(?:đo|của|xét\\s*nghiệm)\\s+)?(?:${ANALYTE_NAMES})(?:\\s+(?:máu|huyết(?:\\s*thanh)?|nước\\s*tiểu))?\\s*\\)`, "iu");
const TRAILING_BARE_ANALYTE_RE = new RegExp(`^(?:(?:đo|của)\\s+)?(?:${ANALYTE_NAMES})(?![\\p{L}\\d])(?:\\s+(?:máu|huyết(?:\\s*thanh)?|nước\\s*tiểu))?(?!\\s*(?:[:=]\\s*)?\\d)`, "iu");

export function hasTrailingAnalyte(after) {
  const rest = String(after ?? "").replace(TRAILING_SKIP_RE, "");
  return TRAILING_PAREN_ANALYTE_RE.test(rest) || TRAILING_BARE_ANALYTE_RE.test(rest);
}

// Sau một số đã che, chỉ nhận số tiếp theo khi phần chen giữa toàn từ đã biết; gặp chữ lạ (chất khác) thì để trống
// Mỗi cụm chỉ khớp theo một cách để regex không chậm; "tăng/giảm" phải kèm còn/xuống/lên, vì "giảm 1,2" là mức chênh
const DAY_PART = "(?:sáng|trưa|chiều|tối)";
const GAP_LABEL = `(?:(?:(?:khi|lúc)\\s*)?đói|(?:trước|sau)\\s*ăn(?:\\s*${DAY_PART}(?![\\p{L}])(?!\\s*nay))?)`;
const GAP_WORD = [
  KEYWORD, GAP_LABEL, UNIT, `(?:hôm|${DAY_PART})\\s*nay`, "nay", "(?:(?:lần|đợt)(?:\\s*(?:tái\\s*)?khám)?|tuần|tháng)\\s*này", "bây\\s*giờ", "mới", "hiện(?:\\s*tại)?", "(?:lúc|khi)\\s*khám", "(?:(?:lúc|khi)\\s*)?tái\\s*khám", "ngày\\s*hôm\\s*nay", `buổi\\s*${DAY_PART}`, "nhịn\\s*(?:đói|ăn)", "chỉ\\s*còn", "đã(?=\\s*(?:tăng|giảm)\\s*(?:còn|xuống|lên))", "(?:tại|ở)\\s*phòng\\s*khám",
  "lúc\\s*(?=\\d)", `\\d{1,2}\\s*(?:h|giờ|tiếng)(?:\\s*\\d{2}(?![\\d.,]))?(?:\\s*${DAY_PART}(?![\\p{L}])(?!\\s*nay))?`, "xét\\s*nghiệm", "test\\s*nhanh",
  "(?:tăng|giảm)\\s*(?:còn|xuống|lên)", "kiểm\\s*tra", "kết\\s*quả", "mao\\s*mạch", "đo", "thử", "lại", "được", "là", "còn", "và", "viết\\s*tay",
].join("|");
const KNOWN_GAP_RE = new RegExp(`^(?:[\\s:=,;.()\\-–]|(?:${GAP_WORD})(?![\\p{L}]))*$`, "iu");

// Trước số cũ có ngày trước ("hôm qua", "sáng qua") hoặc "lần trước buổi sáng/..." thì buổi/giờ trần không kèm "nay" là mơ hồ
const PAST_DAY_RE = new RegExp(
  `(?<![\\p{L}])(?:(?:hôm|ngày|${DAY_PART}|đêm)\\s*(?:qua|trước|kia)|lần\\s*(?:(?:tái\\s*)?khám\\s*)?trước[^,;|]{0,40}(?:buổi\\s*)?${DAY_PART})(?![\\p{L}])`,
  "iu",
);
const TODAY_IN_GAP_RE = new RegExp(`(?<![\\p{L}])(?:(?:hôm|${DAY_PART})\\s*nay|nay|(?:lần|đợt)(?:\\s*(?:tái\\s*)?khám)?\\s*này)(?![\\p{L}])`, "iu");
const BARE_PART_RE = new RegExp(`(?:buổi|trước\\s*ăn|\\d{1,2}\\s*(?:h|giờ)(?:\\s*\\d{2})?)\\s*${DAY_PART}(?![\\p{L}])`, "iu");

// Kiểm tra đoạn chen giữa số cũ và số ứng viên có hợp lệ và không mơ hồ thời điểm
export function isValidGlucoseGap(head, before, mark) {
  const gap = mark === -1 ? "" : before.slice(mark + 3);
  if (!KNOWN_GAP_RE.test(gap)) return false;
  const oldContext = head + (mark === -1 ? before : before.slice(0, mark));
  // Khi tầng che không che số cũ (mark === -1), xét luật mơ hồ trên chính phần chữ đứng trước số
  const scope = mark === -1 ? before : gap;
  if (PAST_DAY_RE.test(oldContext) && !TODAY_IN_GAP_RE.test(scope) && BARE_PART_RE.test(scope)) return false;
  // Số cũ đo sau ăn mà số mới ghi "trước ăn": hai nhãn trái nhau, để trống
  if (/trước\s*ăn/i.test(gap) && /sau\s*ăn/i.test(before.slice(0, mark))) return false;
  return true;
}
