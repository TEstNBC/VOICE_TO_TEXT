// Hằng số cấu hình, giới hạn tệp ảnh và prompt chuẩn cho chức năng đọc chữ viết tay.
// Dùng chung ở cả client (kiểm tra nhanh trước khi gửi) và server (kiểm tra chặt và gọi nhà cung cấp OCR).

export const OCR_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const OCR_MAX_CONTENT_LENGTH_BYTES = 6 * 1024 * 1024;
// Phiếu viết tay dày đặc (bảng, ghi chú đỏ/xanh) đo thực tế mất khoảng 18-25 giây với Claude Sonnet 5.5
export const OCR_TIMEOUT_MS = 60000;
// Giới hạn token đầu ra: 1024 cũ làm văn bản bị cắt cụt mà không có cảnh báo
export const OCR_MAX_TOKENS = 8192;
// Gemini 3.8 Flash mặc định bật suy nghĩ và tính chung vào maxOutputTokens nên cộng thêm phần đệm
export const GEMINI_THINKING_HEADROOM = 8192;

export const OCR_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];
// Số tệp tối đa đọc cùng lúc cho một ca (mỗi tệp là một yêu cầu riêng, đọc song song tối đa 2)
export const OCR_MAX_FILES = 5;
export const OCR_CLIENT_CONCURRENCY = 2;

export const OCR_PROVIDERS = ["claude", "gemini", "fpt", "fpt-llm", "openai-compatible"];

// claude-sonnet-4-20250514 đã bị Anthropic ngừng từ 15/06/2026 (API trả 404)
export const DEFAULT_ANTHROPIC_OCR_MODEL = "claude-sonnet-5-5";
export const DEFAULT_GEMINI_OCR_MODEL = "gemini-3.8-flash";
export const DEFAULT_FPT_OCR_URL = "https://api.fpt.ai/vision/idr/vnm/";
// FPT AI (token-api, chuẩn OpenAI) dùng cho nhà cung cấp "fpt-llm"
export const DEFAULT_FPT_LLM_MODEL = "Qwen4-35B-A3B";
export const DEFAULT_FPT_LLM_URL = "https://token-api.fpt.ai/v1";
// Model này có lúc "suy nghĩ" trước khi trả lời và tính chung vào max_tokens, thiếu chỗ thì content về rỗng
export const FPT_LLM_THINKING_HEADROOM = 4096;

export { HANDWRITING_OCR_PROMPT } from "./ocr-prompt.js";
