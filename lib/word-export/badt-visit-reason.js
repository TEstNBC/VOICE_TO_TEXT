// T140: chọn dòng lời bệnh nhân làm A.I "Lý do vào viện" từ Mục 2a; không mất chữ, không đoán vai theo số.

const DOCTOR_LABEL_RE = /^(?:Bác\s+sĩ|BS)\s*:/i;
const OTHER_SPEAKER_RE = /^(?:Bệnh\s+nhân|BN|Người\s+bệnh|Người\s+nhà|Thân\s+nhân|\[\s*Người\s+nói\s+\d+\s*\])\s*:/i;
// Chỉ bỏ nhãn người nói ở đầu dòng khi in vào A.I; không đụng vào "Bệnh nhân" khi là chủ ngữ trong câu
const STRIP_SPEAKER_RE = /^(?:Bệnh\s+nhân|BN|\[\s*Người\s+nói\s+\d+\s*\])\s*:\s*/i;

const ADDR = "(?:bác\\s+s[ĩỹ]|bs|thầy|cô\\s+chú|anh\\s+chị|ông\\s+bà|quý\\s+bệnh\\s+nhân|bệnh\\s+nhân|bn|mọi\\s+người|cả\\s+nhà|anh|chị|em|bác|cô|chú|ông|bà|cháu|con|bạn)";
const SELF = "(?:em|tôi|cháu|con|mình)";
const LEAD = "(?:(?:dạ|vâng|à|ạ)\\s+)*";
const TAIL = "(?:\\s+(?:ạ|nhé|nha|nhá|ơi|nhỉ|nhở|đi))*";

const FILLER_RE = /^(?:dạ|vâng|dạ\s+vâng|vâng\s+ạ|dạ\s+ạ|alo)$/i;
const GREETING_RE = new RegExp(
  `^${LEAD}(?:${SELF}\\s+)?(?:xin\\s+)?chào(?:\\s+buổi\\s+(?:sáng|trưa|chiều|tối))?(?:\\s+${ADDR})?${TAIL}$`,
  "i"
);
const INVITE_RE = new RegExp(
  `^${LEAD}(?:(?:xin\\s+)?mời(?:\\s+${ADDR})?(?:(?:\\s+cứ)?\\s+(?:ngồi(?:\\s+xuống|\\s+chơi)?|vào(?:\\s+ngồi|\\s+phòng|\\s+khám)?|lên\\s+giường|nằm(?:\\s+xuống)?|nghỉ(?:\\s+một\\s+chút)?|uống\\s+nước))?|${ADDR}\\s+(?:cứ\\s+)?(?:ngồi(?:\\s+xuống|\\s+chơi)?|vào(?:\\s+ngồi|\\s+phòng|\\s+khám)?))${TAIL}$`,
  "i"
);

// Câu chỉ gồm lời chào hoặc lời mời (có thể ghép nhiều vế cách nhau bằng dấu phẩy/chấm); kèm triệu chứng thì trả false
function isGreetingOrInvite(text) {
  const clauses = text
    .split(/[,;!.…]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (clauses.length === 0) return false;
  let hasGreetingOrInvite = false;
  for (const clause of clauses) {
    if (GREETING_RE.test(clause) || INVITE_RE.test(clause)) {
      hasGreetingOrInvite = true;
    } else if (!FILLER_RE.test(clause)) {
      return false;
    }
  }
  return hasGreetingOrInvite;
}

// Chọn dòng đầu tiên phù hợp cho A.I và trả phần còn lại đúng thứ tự, nguyên văn kể cả nhãn cho A.II
export function pickVisitReason(lines = []) {
  const list = Array.isArray(lines) ? lines : [];
  let inDoctorTurn = false;

  for (let i = 0; i < list.length; i += 1) {
    const trimmed = String(list[i] ?? "").trim();
    if (!trimmed) continue;

    if (DOCTOR_LABEL_RE.test(trimmed)) {
      inDoctorTurn = true;
      continue;
    }
    if (inDoctorTurn) {
      if (!OTHER_SPEAKER_RE.test(trimmed)) continue;
      inDoctorTurn = false;
    }

    const candidate = trimmed.replace(STRIP_SPEAKER_RE, "").trim();
    if (!candidate) continue;
    if (/[?？]$/.test(candidate)) continue;
    if (isGreetingOrInvite(candidate)) continue;

    return {
      reason: candidate,
      rest: [...list.slice(0, i), ...list.slice(i + 1)],
    };
  }

  return { reason: "", rest: [...list] };
}
