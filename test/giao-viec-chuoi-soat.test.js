// Soát isQuotaError (T31): phải bắt đúng thông báo hết hạn mức và không báo nhầm số "429" hay chữ "insufficient" vô can.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isQuotaError } from "../scripts/giao-viec-chuoi.mjs";

const DUNG = [
  "429 Too Many Requests",
  "HTTP 429",
  "status: 429",
  "error 429",
  "RESOURCE_EXHAUSTED",
  "resource exhausted",
  "quota exceeded",
  "rate limit",
  "usage limit reached",
  "limit reached",
  "out of credits",
  "out of tokens",
  "credit balance is too low",
  "insufficient quota",
  "insufficient_quota",
  "hết hạn mức",
  "hết token",
  "hết lượt",
];

const SAI = [
  "Tests 12 passed in 1429ms",
  "build done 429ms",
  "found insufficient coverage",
  "src/limit429.js lint ok",
  "tests passed",
  "",
  null,
  undefined,
  429,
];

describe("isQuotaError: phải trả true", () => {
  for (const s of DUNG) {
    test(JSON.stringify(s), () => assert.equal(isQuotaError(s), true));
  }
});

describe("isQuotaError: phải trả false", () => {
  for (const s of SAI) {
    test(String(JSON.stringify(s)), () => assert.equal(isQuotaError(s), false));
  }
});

describe("isQuotaError: chỉ xét phần cuối của output dài", () => {
  // Lỗi hạn mức nằm ở cuối output; chữ tương tự ở đầu log dài thì bỏ qua
  const dauHieu = "quota exceeded";
  const nhieu = "x".repeat(4001);

  test("dấu hiệu ở đầu, sau đó hơn 4000 ký tự thì false", () => {
    assert.equal(isQuotaError(dauHieu + nhieu), false);
  });
  test("dấu hiệu ở cuối thì true", () => {
    assert.equal(isQuotaError(nhieu + dauHieu), true);
  });
});
