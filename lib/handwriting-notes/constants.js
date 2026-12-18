// Giới hạn cho chức năng lưu văn bản chữ viết tay của bác sĩ (bảng handwriting_note).

import { MERGE_MAX_TEXT_FIELD_LEN } from "../merge/constants.js";
import { OCR_MAX_FILES } from "../ocr/constants.js";

// Bằng giới hạn trường ghi chú viết tay khi gộp hồ sơ, để bản đã lưu luôn gộp được trọn vẹn
export const NOTE_MAX_TEXT_LENGTH = MERGE_MAX_TEXT_FIELD_LEN;
// 12000 ký tự tiếng Việt có dấu tối đa khoảng 36KB, cộng thêm phần JSON bao quanh
export const NOTE_MAX_BODY_BYTES = 64 * 1024;
export const NOTE_MAX_FILE_COUNT = OCR_MAX_FILES;
export const NOTE_PROVIDER_PATTERN = /^[a-z0-9_-]{0,20}$/;
