// Quyết định khi bệnh nhân nói xong (im lặng đủ lâu) cho trang Hỏi bệnh. Hàm thuần, không React, không log.
// Trả { actions, navigate }: actions là các action cho reducer; navigate = true nghĩa là phải sang câu kế.

import { matchSpokenOption } from "./speech-utils.js";

const NOTHING = { actions: [], navigate: false };

// Nối lời mới vào ghi chú cũ (cách nhau 1 dấu cách) để không mất chữ đã nói
function appendSpeech(currentSpeech, text) {
  const old = String(currentSpeech ?? "");
  return old ? `${old} ${text}` : text;
}

export function decideOnSilence({ question, text, currentSpeech = "" } = {}) {
  const spoken = String(text ?? "").trim();
  if (!question || !spoken) return NOTHING;

  const speech = { type: "speech", text: appendSpeech(currentSpeech, spoken) };

  if (question.kind === "chon_mot") {
    const optionId = matchSpokenOption(question, spoken);
    // Khớp đúng một đáp án: chọn và sang câu kế; không khớp: chỉ giữ làm ghi chú
    if (optionId) return { actions: [{ type: "select", optionId }], navigate: true };
    return { actions: [speech], navigate: false };
  }
  if (question.kind === "chon_nhieu") return { actions: [speech], navigate: false };
  // noi_tu_do và so: ghi lời nói rồi sang câu kế
  return { actions: [speech], navigate: true };
}
