// Hằng số giới hạn và thời hạn sống (TTL) cho kho lưu tạm nguồn ca khám tối đa 72 giờ.

import {
  OCR_ALLOWED_MIME_TYPES,
  OCR_MAX_FILE_BYTES,
  OCR_MAX_FILES,
} from "../ocr/constants.js";

export const TEMP_SOURCE_TTL_HOURS = 72;
export const TEMP_SOURCE_TTL_MS = TEMP_SOURCE_TTL_HOURS * 60 * 60 * 1000;
const MAX_DEV_TTL_MINUTES = TEMP_SOURCE_TTL_HOURS * 60;
const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;

export const TEMP_SOURCE_KINDS = ["ghi_chu", "phieu_xn", "loi_thoai"];
export const TEMP_SOURCE_MAX_FILES = OCR_MAX_FILES;
export const TEMP_SOURCE_MAX_FILE_BYTES = OCR_MAX_FILE_BYTES;
export const TEMP_SOURCE_MAX_TRANSCRIPT_BYTES = 128 * 1024;
export const TEMP_SOURCE_MAX_JSON_BYTES = 260 * 1024;

// Danh sách MIME hợp lệ theo từng loại nguồn
export const TEMP_SOURCE_MIME_BY_KIND = {
  ghi_chu: OCR_ALLOWED_MIME_TYPES,
  phieu_xn: OCR_ALLOWED_MIME_TYPES,
  loi_thoai: ["text/plain"],
};

// Tính thời hạn lưu tạm (ms): production luôn cố định 72 giờ; môi trường ngoài production cho phép ghi đè 1..4320 phút
export function resolveTempSourceTtlMs(env = process.env) {
  if (env?.NODE_ENV === "production") {
    return TEMP_SOURCE_TTL_MS;
  }

  const raw =
    typeof env?.TEMP_SOURCE_TTL_MINUTES === "string"
      ? env.TEMP_SOURCE_TTL_MINUTES.trim()
      : "";
  if (!POSITIVE_INT_PATTERN.test(raw)) {
    return TEMP_SOURCE_TTL_MS;
  }

  const minutes = Number(raw);
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > MAX_DEV_TTL_MINUTES) {
    return TEMP_SOURCE_TTL_MS;
  }

  return minutes * 60 * 1000;
}
