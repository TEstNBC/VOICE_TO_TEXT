// T140: chọn dòng lời bệnh nhân làm A.I "Lý do vào viện" từ Mục 2a; không mất chữ, không đoán vai theo số.

const MAX_LABEL_LEN = 80;
const MAX_CORE_WORDS = 10;
const MAX_CORE_LEN = 80;

// Nhãn nhân viên y tế (có thể kèm tối đa 4 từ tên viết hoa trước dấu hai chấm; không nhận câu kể chữ thường)
const STAFF_TITLE_RE = /^(?:bác\s+s[ĩỹ]|bs\.?|điều\s+dưỡng|y\s+s[ĩỹ]|y\s+tá)/iu;
const STAFF_NAME_RE = /^(?:\s+(?:\p{Lu}[\p{L}.]*|\d+)){1,4}$/u;
const STAFF_NAME_NO_SPACE_RE = /^(?:\p{Lu}[\p{L}.]*)(?:\s+(?:\p{Lu}[\p{L}.]*|\d+)){0,3}$/u;

// Nhãn chính bệnh nhân hoặc nhãn đánh số tự động (bỏ nhãn khi in vào A.I)
const PATIENT_LABEL_RE = /^(?:bệnh\s+nhân(?:\s+(?:nam|nữ))?|người\s+bệnh(?:\s+(?:nam|nữ))?|bn|nb|\[\s*người\s+nói\s+\d+\s*\])$/i;

// Nhãn người nhà / thân nhân (kết thúc lượt bác sĩ nhưng giữ nhãn khi in vào A.I để biết ai kể)
const FAMILY_LABEL_RE = /^(?:(?:người\s+nhà|thân\s+nhân|mẹ|bố|ba|má|cha|vợ|chồng|con(?:\s+(?:trai|gái|dâu|rể))?)(?:\s+(?:bệnh\s+nhân|người\s+bệnh|bn|nb))?(?:\s*\([^):]{1,30}\))?)$/i;

// Tập từ đệm và từ dẫn/đuôi xử lý tuyến tính theo từ để tránh backtracking trên dòng rất dài
const FILLER_WORDS = new Set(["dạ", "vâng", "ạ", "ừ", "ừm", "ờ", "à", "rồi", "alo", "ồ"]);
const LEAD_WORDS = new Set(["dạ", "vâng", "à", "ạ", "ừ", "ừm", "ờ", "rồi", "ồ"]);
const TAIL_WORDS = new Set(["ạ", "nhé", "nha", "nhá", "ơi", "nhỉ", "nhở", "đi"]);

const ADDR = "(?:bác\\s+s[ĩỹ]|bs|thầy|cô\\s+chú|anh\\s+chị|ông\\s+bà|quý\\s+bệnh\\s+nhân|bệnh\\s+nhân|bn|mọi\\s+người|cả\\s+nhà|anh|chị|em|bác|cô|chú|ông|bà|cháu|con|bạn)";
const SELF = "(?:em|tôi|cháu|con|mình|bác\\s+s[ĩỹ]|bs|anh|chị|cô|chú|bác|ông|bà)";
const COUNT = "(?:hai|ba|mấy|các|cả\\s+hai|2|3)";
const GREET_WORD = "(?:chào|hello|hi|hê\\s*lô)";
const SIT_COMP = "(?:\\s+(?:xuống(?:\\s+(?:đây|ghế(?:\\s+này)?))?|đây|ở\\s+đây|ghế(?:\\s+này)?|bên\\s+này|vào\\s+đây|chơi|nghỉ(?:\\s+một\\s+chút)?))?";
const LIE_COMP = "(?:\\s+(?:xuống(?:\\s+(?:đây|giường))?|lên\\s+giường|đây|ngửa|nghiêng))?";
const ENTER_COMP = "(?:\\s+(?:đây|ngồi|phòng|khám|trong))?";

const GREETING_CORE_RE = new RegExp(
  `^(?:${SELF}\\s+)?(?:xin\\s+)?${GREET_WORD}(?:\\s+buổi\\s+(?:sáng|trưa|chiều|tối))?(?:\\s+(?:${COUNT}\\s+)?${ADDR})?$`,
  "i"
);
const GREETING_PREFIX_RE = new RegExp(`^(?:${SELF}\\s+)?(?:xin\\s+)?${GREET_WORD}\\s+${ADDR}\\s+`, "i");
const PROPER_NAME_RE = /^\p{Lu}\p{L}*(?:\s+\p{Lu}\p{L}*)?$/u;
const INVITE_CORE_RE = new RegExp(
  `^(?:(?:xin\\s+)?mời(?:\\s+(?:${COUNT}\\s+)?${ADDR})?(?:(?:\\s+cứ)?\\s+(?:ngồi${SIT_COMP}|vào${ENTER_COMP}|lên\\s+giường|nằm${LIE_COMP}|nghỉ(?:\\s+một\\s+chút)?|uống\\s+nước))?|(?:${COUNT}\\s+)?${ADDR}\\s+(?:cứ\\s+)?(?:ngồi${SIT_COMP}|vào${ENTER_COMP}))$`,
  "i"
);

function isStaffLabel(label) {
  const m = label.match(STAFF_TITLE_RE);
  if (!m) return false;
  const rest = label.slice(m[0].length);
  if (!rest) return true;
  if (STAFF_NAME_RE.test(rest)) return true;
  return m[0].endsWith(".") && STAFF_NAME_NO_SPACE_RE.test(rest);
}

// Phân loại nhãn đầu dòng: staff (bác sĩ/NVYT), patient (chính BN/[Người nói N]), family (người nhà), hoặc none
function classifySpeaker(trimmed) {
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx <= 0 || colonIdx > MAX_LABEL_LEN) {
    return { role: "none", content: trimmed };
  }
  const label = trimmed.slice(0, colonIdx).trim();
  const content = trimmed.slice(colonIdx + 1).trim();
  if (isStaffLabel(label)) return { role: "staff", content };
  if (PATIENT_LABEL_RE.test(label)) return { role: "patient", content };
  if (FAMILY_LABEL_RE.test(label)) return { role: "family", content };
  return { role: "none", content: trimmed };
}

function isFillerWords(words) {
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i].toLowerCase();
    if (FILLER_WORDS.has(w)) continue;
    if (w === "a" && i + 1 < words.length && words[i + 1].toLowerCase() === "lô") {
      i += 1;
      continue;
    }
    return false;
  }
  return words.length > 0;
}

function isGreetingCore(core) {
  if (GREETING_CORE_RE.test(core)) return true;
  const m = core.match(GREETING_PREFIX_RE);
  return Boolean(m && PROPER_NAME_RE.test(core.slice(m[0].length)));
}

// Một vế bị bỏ qua khi toàn từ đệm hoặc là lời chào / lời mời thuần túy
function isSkippableClause(clause) {
  const words = clause.split(/\s+/);
  if (isFillerWords(words)) return true;

  let start = 0;
  let end = words.length;
  while (start < end && LEAD_WORDS.has(words[start].toLowerCase())) start += 1;
  while (end > start && TAIL_WORDS.has(words[end - 1].toLowerCase())) end -= 1;
  if (start >= end || end - start > MAX_CORE_WORDS) return false;

  const core = words.slice(start, end).join(" ");
  if (core.length > MAX_CORE_LEN) return false;
  return isGreetingCore(core) || INVITE_CORE_RE.test(core);
}

// Câu chỉ gồm từ đệm, lời chào hoặc lời mời (có thể ghép nhiều vế); kèm triệu chứng thì trả false
function isSkippableUtterance(text) {
  const clauses = text
    .split(/[,;!.…]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (clauses.length === 0) return false;
  return clauses.every(isSkippableClause);
}

// Chọn dòng đầu tiên phù hợp cho A.I và trả phần còn lại đúng thứ tự, nguyên văn kể cả nhãn cho A.II
export function pickVisitReason(lines = []) {
  const list = Array.isArray(lines) ? lines : [];
  let inDoctorTurn = false;

  for (let i = 0; i < list.length; i += 1) {
    const trimmed = String(list[i] ?? "").trim();
    if (!trimmed) continue;

    const { role, content } = classifySpeaker(trimmed);
    if (role === "staff") {
      inDoctorTurn = true;
      continue;
    }
    if (inDoctorTurn) {
      if (role === "none") continue;
      inDoctorTurn = false;
    }

    if (!content) continue;
    if (/[?？]$/.test(content)) continue;
    if (isSkippableUtterance(content)) continue;

    return {
      // Chỉ bỏ nhãn của chính bệnh nhân / [Người nói N]; giữ nhãn người nhà để biết ai kể
      reason: role === "patient" ? content : trimmed,
      rest: [...list.slice(0, i), ...list.slice(i + 1)],
    };
  }

  return { reason: "", rest: [...list] };
}
