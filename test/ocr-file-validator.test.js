// Kiểm thử tự động cho bộ kiểm tra tệp ảnh OCR (dung lượng, MIME và magic bytes thật).
// Xác minh nhận đúng JPEG/PNG/WebP và từ chối tệp rỗng, quá 5MB, sai MIME hoặc giả mạo đuôi tệp.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { OCR_MAX_FILE_BYTES } from "../lib/ocr/constants.js";
import {
  detectImageMimeFromMagicBytes,
  validateHandwritingFileMeta,
  validateHandwritingImage,
} from "../lib/ocr/file-validator.js";

const VALID_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const VALID_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe("ocr-file-validator", () => {
  test("chấp nhận ảnh JPEG có magic bytes hợp lệ", () => {
    const detected = detectImageMimeFromMagicBytes(VALID_JPEG);
    assert.equal(detected, "image/jpeg");

    const res = validateHandwritingImage({
      bytes: VALID_JPEG,
      declaredMime: "image/jpeg",
    });
    assert.deepEqual(res, {
      ok: true,
      mime: "image/jpeg",
      size: VALID_JPEG.byteLength,
    });
  });

  test("chấp nhận ảnh PNG có magic bytes hợp lệ kể cả MIME viết hoa", () => {
    const detected = detectImageMimeFromMagicBytes(VALID_PNG);
    assert.equal(detected, "image/png");

    const res = validateHandwritingImage({
      bytes: VALID_PNG,
      declaredMime: "IMAGE/PNG",
    });
    assert.deepEqual(res, {
      ok: true,
      mime: "image/png",
      size: VALID_PNG.byteLength,
    });
  });

  test("chấp nhận ảnh WebP có chữ ký RIFF...WEBP hợp lệ", () => {
    const detected = detectImageMimeFromMagicBytes(VALID_WEBP);
    assert.equal(detected, "image/webp");

    const res = validateHandwritingImage({
      bytes: VALID_WEBP,
      declaredMime: "image/webp",
    });
    assert.deepEqual(res, {
      ok: true,
      mime: "image/webp",
      size: VALID_WEBP.byteLength,
    });
  });

  test("từ chối tệp rỗng 0 byte ở cả kiểm tra metadata và kiểm tra ảnh", () => {
    const metaRes = validateHandwritingFileMeta({
      size: 0,
      type: "image/jpeg",
    });
    assert.equal(metaRes.ok, false);
    assert.equal(metaRes.status, 400);

    const imgRes = validateHandwritingImage({
      bytes: new Uint8Array(0),
      declaredMime: "image/jpeg",
    });
    assert.equal(imgRes.ok, false);
    assert.equal(imgRes.status, 400);
  });

  test("từ chối tệp vượt quá giới hạn 5MB", () => {
    const metaRes = validateHandwritingFileMeta({
      size: OCR_MAX_FILE_BYTES + 1,
      type: "image/png",
    });
    assert.equal(metaRes.ok, false);
    assert.equal(metaRes.status, 400);
  });

  test("từ chối các định dạng MIME không được hỗ trợ như PDF hoặc SVG", () => {
    const pdfMeta = validateHandwritingFileMeta({
      size: 1024,
      type: "application/pdf",
    });
    assert.equal(pdfMeta.ok, false);
    assert.equal(pdfMeta.status, 400);

    const svgMeta = validateHandwritingFileMeta({
      size: 1024,
      type: "image/svg+xml",
    });
    assert.equal(svgMeta.ok, false);
    assert.equal(svgMeta.status, 400);

    const emptyMeta = validateHandwritingFileMeta({
      size: 1024,
      type: "",
    });
    assert.equal(emptyMeta.ok, false);
    assert.equal(emptyMeta.status, 400);
  });

  test("từ chối tệp văn bản, HTML, PDF hoặc EXE giả mạo đuôi/MIME image/jpeg", () => {
    const encoder = new TextEncoder();
    const fakeFiles = [
      encoder.encode("<html><body>fake</body></html>"),
      encoder.encode("%PDF-1.7\n1 0 obj"),
      new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03]),
    ];

    for (const fakeBytes of fakeFiles) {
      assert.equal(detectImageMimeFromMagicBytes(fakeBytes), null);
      const res = validateHandwritingImage({
        bytes: fakeBytes,
        declaredMime: "image/jpeg",
      });
      assert.equal(res.ok, false);
      assert.equal(res.status, 400);
    }
  });

  test("từ chối tệp ảnh bị khai báo sai MIME hoặc container RIFF không phải WEBP", () => {
    const pngAsWebp = validateHandwritingImage({
      bytes: VALID_PNG,
      declaredMime: "image/webp",
    });
    assert.equal(pngAsWebp.ok, false);
    assert.equal(pngAsWebp.status, 400);

    const jpegAsPng = validateHandwritingImage({
      bytes: VALID_JPEG,
      declaredMime: "image/png",
    });
    assert.equal(jpegAsPng.ok, false);
    assert.equal(jpegAsPng.status, 400);

    const waveBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
    ]);
    assert.equal(detectImageMimeFromMagicBytes(waveBytes), null);
    const waveAsWebp = validateHandwritingImage({
      bytes: waveBytes,
      declaredMime: "image/webp",
    });
    assert.equal(waveAsWebp.ok, false);
    assert.equal(waveAsWebp.status, 400);
  });
});
