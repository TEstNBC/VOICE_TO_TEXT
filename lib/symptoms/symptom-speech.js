// Chuẩn hóa và che thông tin định danh cá nhân (PII) trên lời trao đổi trước khi đưa cho AI hoặc đối chiếu triệu chứng.
// Dùng chung giữa dịch vụ server (lib/symptoms/symptom-service.js) và Khu vực cho Claude trên trình duyệt (lib/claude-chrome/).

import { maskResidualPii } from "../merge/pii-and-rx-guard.js";

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

// Chuẩn hóa dấu xuống dòng về \n và loại bỏ các ký tự điều khiển không in được
export function normalizeSpeechText(rawSpeech) {
  return String(rawSpeech ?? "").replace(/\r\n?/g, "\n").replace(CONTROL_CHARS_RE, "");
}

// Làm sạch lời trao đổi, che PII và xóa <, > để ngăn thoát thẻ <du_lieu>...</du_lieu>
export function prepareSpeechForAi(rawSpeech) {
  return maskResidualPii(normalizeSpeechText(rawSpeech)).replace(/[<>]/g, "");
}
