// Hàm thuần hậu kiểm danh sách triệu chứng AI trả về đối chiếu trực tiếp với lời ghi âm gốc.
// Chống bịa câu gốc, lật ngược phủ định, sai lệch con số (0..99 dạng số/chữ), bịa chẩn đoán/thuốc và rò rỉ PII.

import { containsUnauthorisedDiagnosisOrRx, maskResidualPii } from "../merge/pii-and-rx-guard.js";
import { isTextFaithful } from "./symptom-phrase.js";
import { SYMPTOM_MAX_ITEMS, SYMPTOM_MAX_QUOTE_LEN, SYMPTOM_MAX_TEXT_LEN } from "./constants.js";

const SPEAKER_TAG_RE = /\[\s*người nói\s+[^\]]*\]\s*:?/giu;
const INLINE_SOURCE_TAG_RE = /\[Nguồn:[^\]]*\]/gi;
const FENCED_JSON_RE = /^\s*```(?:json)?\s*([\s\S]*?)```\s*$/i;
const HAS_NEGATION_RE = /(?:^|\s)(?:không|chưa|chẳng|chả)(?:\s|$)/iu;
// "Không, tôi không sốt": chữ "không" đầu câu chỉ là lời đáp, không tính là phủ định thứ hai
const LEADING_REPLY_RE = /^(?:dạ\s*,?\s*)?(?:không|chưa)(?:\s+ạ)?$/iu;
const TRAILING_PARTICLES = "(?:\\s+(?:ạ|hả|à|nhỉ|thế|vậy|bác|anh|chị|em|ông|bà|cô|chú))?";
const YES_NO_QUESTION_RE = new RegExp(`(?:^|\\s)có\\s+.+?\\s+(?:không|chưa)${TRAILING_PARTICLES}$`, "iu");
const WH_QUESTION_RE = new RegExp(`\\b(?:gì không|phải không|đúng không|bao lâu(?: rồi)?|mấy ngày(?: rồi)?|thế nào|ở đâu|khi nào)${TRAILING_PARTICLES}$`, "iu");

// Dựng bảng ánh xạ cụm chữ số tiếng Việt (0..99) sang giá trị số nguyên để đối chiếu hai chiều chữ <-> số
function buildVietnameseNumberMap() {
  const map = new Map();
  const add = (phrases, num) => { for (const p of phrases) map.set(p, num); };
  const base = [["không"], ["một"], ["hai"], ["ba"], ["bốn", "tư"], ["năm"], ["sáu"], ["bảy", "bẩy"], ["tám"], ["chín"]];
  base.forEach((words, idx) => add(words, idx));
  add(["mười", "một chục"], 10);
  for (let u = 1; u <= 9; u += 1) {
    add((u === 5 ? ["lăm", "năm"] : u === 1 ? ["một"] : base[u]).map((w) => `mười ${w}`), 10 + u);
  }
  for (let t = 2; t <= 9; t += 1) {
    for (const tw of base[t]) {
      add([`${tw} mươi`, `${tw} chục`], t * 10);
      add([`${tw} mươi mốt`, `${tw} mươi một`, `${tw} mốt`], t * 10 + 1);
      add([`${tw} mươi bốn`, `${tw} mươi tư`, `${tw} tư`], t * 10 + 4);
      add([`${tw} mươi lăm`, `${tw} mươi nhăm`, `${tw} mươi năm`, `${tw} lăm`, `${tw} nhăm`], t * 10 + 5);
      for (const u of [2, 3, 6, 7, 8, 9]) {
        for (const uw of base[u]) add([`${tw} mươi ${uw}`], t * 10 + u);
      }
    }
  }
  return map;
}

const VN_NUMBER_MAP = buildVietnameseNumberMap();

// Chuẩn hóa chuỗi để so khớp từ: NFC, chữ thường, bỏ nhãn [Người nói N]:, bỏ dấu câu và gom khoảng trắng
export function normalizeSymptomMatchText(value) {
  return String(value ?? "").normalize("NFC").toLowerCase()
    .replace(SPEAKER_TAG_RE, " ").replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();
}

// Kiểm tra một câu/vế đơn có phải câu hỏi (kết thúc bằng '?' hoặc cấu trúc nghi vấn có...không/chưa)
export function isQuestionClause(rawSegment) {
  const trimmed = String(rawSegment ?? "").trim();
  if (!trimmed) return false;
  if (/\?\s*["'”’)]*\s*$/.test(trimmed)) return true;
  const norm = normalizeSymptomMatchText(trimmed);
  return Boolean(norm) && (YES_NO_QUESTION_RE.test(norm) || WH_QUESTION_RE.test(norm));
}

// Tách văn bản thành các câu đơn (coi nhãn [Người nói N]: và xuống dòng là ranh giới lượt nói)
function splitIntoClauses(rawText) {
  const withTurns = String(rawText ?? "").replace(SPEAKER_TAG_RE, "\n");
  return (withTurns.match(/[^.!?;?\n]+[.!?;]?/g) ?? []).map((s) => s.trim()).filter(Boolean);
}

// Tách câu gốc thành câu hỏi và phần trả lời (kể cả vế hỏi "có ... không," đứng đầu câu)
function splitQuestionsAndAnswers(rawQuote) {
  const questions = [];
  const answers = [];
  for (const clause of splitIntoClauses(rawQuote)) {
    if (isQuestionClause(clause)) { questions.push(clause); continue; }
    let parts = clause.split(",").map((part) => part.trim()).filter(Boolean);
    if (parts.length > 1 && isQuestionClause(parts[0])) questions.push(parts.shift());
    if (parts.length > 1 && LEADING_REPLY_RE.test(parts[0]) && HAS_NEGATION_RE.test(parts.slice(1).join(" "))) parts = parts.slice(1);
    if (parts.length > 0) answers.push(parts.join(" "));
  }
  return { questions, answers };
}

// Đổi số viết bằng chữ thành chữ số để "ba ngày" khớp "3 ngày"; giữ nguyên "không" vì đó thường là phủ định
function toComparableText(value) {
  const words = normalizeSymptomMatchText(value).split(" ").filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length;) {
    let size = 3;
    while (size > 0 && !(i + size <= words.length && VN_NUMBER_MAP.has(words.slice(i, i + size).join(" ")))) size -= 1;
    if (size === 0 || words[i] === "không") { out.push(words[i]); i += 1; }
    else { out.push(String(VN_NUMBER_MAP.get(words.slice(i, i + size).join(" ")))); i += size; }
  }
  return out.join(" ");
}

// Làm sạch dòng đơn, che PII trước khi cắt giới hạn độ dài để không làm lọt PII bị cắt dở ở biên
function cleanMaskedSingleLine(value, maxLen, stripBulletAndSource = false) {
  let text = maskResidualPii(String(value ?? "").normalize("NFC")).replace(/\s+/g, " ").trim();
  if (stripBulletAndSource) {
    text = text.replace(/^[-*•]\s+/, "").replace(INLINE_SOURCE_TAG_RE, "").replace(/\s+/g, " ").trim();
  }
  return text.slice(0, maxLen).trim();
}

// Hậu kiểm mảng JSON triệu chứng AI trả về với lời ghi âm gốc theo đủ 7 chốt chặn an toàn
export function checkSymptoms({ aiText, speechText } = {}) {
  if (typeof aiText !== "string") throw new Error("Phản hồi triệu chứng không phải chuỗi JSON.");
  let parsed;
  try { parsed = JSON.parse(aiText.match(FENCED_JSON_RE)?.[1] ?? aiText); } catch { throw new Error("Phản hồi triệu chứng không phải JSON hợp lệ."); }
  if (!Array.isArray(parsed)) throw new Error("Phản hồi triệu chứng phải là mảng JSON.");

  const safeSpeech = String(speechText ?? "");
  const normSpeech = normalizeSymptomMatchText(safeSpeech);
  const paddedSpeech = ` ${normSpeech} `;
  const results = [];
  const seen = new Set();

  for (const item of parsed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    if (typeof item.text !== "string" || typeof item.quote !== "string") continue;

    const rawText = item.text.replace(/\s+/g, " ").trim();
    const rawQuote = item.quote.replace(/\s+/g, " ").trim();
    const normQuote = normalizeSymptomMatchText(rawQuote);
    if (!rawText || !normQuote || !paddedSpeech.includes(` ${normQuote} `)) continue;

    // Bước 3 đến 5: câu gốc chỉ toàn câu hỏi thì loại; chữ AI lệch phủ định, con số hay vị trí so với lời kể thì dùng câu gốc
    const { questions, answers } = splitQuestionsAndAnswers(rawQuote);
    if (answers.length === 0) continue;
    const fallbackToQuote = !isTextFaithful({
      textParts: rawText.split(/[,;](?!\d)/).map(toComparableText),
      questions: questions.map(toComparableText),
      answers: answers.map(toComparableText),
    });
    const candidateText = fallbackToQuote ? rawQuote : rawText;

    // Bước 6: chặn chẩn đoán/kê thuốc trái phép và che PII trên cả text lẫn quote
    const guardOpts = { rawCombinedInput: safeSpeech };
    if (containsUnauthorisedDiagnosisOrRx(rawText, guardOpts) || containsUnauthorisedDiagnosisOrRx(candidateText, guardOpts)) continue;

    const finalText = cleanMaskedSingleLine(candidateText, SYMPTOM_MAX_TEXT_LEN, true);
    const finalQuote = cleanMaskedSingleLine(rawQuote, SYMPTOM_MAX_QUOTE_LEN, false);
    if (!finalText || !finalQuote) continue;

    // Bước 7: khử dòng trùng và chỉ giữ certain = true khi AI trả đúng true và không rơi vào fallback
    const dedupeKey = normalizeSymptomMatchText(finalText);
    if (!dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({ text: finalText, quote: finalQuote, certain: item.certain === true && !fallbackToQuote });
    if (results.length >= SYMPTOM_MAX_ITEMS) break;
  }

  return results;
}

// Tách các câu không phải câu hỏi trong lời ghi âm cho chế độ DEMO_MODE=true (certain luôn là false)
export function buildDemoSymptomItems(speechText) {
  const clauses = splitIntoClauses(speechText)
    .map((line) => line.replace(/^[-*•](?:\s+|$)/, "").trim())
    .filter((line) => line && !isQuestionClause(line));
  const pseudoAi = JSON.stringify(clauses.map((clause) => ({ text: clause, quote: clause, certain: false })));
  return checkSymptoms({ aiText: pseudoAi, speechText });
}
