// Kiểm thử đơn vị cho bộ phân tích JSON từ AI (parseAiLabJson) và bộ xác thực tệp ảnh/PDF (validateLabFile).
// Đồng thời xác minh validateHandwritingImage của T4 vẫn từ chối PDF theo đúng ranh giới thiết kế.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { OCR_MAX_FILE_BYTES } from "../lib/ocr/constants.js";
import { validateHandwritingImage } from "../lib/ocr/file-validator.js";
import {
  LAB_MAX_NAME_LEN,
  LAB_MAX_REF_LEN,
  LAB_MAX_ROWS,
  LAB_MAX_UNIT_LEN,
  LAB_MAX_VALUE_LEN,
} from "../lib/labs/constants.js";
import { parseAiLabJson } from "../lib/labs/ai-lab-parser.js";
import {
  detectPdfFromMagicBytes,
  validateLabFile,
  validateLabFileMeta,
} from "../lib/labs/lab-file-validator.js";

const VALID_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const VALID_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const VALID_PDF = new TextEncoder().encode(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"
);

describe("parseAiLabJson", () => {
  test("gỡ rào markdown ```json và trích xuất đúng 4 trường chuẩn", () => {
    const raw = [
      "Kết quả trích xuất:",
      "```json",
      JSON.stringify([
        {
          name: "Glucose lúc đói",
          value: "5,3",
          unit: "mmol/L",
          reference: "3,9–6,4",
        },
      ]),
      "```",
    ].join("\n");

    assert.deepEqual(parseAiLabJson(raw), [
      {
        name: "Glucose lúc đói",
        value: "5,3",
        unit: "mmol/L",
        reference: "3,9–6,4",
      },
    ]);
  });

  test("trả mảng rỗng cho JSON hỏng, chuỗi rỗng hoặc JSON không phải mảng", () => {
    assert.deepEqual(parseAiLabJson("{invalid json"), []);
    assert.deepEqual(parseAiLabJson('{"name": "WBC"}'), []);
    assert.deepEqual(parseAiLabJson(""), []);
    assert.deepEqual(parseAiLabJson(null), []);
  });

  test("xóa sạch mọi trường thừa do AI tự bịa như flag, diagnosis, comment, note", () => {
    const raw = JSON.stringify([
      {
        name: "WBC",
        value: 11.2,
        unit: "G/L",
        reference: "4,0–10,0",
        flag: "normal",
        diagnosis: "nhiễm trùng",
        comment: "cần uống thuốc",
        note: "bất thường",
      },
    ]);

    const items = parseAiLabJson(raw);
    assert.equal(items.length, 1);
    assert.deepEqual(Object.keys(items[0]).sort(), [
      "name",
      "reference",
      "unit",
      "value",
    ]);
    assert.equal(items[0].value, "11.2");
  });

  test("cắt tối đa LAB_MAX_ROWS (50) dòng và bỏ qua dòng thiếu name hoặc value", () => {
    const rows = [
      { name: "", value: "5,0", unit: "G/L", reference: "4–10" },
      { name: "Thiếu giá trị", value: "   ", unit: "G/L", reference: "4–10" },
      "không phải object",
      null,
    ];
    for (let i = 1; i <= 65; i += 1) {
      rows.push({
        name: `Chỉ số ${i}`,
        value: String(i),
        unit: "U/L",
        reference: "<50",
      });
    }

    const items = parseAiLabJson(JSON.stringify(rows));
    assert.equal(items.length, LAB_MAX_ROWS);
    assert.equal(items[0].name, "Chỉ số 1");
    assert.equal(items[49].name, "Chỉ số 50");
  });

  test("xóa ký tự điều khiển và cắt độ dài tối đa cho từng trường", () => {
    const raw = JSON.stringify([
      {
        name: `A\u0000\n\t${"x".repeat(120)}`,
        value: "9".repeat(50),
        unit: "u".repeat(50),
        reference: "r".repeat(80),
      },
    ]);

    const items = parseAiLabJson(raw);
    assert.equal(items.length, 1);
    assert.equal(items[0].name.includes("\u0000"), false);
    assert.equal(items[0].name.includes("\n"), false);
    assert.equal(items[0].name.length, LAB_MAX_NAME_LEN);
    assert.equal(items[0].value.length, LAB_MAX_VALUE_LEN);
    assert.equal(items[0].unit.length, LAB_MAX_UNIT_LEN);
    assert.equal(items[0].reference.length, LAB_MAX_REF_LEN);
  });

  test("tách đúng mảng JSON khi lời dẫn phía trước có [trang 1]", () => {
    const raw =
      'Kết quả [trang 1]: [{"name":"WBC","value":"11,2","unit":"G/L","reference":"4,0–10,0"}]';

    assert.deepEqual(parseAiLabJson(raw), [
      {
        name: "WBC",
        value: "11,2",
        unit: "G/L",
        reference: "4,0–10,0",
      },
    ]);
  });

  test("tách đúng mảng JSON khi lời dẫn phía trước có mảng số [1]", () => {
    const raw =
      'Trang [1]: [{"name":"WBC","value":"11,2","unit":"G/L","reference":"4,0–10,0"}]';

    assert.deepEqual(parseAiLabJson(raw), [
      {
        name: "WBC",
        value: "11,2",
        unit: "G/L",
        reference: "4,0–10,0",
      },
    ]);
  });

  test("tách đúng mảng JSON khi giá trị và ghi chú sau mảng đều có [không rõ]", () => {
    const raw =
      '[{"name":"WBC","value":"[không rõ]","unit":"G/L","reference":"4,0–10,0"}]\nLưu ý: 1 ô mờ ghi [không rõ].';

    assert.deepEqual(parseAiLabJson(raw), [
      {
        name: "WBC",
        value: "[không rõ]",
        unit: "G/L",
        reference: "4,0–10,0",
      },
    ]);
  });

  test("duyệt qua nhiều khối code fence để lấy khối chứa mảng chỉ số hợp lệ", () => {
    const raw = [
      "```text",
      "Trang [1] chưa có bảng",
      "```",
      "```json",
      '[{"name":"CRP","value":"5,0","unit":"mg/L","reference":"<5,0"}]',
      "```",
    ].join("\n");

    assert.deepEqual(parseAiLabJson(raw), [
      {
        name: "CRP",
        value: "5,0",
        unit: "mg/L",
        reference: "<5,0",
      },
    ]);
  });
});

describe("validateLabFile & detectPdfFromMagicBytes", () => {
  test("chấp nhận ảnh JPEG, PNG, WebP hợp lệ", () => {
    assert.equal(
      validateLabFile({ bytes: VALID_JPEG, declaredMime: "image/jpeg" }).ok,
      true
    );
    assert.equal(
      validateLabFile({ bytes: VALID_PNG, declaredMime: "image/png" }).ok,
      true
    );
    assert.equal(
      validateLabFile({ bytes: VALID_WEBP, declaredMime: "image/webp" }).ok,
      true
    );
  });

  test("chấp nhận tệp PDF hợp lệ có header %PDF- và footer %%EOF trong 1024 byte cuối", () => {
    assert.equal(detectPdfFromMagicBytes(VALID_PDF), "application/pdf");
    const res = validateLabFile({
      bytes: VALID_PDF,
      declaredMime: "application/pdf",
    });
    assert.deepEqual(res, {
      ok: true,
      mime: "application/pdf",
      size: VALID_PDF.byteLength,
    });
  });

  test("từ chối PDF thiếu %%EOF hoặc %%EOF nằm ngoài 1024 byte cuối cùng", () => {
    const noEof = new TextEncoder().encode("%PDF-1.7\n1 0 obj\nendobj\n");
    assert.equal(detectPdfFromMagicBytes(noEof), null);
    assert.equal(
      validateLabFile({ bytes: noEof, declaredMime: "application/pdf" }).ok,
      false
    );

    const eofTooFar = new Uint8Array(2048);
    const prefix = new TextEncoder().encode("%PDF-1.7\n%%EOF\n");
    eofTooFar.set(prefix, 0);
    assert.equal(detectPdfFromMagicBytes(eofTooFar), null);
  });

  test("từ chối PNG giả mạo MIME application/pdf và PDF giả mạo MIME image/png", () => {
    const pngAsPdf = validateLabFile({
      bytes: VALID_PNG,
      declaredMime: "application/pdf",
    });
    assert.equal(pngAsPdf.ok, false);
    assert.equal(pngAsPdf.status, 400);

    const pdfAsPng = validateLabFile({
      bytes: VALID_PDF,
      declaredMime: "image/png",
    });
    assert.equal(pdfAsPng.ok, false);
    assert.equal(pdfAsPng.status, 400);
  });

  test("từ chối tệp rỗng 0 byte và tệp vượt quá 5MB", () => {
    const emptyRes = validateLabFileMeta({ size: 0, type: "application/pdf" });
    assert.equal(emptyRes.ok, false);
    assert.equal(emptyRes.status, 400);

    const oversizedRes = validateLabFileMeta({
      size: OCR_MAX_FILE_BYTES + 1,
      type: "application/pdf",
    });
    assert.equal(oversizedRes.ok, false);
    assert.equal(oversizedRes.status, 400);
  });

  test("từ chối các định dạng không hỗ trợ như SVG hoặc văn bản thuần", () => {
    const svgRes = validateLabFileMeta({ size: 512, type: "image/svg+xml" });
    assert.equal(svgRes.ok, false);
    assert.equal(svgRes.status, 400);

    const txtRes = validateLabFile({
      bytes: new TextEncoder().encode("plain text"),
      declaredMime: "text/plain",
    });
    assert.equal(txtRes.ok, false);
    assert.equal(txtRes.status, 400);
  });

  test("validateHandwritingImage nay nhận PDF hợp lệ (đọc nhiều tệp, T20) nhưng vẫn từ chối PDF giả đuôi ảnh", () => {
    const handwritingPdfRes = validateHandwritingImage({
      bytes: VALID_PDF,
      declaredMime: "application/pdf",
    });
    assert.equal(handwritingPdfRes.ok, true);
    assert.equal(handwritingPdfRes.mime, "application/pdf");
    const fakeImage = validateHandwritingImage({ bytes: VALID_PDF, declaredMime: "image/jpeg" });
    assert.equal(fakeImage.ok, false);
    assert.equal(fakeImage.status, 400);
  });
});
