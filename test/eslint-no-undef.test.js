// Kiểm thử cấu hình ESLint (T58): đảm bảo luật no-undef mức error bắt được hàm/biến chưa khai báo (quên import).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ESLint } from "eslint";

describe("T58 — ESLint bật luật no-undef bắt lỗi quên import", () => {
  const eslint = new ESLint();

  test("1. báo lỗi no-undef mức error khi gọi hàm chưa khai báo ở filePath giả trong lib/", async () => {
    const code = [
      "export function xuLyGia() {",
      "  return hamQuenImport();",
      "}",
      "",
    ].join("\n");

    const [result] = await eslint.lintText(code, { filePath: "lib/gia.js" });
    const undefMessages = result.messages.filter((msg) => msg.ruleId === "no-undef");

    assert.equal(undefMessages.length, 1);
    assert.equal(undefMessages[0].severity, 2);
    assert.ok(undefMessages[0].message.includes("hamQuenImport"));
  });

  test("2. không báo lỗi no-undef khi đoạn mã trong lib/ đã khai báo đầy đủ", async () => {
    const code = [
      "function hamDaKhaiBao(giaTri) {",
      "  return String(giaTri).trim();",
      "}",
      "",
      "export function xuLyGia(dauVao) {",
      "  return hamDaKhaiBao(dauVao);",
      "}",
      "",
    ].join("\n");

    const [result] = await eslint.lintText(code, { filePath: "lib/gia.js" });
    const undefMessages = result.messages.filter((msg) => msg.ruleId === "no-undef");

    assert.equal(undefMessages.length, 0);
    assert.equal(result.errorCount, 0);
  });
});
