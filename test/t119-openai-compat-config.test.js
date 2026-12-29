// T119: kiểm cấu hình dùng chung của nhà cung cấp openai-compatible cho OCR/phiếu/gộp hồ sơ (fetch giả, không gọi mạng).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { callOpenAiCompat, readOpenAiCompatConfig } from "../lib/ai/openai-compat.js";

const KEY = "KHOA-GIA-T119";
const BASE = { OPENAI_COMPAT_URL: "https://ai.example.test/v1/chat/completions", OPENAI_COMPAT_MODEL: "model-chung" };

describe("T119 readOpenAiCompatConfig", () => {
  test("đủ cấu hình: lấy địa chỉ, model chung; khóa tùy chọn", () => {
    const r = readOpenAiCompatConfig({ ...BASE, OPENAI_COMPAT_API_KEY: KEY }, "ocr");
    assert.equal(r.ok, true);
    assert.equal(r.config.model, "model-chung");
    assert.equal(r.config.apiKey, KEY);
    assert.equal(readOpenAiCompatConfig(BASE, "merge").config.apiKey, "");
  });

  test("model riêng từng việc ưu tiên hơn model chung", () => {
    const env = { ...BASE, OCR_OPENAI_COMPAT_MODEL: "doc-anh", MERGE_OPENAI_COMPAT_MODEL: "chi-chu" };
    assert.equal(readOpenAiCompatConfig(env, "ocr").config.model, "doc-anh");
    assert.equal(readOpenAiCompatConfig(env, "lab").config.model, "model-chung");
    assert.equal(readOpenAiCompatConfig(env, "merge").config.model, "chi-chu");
  });

  test("thiếu/sai cấu hình: 503 câu cố định, không lộ tên biến hay giá trị", () => {
    const bad = [
      {}, { OPENAI_COMPAT_URL: BASE.OPENAI_COMPAT_URL }, { OPENAI_COMPAT_MODEL: "m" },
      { ...BASE, OPENAI_COMPAT_URL: "http://ai.example.test/v1/chat/completions" },
      { ...BASE, OPENAI_COMPAT_URL: "https://u:p@ai.example.test/v1" },
      { ...BASE, OPENAI_COMPAT_URL: "https://ai.example.test/v1?x=1" },
      { ...BASE, OPENAI_COMPAT_URL: "https://ai.example.test/v1#h" },
      { ...BASE, OPENAI_COMPAT_URL: "http://localhost.evil.test/v1" },
      { ...BASE, OPENAI_COMPAT_MODEL: "model sai;rm" },
    ];
    for (const env of bad) {
      const r = readOpenAiCompatConfig(env, "ocr", "Cấu hình sai.");
      assert.equal(r.ok, false);
      assert.equal(r.status, 503);
      assert.equal(r.error, "Cấu hình sai.");
    }
    assert.equal(readOpenAiCompatConfig(BASE, "khac").ok, false);
    assert.equal(readOpenAiCompatConfig(undefined, "ocr").ok, false);
  });

  test("http chỉ được khi là loopback", () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      const env = { ...BASE, OPENAI_COMPAT_URL: `http://${host}:8000/v1/chat/completions` };
      assert.equal(readOpenAiCompatConfig(env, "lab").ok, true, host);
    }
  });
});

describe("T119 callOpenAiCompat", () => {
  const config = { endpoint: "https://ai.example.test/v1/chat/completions", model: "m", apiKey: KEY };
  const ok = (content, finish = "stop") => async () => ({ ok: true, json: async () => ({ choices: [{ message: { content }, finish_reason: finish }] }) });

  test("gửi Bearer, ảnh dạng data URL, redirect:error; trả text, không có cờ truncated", async () => {
    let seen;
    const fetchImpl = async (url, init) => { seen = { url, init }; return ok("xin chào")(); };
    const r = await callOpenAiCompat({ config, prompt: "p", images: [{ mime: "image/png", bytes: Buffer.from("a") }], fetchImpl, timeoutMs: 1000, maxTokens: 10 });
    assert.deepEqual(r, { ok: true, text: "xin chào" });
    assert.equal(seen.init.redirect, "error");
    assert.equal(seen.init.headers.Authorization, `Bearer ${KEY}`);
    assert.match(seen.init.body, /data:image\/png;base64,YQ==/);
    assert.ok(!seen.url.includes(KEY));
  });

  test("chạm giới hạn độ dài: truncated=true; không khóa thì không gửi Authorization", async () => {
    let headers;
    const fetchImpl = async (u, init) => { headers = init.headers; return ok("dở dang", "length")(); };
    const r = await callOpenAiCompat({ config: { ...config, apiKey: "" }, prompt: "p", fetchImpl, timeoutMs: 1000, maxTokens: 10 });
    assert.equal(r.truncated, true);
    assert.equal(headers.Authorization, undefined);
  });

  test("lỗi 401/500/mạng: 502 chỉ mang mã lý do, không lộ khóa", async () => {
    for (const fetchImpl of [async () => ({ ok: false, status: 401, text: async () => KEY }), async () => { throw new Error(KEY); }]) {
      const r = await callOpenAiCompat({ config, prompt: "p", fetchImpl, timeoutMs: 1000, maxTokens: 10 });
      assert.equal(r.ok, false);
      assert.equal(r.status, 502);
      assert.ok(!JSON.stringify(r).includes(KEY));
    }
  });
});

describe("T119 prompt hệ thống riêng", () => {
  const config = { endpoint: "https://ai.example.test/v1/chat/completions", model: "m", apiKey: "" };
  const reply = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }) });

  test("có system thì thêm vai system đứng trước; không có thì chỉ vai user (như T116)", async () => {
    const bodies = [];
    const fetchImpl = async (u, init) => { bodies.push(JSON.parse(init.body)); return reply(); };
    await callOpenAiCompat({ config, prompt: "P", system: "S", fetchImpl, timeoutMs: 1000, maxTokens: 5 });
    await callOpenAiCompat({ config, prompt: "P", fetchImpl, timeoutMs: 1000, maxTokens: 5 });
    assert.deepEqual(bodies[0].messages.map((m) => m.role), ["system", "user"]);
    assert.equal(bodies[0].messages[0].content, "S");
    assert.deepEqual(bodies[1].messages.map((m) => m.role), ["user"]);
  });
});
