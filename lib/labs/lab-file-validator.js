// Bộ kiểm tra tệp phiếu xét nghiệm (JPG, PNG, WebP, PDF; dung lượng tối đa 5MB và khớp magic bytes thật).
// Xuất detectPdfFromMagicBytes, validateLabFileMeta và validateLabFile; tái sử dụng kiểm tra ảnh từ lib/ocr/file-validator.js.

import { OCR_MAX_FILE_BYTES } from "../ocr/constants.js";
import {
  detectImageMimeFromMagicBytes,
  toUint8Array,
} from "../ocr/file-validator.js";
import { LAB_ALLOWED_MIME_TYPES } from "./constants.js";

const PDF_HEADER_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const PDF_EOF_BYTES = [0x25, 0x25, 0x45, 0x4f, 0x46]; // "%%EOF"
const PDF_EOF_TAIL_WINDOW = 1024;

// Kiểm tra một chuỗi byte con có xuất hiện trong mảng Uint8Array hay không
function containsByteSequence(haystack, needle) {
  const limit = haystack.byteLength - needle.length;
  for (let i = 0; i <= limit; i += 1) {
    let matched = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return true;
    }
  }
  return false;
}

// Nhận diện tệp PDF hợp lệ: 5 byte đầu là "%PDF-" và có "%%EOF" trong 1024 byte cuối cùng
export function detectPdfFromMagicBytes(bytes) {
  const u8 = toUint8Array(bytes);
  if (!u8 || u8.byteLength < PDF_HEADER_BYTES.length) {
    return null;
  }

  for (let i = 0; i < PDF_HEADER_BYTES.length; i += 1) {
    if (u8[i] !== PDF_HEADER_BYTES[i]) {
      return null;
    }
  }

  const tailStart = Math.max(0, u8.byteLength - PDF_EOF_TAIL_WINDOW);
  const tailSlice = u8.subarray(tailStart);
  if (!containsByteSequence(tailSlice, PDF_EOF_BYTES)) {
    return null;
  }

  return "application/pdf";
}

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
