// Bộ kiểm tra tệp ảnh ghi chú viết tay (dung lượng, MIME và magic bytes) dùng chung cho client và server.
// Xuất toUint8Array, validateHandwritingFileMeta, detectImageMimeFromMagicBytes, detectPdfFromMagicBytes và validateHandwritingImage (nhận ảnh hoặc PDF).

import { OCR_ALLOWED_MIME_TYPES, OCR_MAX_FILE_BYTES } from "./constants.js";

// Kiểm tra siêu dữ liệu (kích thước và loại MIME) của tệp ảnh trước khi đọc nội dung nhị phân
export function validateHandwritingFileMeta({ size, type } = {}) {
  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) {
    return {
      ok: false,
      status: 400,
      error: "Tệp ảnh đang rỗng.",
    };
  }

  if (size > OCR_MAX_FILE_BYTES) {
    return {
      ok: false,
      status: 400,
      error: "Dung lượng ảnh vượt quá giới hạn 5MB.",
    };
  }

  const mime = String(type ?? "")
    .toLowerCase()
    .trim();

  if (!OCR_ALLOWED_MIME_TYPES.includes(mime)) {
    return {
      ok: false,
      status: 400,
      error:
        "Định dạng tệp không được hỗ trợ. Chỉ chấp nhận ảnh JPG, PNG, WebP hoặc PDF.",
    };
  }

  return { ok: true, mime };
}

// Chuyển đổi dữ liệu nhị phân đầu vào sang Uint8Array để đọc magic bytes an toàn
export function toUint8Array(bytes) {
  if (bytes instanceof Uint8Array) {
    return bytes;
  }
  if (bytes instanceof ArrayBuffer) {
    return new Uint8Array(bytes);
  }
  if (ArrayBuffer.isView(bytes)) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  return null;
}

// Nhận diện định dạng ảnh thật từ magic bytes ở đầu tệp (chống giả mạo đuôi tệp)
export function detectImageMimeFromMagicBytes(bytes) {
  const u8 = toUint8Array(bytes);
  if (!u8) {
    return null;
  }

  // JPEG bắt đầu bằng FF D8 FF
  if (
    u8.byteLength >= 3 &&
    u8[0] === 0xff &&
    u8[1] === 0xd8 &&
    u8[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG bắt đầu bằng 89 50 4E 47 0D 0A 1A 0A
  if (
    u8.byteLength >= 8 &&
    u8[0] === 0x89 &&
    u8[1] === 0x50 &&
    u8[2] === 0x4e &&
    u8[3] === 0x47 &&
    u8[4] === 0x0d &&
    u8[5] === 0x0a &&
    u8[6] === 0x1a &&
    u8[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP có chữ ký RIFF ở byte 0..3 và WEBP ở byte 8..11
  if (
    u8.byteLength >= 12 &&
    u8[0] === 0x52 &&
    u8[1] === 0x49 &&
    u8[2] === 0x46 &&
    u8[3] === 0x46 &&
    u8[8] === 0x57 &&
    u8[9] === 0x45 &&
    u8[10] === 0x42 &&
    u8[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

// Nhận diện PDF thật: bắt đầu bằng "%PDF-" và có "%%EOF" trong 1024 byte cuối (tệp cắt dở hoặc giả mạo bị loại)
export function detectPdfFromMagicBytes(bytes) {
  const u8 = toUint8Array(bytes);
  if (!u8 || u8.byteLength < 5) {
    return null;
  }
  const header = String.fromCharCode(u8[0], u8[1], u8[2], u8[3], u8[4]);
  if (header !== "%PDF-") {
    return null;
  }
  const tail = String.fromCharCode(...u8.subarray(Math.max(0, u8.byteLength - 1024)));
  return tail.includes("%%EOF") ? "application/pdf" : null;
}

// Kiểm tra toàn diện ảnh hoặc PDF tải lên: dung lượng, MIME khai báo và khớp magic bytes thật
export function validateHandwritingImage({ bytes, declaredMime } = {}) {
  const u8 = toUint8Array(bytes) ?? new Uint8Array(0);
  const meta = validateHandwritingFileMeta({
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
        "Nội dung nhị phân của tệp không phải ảnh hợp lệ hoặc không khớp định dạng khai báo.",
    };
  }

  return { ok: true, mime: actualMime, size: u8.byteLength };
}
