// Kiểm tra chữ triệu chứng AI viết có bám sát lời kể tới mức được đánh dấu "chắc" (tích sẵn) hay không.
// Thà báo "chưa rõ" để bác sĩ tự tích, còn hơn để "đau chân trái" thành "đau chân phải" hay lật ngược câu phủ định.

export const NEGATION_WORDS = new Set(["không", "chưa", "chẳng", "chả", "hết", "khỏi", "đỡ"]);

// Từ đệm được phép bỏ qua khi so; từ chỉ mức độ (hơi, rất, nhiều) KHÔNG nằm ở đây vì bỏ đi là đổi nghĩa
const FILLER_WORDS = new Set([
  "bị", "đã", "được", "khoảng", "tầm", "là", "thì", "có", "tôi", "em", "cháu", "con", "mình", "cũng", "lại", "này", "nay", "rồi", "cái", "nó", "đang", "thấy",
]);
// Câu trả lời ngắn: ý nằm ở câu hỏi ngay trước nên phải lấy chữ từ câu hỏi
const SHORT_ANSWER_RE = /^(?:(?:dạ|thưa|vâng|ừ|ừm|bác sĩ|bác|anh|chị|cô|chú)\s+)*(?:có|không|chưa|rồi|đúng|vâng|dạ)(?:\s+(?:ạ|bác sĩ|bác|anh|chị|cô|chú|có|không|rồi))*$/u;
// Lời kể về người khác trong nhà: bác sĩ phải tự xem, không tích sẵn
const OTHER_PERSON_RE = /(?:^|\s)(?:mẹ|má|bố|ba|cha|vợ|chồng|con|cháu|anh|chị|em|ông|bà|cô|chú|bác)\s+(?:trai\s+|gái\s+|ruột\s+)?(?:tôi|em|cháu|mình|nhà)(?:\s|$)/u;

const toWords = (text) => text.split(" ").filter(Boolean);
const countNegations = (words) => words.filter((word) => NEGATION_WORDS.has(word)).length;

// Tìm các từ của một vế theo đúng thứ tự trong lời kể, giữa hai từ chỉ được có từ đệm
function hasPhrase(phraseWords, sourceWords) {
  for (let start = 0; start < sourceWords.length; start += 1) {
    let at = start;
    let matched = 0;
    while (at < sourceWords.length && matched < phraseWords.length) {
      if (sourceWords[at] === phraseWords[matched]) matched += 1;
      else if (matched === 0 || !FILLER_WORDS.has(sourceWords[at])) break;
      at += 1;
    }
    if (matched === phraseWords.length) return true;
  }
  return false;
}

// textParts: các vế của chữ AI viết (tách theo dấu phẩy); questions/answers: câu hỏi và câu trả lời trong câu gốc.
// Mọi chuỗi đã chuẩn hóa và đã đổi số viết bằng chữ thành chữ số.
export function isTextFaithful({ textParts, questions, answers }) {
  const parts = textParts.map(toWords).filter((words) => words.length > 0);
  if (parts.length === 0) return false;
  const answerText = answers.join(" ");
  if (OTHER_PERSON_RE.test(answerText)) return false;

  if (SHORT_ANSWER_RE.test(answerText)) {
    // Nhiều câu hỏi hoặc câu hỏi gộp "đau ngực hay khó thở": không biết câu trả lời dành cho ý nào
    if (questions.length !== 1 || parts.length !== 1 || /(?:^|\s)(?:hay|hoặc|và)(?:\s|$)/u.test(questions[0])) return false;
    const isNegativeAnswer = /(?:^|\s)(?:không|chưa)(?:\s|$)/u.test(answerText);
    const [words] = parts;
    const isNegativeText = words[0] === "không" || words[0] === "chưa";
    const symptomWords = isNegativeText ? words.slice(1) : words;
    if (symptomWords.length === 0 || isNegativeAnswer !== isNegativeText || countNegations(symptomWords) > 0) return false;
    return hasPhrase(symptomWords, toWords(questions[0]));
  }

  const sourceWords = toWords(answerText);
  if (countNegations(parts.flat()) !== countNegations(sourceWords)) return false;
  return parts.every((words) => hasPhrase(words, sourceWords));
}
