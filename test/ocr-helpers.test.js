// Test các hàm phụ của OCR chữ viết tay: đọc khóa API, lỗi upstream, danh sách nhãn cho phép.
// Chỉ dùng dữ liệu giả. Quan trọng: thông điệp lỗi không được lộ tên biến môi trường hay giá trị khóa.
import test from "node:test";
import assert from "node:assert/strict";

import { ocrUpstreamError, readProviderApiKey } from "../lib/ocr/providers/shared.js";
import { isKnownLabel, isKnownMetric } from "../lib/ocr/uncertain-known-labels.js";
import { nearestLabel } from "../lib/ocr/uncertain-label.js";

const KEY_NAME = "FAKE_OCR_API_KEY";
const KEY_VALUE = "khoa-gia-123456";

test("readProviderApiKey: có khóa thì trả ok và đã cắt khoảng trắng", () => {
  const result = readProviderApiKey({ [KEY_NAME]: `  ${KEY_VALUE}\n` }, KEY_NAME);
  assert.deepEqual(result, { ok: true, apiKey: KEY_VALUE });
});

test("readProviderApiKey: thiếu, rỗng, toàn khoảng trắng, không phải chuỗi, env undefined → 503", () => {
  const cases = [
    {},
    { [KEY_NAME]: "" },
    { [KEY_NAME]: "   \t " },
    { [KEY_NAME]: 12345 },
    { [KEY_NAME]: null },
    undefined,
    null,
  ];
  for (const env of cases) {
    const result = readProviderApiKey(env, KEY_NAME);
    assert.equal(result.ok, false);
    assert.equal(result.status, 503);
    assert.equal(typeof result.error, "string");
    assert.ok(result.error.length > 0);
    assert.equal("apiKey" in result, false);
  }
});

test("readProviderApiKey: thông điệp lỗi không chứa tên biến môi trường lẫn giá trị khóa", () => {
  // Khóa không phải chuỗi (mảng chứa giá trị nhạy cảm): thông điệp vẫn không được lộ
  const results = [
    readProviderApiKey({}, KEY_NAME),
    readProviderApiKey({ [KEY_NAME]: "   " }, KEY_NAME),
    readProviderApiKey({ [KEY_NAME]: [KEY_VALUE] }, KEY_NAME),
  ];
  for (const result of results) {
    const text = JSON.stringify(result);
    assert.equal(text.includes(KEY_NAME), false);
    assert.equal(text.includes(KEY_VALUE), false);
  }
});

test("ocrUpstreamError: luôn 502, thông điệp cố định, không có chi tiết upstream", () => {
  const first = ocrUpstreamError();
  assert.equal(first.ok, false);
  assert.equal(first.status, 502);
  assert.equal(typeof first.error, "string");
  assert.deepEqual(Object.keys(first).sort(), ["error", "ok", "status"]);
  // Gọi nhiều lần đều ra đúng một kết quả, không phụ thuộc đầu vào
  assert.deepEqual(ocrUpstreamError(), first);
  assert.deepEqual(ocrUpstreamError("lỗi upstream bí mật", { x: 1 }), first);
});

test("isKnownMetric / isKnownLabel: nhãn chỉ số đã biết → true", () => {
  for (const label of ["HA T", "SpO2", "BMI", "Nhịp tim", "Phế (Phổi)", "1/ HA P", "HA T 8h30"]) {
    assert.equal(isKnownMetric(label), true, label);
    assert.equal(isKnownLabel(label), true, label);
  }
});

test("isKnownLabel: tên mục phiếu và tên xét nghiệm được phép, nhưng không phải chỉ số", () => {
  for (const label of ["Lý do khám", "Tiền sử", "WBC", "HbA1c", "Cholesterol toàn phần"]) {
    assert.equal(isKnownLabel(label), true, label);
    assert.equal(isKnownMetric(label), false, label);
  }
});

test("isKnownMetric / isKnownLabel: chữ lạ giống tên người, chuỗi rỗng → false", () => {
  for (const label of ["Nguyễn Văn A", "chị Lan", "Ha Nguyen", "HA (chị Lan)", "", "   "]) {
    assert.equal(isKnownMetric(label), false, label);
    assert.equal(isKnownLabel(label), false, label);
  }
});

test("isKnownMetric: nhãn quá dài (trên 60 ký tự) bị loại", () => {
  // Ngoặc chỉ gồm số thì regex vẫn nhận, nên chỉ độ dài quyết định kết quả
  assert.equal(isKnownMetric(`HA T (${"1".repeat(40)})`), true);
  assert.equal(isKnownMetric(`HA T (${"1".repeat(60)})`), false);
});

test("nearestLabel: ghép nhãn chủ cho nhãn chung chung", () => {
  assert.equal(nearestLabel("HA T: 120/80, mạch: "), "HA T · mạch");
});

test("nearestLabel: nhãn riêng không cần chủ thì trả nguyên nhãn", () => {
  assert.equal(nearestLabel("SpO2: "), "SpO2");
  assert.equal(nearestLabel("BMI: "), "BMI");
});

test("nearestLabel: nhãn lạ hoặc không có dấu ':' → chuỗi rỗng", () => {
  assert.equal(nearestLabel("Nguyễn Văn A: "), "");
  assert.equal(nearestLabel("chị Lan: "), "");
  assert.equal(nearestLabel("HA T 120/80 "), "");
  assert.equal(nearestLabel(""), "");
});

test("nearestLabel: chỉ xét ô cuối sau dấu '|'", () => {
  assert.equal(nearestLabel("Nguyễn Văn A: 5 | BMI: "), "BMI");
  assert.equal(nearestLabel("BMI: 22 | Nguyễn Văn A: "), "");
});
