// Hàm thuần đọc và hậu kiểm kết quả do Claude in Chrome (hoặc bác sĩ dán tay) điền vào 3 ô nhận kết quả.
// Chạy hoàn toàn trên trình duyệt, không gọi mạng; dữ liệu rỗng, quá 60.000 ký tự, JSON hỏng/cắt dở đều trả lỗi rõ.

import { findMatchingBracketIndex, parseAiLabJson } from "../labs/ai-lab-parser.js";
import { attachComputedLabFlags } from "../labs/computed-flags.js";
import { LAB_MAX_ROWS } from "../labs/constants.js";
import { MERGE_MAX_TEXT_FIELD_LEN } from "../merge/constants.js";
import { checkSymptoms } from "../symptoms/symptom-check.js";
import { prepareSpeechForAi } from "../symptoms/symptom-speech.js";
import { CLAUDE_CHROME_MAX_RAW_LENGTH } from "./constants.js";

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const MULTILINE_WRAP_FENCE_RE = /^```[^\n`]*\n([\s\S]*?)\n?```$/;
const SINGLELINE_WRAP_FENCE_RE = /^```([^\n`]+?)```$/;

// Kiểm tra đầu vào thô chung cho cả 3 ô: phải là chuỗi không rỗng và không vượt quá 60.000 ký tự
function validateRawText(raw) {
  if (typeof raw !== "string") {
    return { ok: false, error: "Nội dung kết quả không hợp lệ." };
  }
  if (raw.length > CLAUDE_CHROME_MAX_RAW_LENGTH) {
    return { ok: false, error: "Nội dung kết quả vượt quá giới hạn 60.000 ký tự." };
  }
  const normalized = raw.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS_RE, "");
  if (!normalized.trim()) {
    return { ok: false, error: "Ô kết quả đang trống. Hãy dán hoặc chờ Claude điền nội dung trước." };
  }
  return { ok: true, text: normalized };
}

// Gom MỌI mảng JSON [...] trong văn bản theo thứ tự: phiếu hai trang có thể ra hai mảng, bỏ mảng sau là mất chỉ số.
// Lời dẫn hai đầu và khối mã ``` được bỏ qua; một mảng hỏng hoặc cắt dở thì cả lần dán báo lỗi.
function extractJsonArray(cleanedText) {
  if ((cleanedText.match(/```/g) ?? []).length % 2 !== 0) {
    return { ok: false, error: "Khối mã JSON bị cắt dở (thiếu dấu đóng ```)." };
  }

  // Chỉ xét "[" mở đầu mảng object hoặc mảng rỗng; "[trang 1]" trong lời dẫn bị bỏ qua, không phải quét lại nhiều lần
  const arrayStartRe = /\[\s*[{\]]/g;
  const merged = [];
  let foundArray = false;
  let match = arrayStartRe.exec(cleanedText);
  while (match) {
    const endIndex = findMatchingBracketIndex(cleanedText, match.index);
    if (endIndex === -1) return { ok: false, error: "Dữ liệu JSON bị cắt dở hoặc thiếu dấu đóng ngoặc ']'." };
    try {
      merged.push(...JSON.parse(cleanedText.slice(match.index, endIndex + 1)));
      foundArray = true;
    } catch {
      return { ok: false, error: "Dữ liệu JSON bị lỗi cú pháp, không thể đọc." };
    }
    arrayStartRe.lastIndex = endIndex + 1;
    match = arrayStartRe.exec(cleanedText);
  }

  return foundArray ? { ok: true, parsed: merged } : { ok: false, error: "Không tìm thấy mảng JSON hợp lệ trong ô kết quả." };
}

// Đọc kết quả chữ viết tay: gỡ khối mã nếu bao trọn toàn bộ nội dung; giữ nguyên con số, [113?] và xuống dòng
export function readHandwritingResult(raw) {
  const check = validateRawText(raw);
  if (!check.ok) return check;

  let text = check.text.trim();
  if (text.startsWith("```") && !text.endsWith("```")) {
    return { ok: false, error: "Khối mã chữ viết tay bị cắt dở (thiếu dấu đóng ```)." };
  }

  const multi = text.match(MULTILINE_WRAP_FENCE_RE);
  if (multi && !multi[1].includes("```")) {
    text = multi[1].trim();
  } else {
    const single = text.match(SINGLELINE_WRAP_FENCE_RE);
    if (single) text = single[1].trim();
  }

  if (!text) {
    return { ok: false, error: "Nội dung chữ viết tay đang trống." };
  }
  return { ok: true, text, isTooLong: text.length > MERGE_MAX_TEXT_FIELD_LEN };
}

// Đọc kết quả phiếu xét nghiệm: parseAiLabJson + attachComputedLabFlags, bỏ cờ của AI và đếm số dòng bị bỏ qua
export function readLabResult(raw) {
  const check = validateRawText(raw);
  if (!check.ok) return check;

  const extracted = extractJsonArray(check.text);
  if (!extracted.ok) return extracted;

  // Bộ đọc chỉ nhận tối đa LAB_MAX_ROWS dòng; vượt thì báo lỗi thay vì lặng lẽ cắt mất chỉ số
  if (extracted.parsed.length > LAB_MAX_ROWS) {
    return { ok: false, error: `Phiếu có ${extracted.parsed.length} dòng, vượt giới hạn ${LAB_MAX_ROWS} dòng. Chưa ghi gì; hãy bớt dòng không cần rồi thử lại.` };
  }

  const parsedItems = parseAiLabJson(JSON.stringify(extracted.parsed));
  if (parsedItems.length === 0) {
    return {
      ok: false,
      error: "Không trích xuất được chỉ số xét nghiệm hợp lệ (mỗi dòng cần có đủ tên chỉ số và giá trị).",
    };
  }

  const items = attachComputedLabFlags(parsedItems);
  const skipped = Math.max(0, extracted.parsed.length - items.length);
  return { ok: true, items, skipped };
}

// Đọc kết quả triệu chứng: tách mảng JSON, hậu kiểm qua checkSymptoms trên lời đã qua prepareSpeechForAi
export function readSymptomResult(raw, speechText) {
  const check = validateRawText(raw);
  if (!check.ok) return check;

  const safeSpeech = prepareSpeechForAi(speechText);
  if (!safeSpeech.trim()) {
    return { ok: false, error: "Chưa có lời trao đổi để đối chiếu triệu chứng." };
  }

  const extracted = extractJsonArray(check.text);
  if (!extracted.ok) return extracted;

  if (extracted.parsed.length === 0) {
    return { ok: true, items: [], skipped: 0, emptyMessage: "Không tìm thấy triệu chứng nào" };
  }

  let items;
  try {
    items = checkSymptoms({ aiText: JSON.stringify(extracted.parsed), speechText: safeSpeech });
  } catch {
    return { ok: false, error: "Dữ liệu JSON triệu chứng không hợp lệ." };
  }

  const skipped = Math.max(0, extracted.parsed.length - items.length);
  return {
    ok: true,
    items,
    skipped,
    emptyMessage: items.length === 0 ? "Không tìm thấy triệu chứng nào" : "",
  };
}
