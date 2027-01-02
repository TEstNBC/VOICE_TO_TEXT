// Che tên người đứng sau từ xưng hô (M8). Chỉ áp dụng cho câu tự do như "ưu tiên", "mạch lý";
// KHÔNG gắn vào maskResidualPii để tránh che nhầm trên diện rộng.
import { MASKED_PII_TOKEN } from "./pii-and-rx-guard.js";

// Cho phép viết hoa/thường bất kỳ, mà không làm phần tên mất yêu cầu viết hoa (nên không dùng cờ i)
const anyCase = (word) =>
  [...word].map((c) => (c === " " ? "\\s+" : `[${c.toLowerCase()}${c.toUpperCase()}]`)).join("");

const HONORIFICS = ["bệnh nhân", "người bệnh", "cháu", "anh", "chị", "ông", "bà", "cô", "chú", "bác", "em", "BN"]
  .map(anyCase)
  .join("|");

const SPACE = "[ \\t\\u00a0]";
// Dấu "," và "-" chỉ ngăn tên sau danh xưng người bệnh ("BN - Lan"), tránh che nhầm "anh, Chiều..."
const PATIENT_WORDS = ["BN", "bệnh nhân", "người bệnh"].map(anyCase).join("|");
// Khoảng ngăn: ":" hoặc "(" hoặc chỉ dấu cách. Viết tách nhánh để không backtracking bậc hai
const SEPARATOR = `(?:${SPACE}*[:(]${SPACE}*|(?<=${PATIENT_WORDS})${SPACE}*[,\\-–—]${SPACE}*|${SPACE}+)`;
const LINK_WORD = `(?:${["nam", "nữ", "tên"].map(anyCase).join("|")})(?![\\p{L}\\p{M}])`;

const END = "(?![\\p{L}\\p{M}\\p{N}])";
// Tên viết tắt (Đ.V.Hùng), từ viết hoa chữ đầu (Lan), hoặc từ IN HOA từ 2 chữ cái (LAN)
const NAME_WORD =
  `(?:(?:\\p{Lu}\\.){1,3}\\p{Lu}[\\p{L}\\p{M}]*|\\p{Lu}[\\p{Ll}\\p{M}]+|\\p{Lu}(?:\\p{M}*\\p{Lu})+\\p{M}*)${END}`;
// Tên đệm nối gạch (Lan-Anh) tính là một từ
const JOINED_WORD = `${NAME_WORD}(?:-${NAME_WORD}){0,2}`;
// Tối đa 6 từ; một chữ cái đơn chỉ được đứng cuối (Nguyễn Văn A)
const FULL_NAME = `${JOINED_WORD}(?:${SPACE}+${JOINED_WORD}){0,4}(?:${SPACE}+(?:${JOINED_WORD}|\\p{Lu}${END}))?`;

const HONORIFIC_NAME_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{M}])(${HONORIFICS})(${SEPARATOR})(?:(${LINK_WORD})(${SEPARATOR}))?(${FULL_NAME})`,
  "gu",
);

// Từ đầu câu lâm sàng viết hoa, không phải tên người
const NOT_NAME_FIRST = new Set(
  (
    "đái giảm tăng huyết ăn cần nên ngủ uống theo đau sốt ho khó mệt tập hạn bỏ không có đang đã được bị " +
    "viêm suy rối thiếu mất cao thấp tiền béo nhồi loét thoái đột hen"
  ).split(" "),
);
export const MEDICAL_ABBREVIATIONS = new Set(["THA", "ĐTĐ", "HA", "COPD", "BMI", "CKD", "RLLM", "TBMMN"]);
const PATIENT_TITLE = /^(?:bn|bệnh\s+nhân|người\s+bệnh)$/;

export function maskHonorificNames(text) {
  if (typeof text !== "string" || !text) return "";
  return text.normalize("NFC").replace(HONORIFIC_NAME_PATTERN, (match, honorific, sep, link, linkSep, name) => {
    const title = honorific.toLowerCase();
    const isPatient = PATIENT_TITLE.test(title);
    let prefix = `${honorific}${sep}`;
    let target = name;
    if (link) {
      // "anh Nam Trung": "Nam" viết hoa sau anh/chị... là một phần của tên, không phải giới tính
      if (!isPatient && link !== link.toLowerCase()) target = `${link}${linkSep}${name}`;
      else prefix += `${link}${linkSep}`;
    }

    const words = target.split(/[ \t\u00a0]+/);
    // Viết tắt y khoa đứng đầu (THA, ĐTĐ...): giữ lại; chỉ che khi phía sau còn từ 2 từ trở lên
    if (MEDICAL_ABBREVIATIONS.has(words[0])) {
      if (words.length < 3) return match;
      return `${prefix}${words[0]} ${MASKED_PII_TOKEN}`;
    }
    // Chỉ loại trừ khi từ kế tiếp viết thường hoặc hết câu (khi đó tên bắt được chỉ có 1 từ);
    // "Tăng Văn Bình", "Cao Thị Hà" là họ tên nên vẫn che. "Tăng HA" là viết tắt y khoa.
    const isClinicalWord = words.length === 1 || MEDICAL_ABBREVIATIONS.has(words[1]);
    if (isClinicalWord && NOT_NAME_FIRST.has(words[0].toLowerCase())) return match;
    // "Bác Sĩ" là chức danh; "Bệnh nhân Nam/Nữ" là giới tính
    if (title === "bác" && /^s[ĩỹ]$/i.test(words[0])) return match;
    if (isPatient && words.length === 1 && /^(?:nam|nữ)$/i.test(target)) return match;
    return `${prefix}${MASKED_PII_TOKEN}`;
  });
}
