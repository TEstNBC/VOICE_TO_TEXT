// Mã hóa và giải mã AES-256-GCM cho kho lưu tạm nguồn ca khám (dùng lại ở T69).
// Mọi lỗi đều trả thông điệp cố định, không gắn lỗi gốc và không lộ giá trị khóa.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const MIN_CIPHER_BYTES = IV_BYTES + TAG_BYTES;
const BASE64_KEY_PATTERN = /^[A-Za-z0-9+/]{43}=$/;

const ERR_INVALID_KEY = "Khóa mã hóa kho tạm chưa được cấu hình hợp lệ.";
const ERR_INVALID_AAD = "Thiếu ngữ cảnh xác thực dữ liệu kho tạm.";
const ERR_ENCRYPT = "Không thể mã hóa dữ liệu kho tạm.";
const ERR_DECRYPT = "Không thể giải mã dữ liệu kho tạm.";

// Dựng chuỗi AAD thống nhất cho cả ghi và đọc để chống tráo bản ghi giữa các ca hoặc người dùng
export function buildTempSourceAad({ userId, caseId, kind, seq, mime }) {
  return JSON.stringify(["case_source_temp", userId, caseId, kind, seq, mime]);
}

// Đọc và kiểm tra khóa 32 byte từ biến môi trường TEMP_SOURCE_KEY (base64 chuẩn)
function resolveTempSourceKey(env = process.env) {
  const raw = typeof env?.TEMP_SOURCE_KEY === "string" ? env.TEMP_SOURCE_KEY.trim() : "";
  if (!BASE64_KEY_PATTERN.test(raw)) {
    throw new Error(ERR_INVALID_KEY);
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== KEY_BYTES || key.toString("base64") !== raw) {
    throw new Error(ERR_INVALID_KEY);
  }
  return key;
}

// Kiểm tra chuỗi AAD bắt buộc trước khi mã hóa hoặc giải mã
function parseAad(aad) {
  if (typeof aad !== "string" || aad.length === 0) {
    throw new Error(ERR_INVALID_AAD);
  }
  return Buffer.from(aad, "utf8");
}

// Mã hóa bytes thành Buffer có cấu trúc: iv (12 byte) | tag (16 byte) | ciphertext
export function encryptBytes(bytes, { env = process.env, aad } = {}) {
  const key = resolveTempSourceKey(env);
  const aadBuffer = parseAad(aad);
  if (!(bytes instanceof Uint8Array)) {
    throw new Error(ERR_ENCRYPT);
  }

  try {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
    cipher.setAAD(aadBuffer);
    const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, ciphertext]);
  } catch {
    throw new Error(ERR_ENCRYPT);
  }
}

// Giải mã Buffer iv | tag | ciphertext về bytes gốc; sai khóa, AAD hoặc dữ liệu bị sửa đều báo lỗi cố định
export function decryptBytes(data, { env = process.env, aad } = {}) {
  const key = resolveTempSourceKey(env);
  const aadBuffer = parseAad(aad);
  if (!(data instanceof Uint8Array) || data.byteLength < MIN_CIPHER_BYTES) {
    throw new Error(ERR_DECRYPT);
  }

  const payload = Buffer.isBuffer(data)
    ? data
    : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const iv = payload.subarray(0, IV_BYTES);
  const tag = payload.subarray(IV_BYTES, MIN_CIPHER_BYTES);
  const ciphertext = payload.subarray(MIN_CIPHER_BYTES);

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(aadBuffer);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new Error(ERR_DECRYPT);
  }
}
