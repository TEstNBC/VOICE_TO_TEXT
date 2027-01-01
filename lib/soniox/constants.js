// Hằng số cấu hình và hàm tạo gói khởi động cho nhận dạng giọng nói Soniox stt-rt-v6.
// Dùng chung cho server (xin khóa tạm) và client (mở WebSocket nhận dạng thời gian thực).

import { MEDICAL_TERMS } from "./medical-terms.js";

export const SONIOX_TEMP_KEY_URL =
  "https://api.soniox.com/v1/auth/temporary-api-key";
export const SONIOX_WS_URL = "wss://stt-rt.soniox.com/transcribe-websocket";
export const SONIOX_WS_SUBPROTOCOL = "soniox-api-key";
export const SONIOX_TEMP_KEY_TTL_SECONDS = 60;
export const SONIOX_RECORDER_TIMESLICE_MS = 250;
export const SONIOX_FINISH_TIMEOUT_MS = 2000;
// Hạn tối đa chờ bác sĩ cấp quyền micro và chờ WebSocket mở (CONNECTING), tránh treo "Đang kết nối..."
export const SONIOX_CONNECT_TIMEOUT_MS = 15000;

// Tạo cấu hình khởi tạo phiên nhận dạng giọng nói Soniox hỗ trợ tiếng Việt/Anh và tách người nói
export function buildSonioxStartConfig() {
  return {
    model: "stt-rt-v6",
    audio_format: "auto",
    language_hints: ["vi", "en"],
    enable_speaker_diarization: true,
    // Gợi ý ngữ cảnh cho từng phiên (không phải huấn luyện model): https://soniox.com/docs/stt/concepts/context
    context: {
      general: [
        { key: "domain", value: "Khám bệnh" },
        { key: "topic", value: "Bác sĩ hỏi bệnh nhân tại phòng khám y học cổ truyền" },
      ],
      terms: MEDICAL_TERMS,
    },
  };
}
