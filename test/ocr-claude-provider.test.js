// Kiểm thử adapter Claude đọc chữ viết tay: model mặc định, giới hạn token, tắt suy nghĩ ở dòng 5.x và cờ bị cắt.
// Chạy độc lập bằng node --test với fetch giả, không gọi mạng thật.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ANTHROPIC_OCR_MODEL,
  HANDWRITING_OCR_PROMPT,
  OCR_MAX_TOKENS,
} from "../lib/ocr/constants.js";
import { recognizeWithClaude } from "../lib/ocr/providers/claude.js";

const BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

// Gọi adapter với fetch giả và trả về cả nội dung request đã gửi lẫn kết quả
async function callAdapter({ env = {}, response, ...options } = {}) {
  let sentBody = null;
  const result = await recognizeWithClaude({
    bytes: BYTES,
    mimeType: "image/png",
    env: { ANTHROPIC_API_KEY: "khoa-gia", ...env },
    fetchImpl: async (_url, init) => {
      sentBody = JSON.parse(init.body);
      return {
        ok: true,
        json: async () =>
          response ?? { content: [{ type: "text", text: "Mạch 78" }], stop_reason: "end_turn" },
      };
    },
    ...options,
  });
  return { result, sentBody };
}

describe("adapter Claude đọc chữ viết tay", () => {
  test("mặc định dùng model còn hoạt động, token đủ lớn và tắt suy nghĩ", async () => {
    const { result, sentBody } = await callAdapter();
    assert.equal(DEFAULT_ANTHROPIC_OCR_MODEL, "claude-sonnet-5-5");
    assert.equal(sentBody.model, DEFAULT_ANTHROPIC_OCR_MODEL);
    assert.equal(sentBody.max_tokens, OCR_MAX_TOKENS);
    assert.ok(OCR_MAX_TOKENS >= 4096, "giới hạn token quá nhỏ sẽ cắt phiếu dài");
    assert.deepEqual(sentBody.thinking, { type: "between_tools" });
    assert.equal(result.ok, true);
    assert.equal(result.truncated, false);
  });

  test("model cũ (không thuộc dòng 5.x) không bị gửi tham số thinking", async () => {
    const { sentBody } = await callAdapter({
      env: { ANTHROPIC_OCR_MODEL: "claude-3-5-haiku-latest" },
    });
    assert.equal(sentBody.model, "claude-3-5-haiku-latest");
    assert.equal("thinking" in sentBody, false);
  });

  test("stop_reason max_tokens được báo là bị cắt nhưng vẫn trả phần đã đọc", async () => {
    const { result } = await callAdapter({
      response: { content: [{ type: "text", text: "Dòng 1" }], stop_reason: "max_tokens" },
    });
    assert.equal(result.ok, true);
    assert.equal(result.text, "Dòng 1");
    assert.equal(result.truncated, true);
  });

  test("prompt chép toàn bộ chữ in lẫn chữ viết tay, vẫn giữ quy tắc an toàn", () => {
    assert.match(HANDWRITING_OCR_PROMPT, /TOÀN BỘ/);
    assert.match(HANDWRITING_OCR_PROMPT, /\(viết tay\)/);
    assert.match(HANDWRITING_OCR_PROMPT, /\[không rõ/);
    assert.match(HANDWRITING_OCR_PROMPT, /không tự suy diễn chẩn đoán/);
    assert.match(HANDWRITING_OCR_PROMPT, /\[đã ẩn thông tin định danh\]/);
  });
});

describe("recognizeHandwriting chuyển cờ truncated", () => {
  test("body trả truncated true khi Claude bị cắt và false khi đọc đủ", async () => {
    const { recognizeHandwriting } = await import("../lib/ocr/ocr-service.js");
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])], { type: "image/png" });
    for (const [stopReason, expected] of [["max_tokens", true], ["end_turn", false]]) {
      const res = await recognizeHandwriting({
        user: { id: "user_bacsi1_demo", role: "doctor" },
        caseId: "CA-001",
        file: png,
        redactedConfirmed: "true",
        env: { DEMO_MODE: "false", OCR_PROVIDER: "claude", ANTHROPIC_API_KEY: "khoa-gia" },
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({ content: [{ type: "text", text: "Mạch 78" }], stop_reason: stopReason }),
        }),
      });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.truncated, expected);
    }
  });
});
