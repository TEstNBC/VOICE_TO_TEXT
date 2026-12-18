// Bộ kiểm tra tệp phiếu xét nghiệm (JPG, PNG, WebP, PDF; dung lượng tối đa 5MB và khớp magic bytes thật).
// Xuất detectPdfFromMagicBytes, validateLabFileMeta và validateLabFile; tái sử dụng kiểm tra ảnh từ lib/ocr/file-validator.js.

import { OCR_MAX_FILE_BYTES } from "../ocr/constants.js";
import {
  detectImageMimeFromMagicBytes,
  detectPdfFromMagicBytes,
  toUint8Array,
} from "../ocr/file-validator.js";
import { LAB_ALLOWED_MIME_TYPES } from "./constants.js";

// Giữ export cũ: hàm nhận diện PDF dùng chung nằm ở lib/ocr/file-validator.js
export { detectPdfFromMagicBytes };

// Kiểm tra nhanh siêu dữ liệu (kích thước và MIME) của tệp phiếu xét nghiệm trước khi đọc nhị phân
export function validateLabFileMeta({ size, type } = {}) {
  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) {
    return {
      ok: false,
      status: 400,
      error: "Tệp phiếu xét nghiệm đang rỗng.",
    };
  }

  if (size > OCR_MAX_FILE_BYTES) {
    return {
      ok: false,
      status: 400,
      error: "Dung lượng tệp vượt quá giới hạn 5MB.",
    };
  }

  const mime = String(type ?? "")
    .toLowerCase()
    .trim();

  if (!LAB_ALLOWED_MIME_TYPES.includes(mime)) {
    return {
      ok: false,
      status: 400,
      error:
        "Định dạng tệp không được hỗ trợ. Chỉ chấp nhận JPG, PNG, WebP hoặc PDF.",
    };
  }

  return { ok: true, mime };
}

// Kiểm tra toàn diện tệp phiếu xét nghiệm: dung lượng, MIME khai báo và đối chiếu magic bytes thật
export function validateLabFile({ bytes, declaredMime } = {}) {
  const u8 = toUint8Array(bytes) ?? new Uint8Array(0);
  const meta = validateLabFileMeta({
    size: u8.byteLength,
    type: declaredMime,
  });

  if (!meta.ok) {
    return meta;
  }

  const actualMime =
    detectImageMimeFromMagicBytes(u8) || detectPdfFromMagicBytes(u8);
  if (!actualMime || actualMime !== meta.mime) {
    return {
      ok: false,
      status: 400,
      error:
        "Nội dung nhị phân của tệp không hợp lệ hoặc không khớp định dạng khai báo.",
    };
  }

  return { ok: true, mime: actualMime, size: u8.byteLength };
}
