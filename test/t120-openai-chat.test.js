// T120: test trực tiếp callOpenAiChat (lớp gọi chuẩn OpenAI Chat Completions). Fetch giả, không mạng, dữ liệu giả.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { callOpenAiChat } from "../lib/draft-providers/adapters/openai-chat.js";
import { PNG } from "./t116-helpers.js";

const KEY = "khoa-gia-t120-openai";
const URL_GIA = "https://llm.example.test/v1/chat/completions";
const CONFIG = { endpoint: URL_GIA, model: "model-gia", apiKey: KEY, headroom: 100 };
const B64 = Buffer.from(PNG).toString("base64");

// Fetch giả: json = thân phản hồi; ok/status tùy chỉnh; throws = ném ngoại lệ
function fetchGia({ json = {}, ok = true, status = 200, throws = null } = {}) {
  const calls = [];
  const impl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    if (throws) throw throws;
    return { ok, status, json: async () => json };
  };
  return { calls, impl };
}
const reply = (content, finish = "stop") => ({ choices: [{ message: { content }, finish_reason: finish }] });
const call = (f, extra = {}) =>
  callOpenAiChat({ config: CONFIG, prompt: "P", fetchImpl: f.impl, timeoutMs: 5000, maxTokens: 1000, ...extra });

describe("T120 — callOpenAiChat: yêu cầu gửi đi", () => {
  test("có khóa: header Bearer; không khóa (hoặc khóa rỗng): KHÔNG có header Authorization", async () => {
    const a = fetchGia({ json: reply("ok") });
    await call(a);
    assert.equal(a.calls[0].options.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(a.calls[0].url, URL_GIA);
    for (const apiKey of [undefined, ""]) {
      const b = fetchGia({ json: reply("ok") });
      await call(b, { config: { ...CONFIG, apiKey } });
      assert.equal("Authorization" in b.calls[0].options.headers, false);
    }
  });

  test("system tạo tin nhắn vai system riêng đứng trước; không truyền thì không có", async () => {
    const a = fetchGia({ json: reply("ok") });
    await call(a, { system: "HE-THONG" });
    const { messages } = a.calls[0].body;
    assert.deepEqual(messages[0], { role: "system", content: "HE-THONG" });
    assert.equal(messages[1].role, "user");
    const b = fetchGia({ json: reply("ok") });
    await call(b);
    assert.deepEqual(b.calls[0].body.messages.map((m) => m.role), ["user"]);
  });

  test("ảnh thành data: URL base64 sau đoạn text; max_tokens = maxTokens + headroom; temperature 0", async () => {
    const f = fetchGia({ json: reply("ok") });
    await call(f, { images: [{ mime: "image/png", bytes: PNG, label: "x" }] });
    const body = f.calls[0].body;
    const content = body.messages[0].content;
    assert.deepEqual(content[0], { type: "text", text: "P" });
    assert.equal(content[1].image_url.url, `data:image/png;base64,${B64}`);
    assert.equal(body.max_tokens, 1100);
    assert.equal(body.temperature, 0);
    const g = fetchGia({ json: reply("ok") });
    await call(g, { config: { ...CONFIG, headroom: undefined } });
    assert.equal(g.calls[0].body.max_tokens, 1000);
  });

  test("redirect:'error', method POST, có signal hết giờ; khóa không nằm trong URL hay thân", async () => {
    const f = fetchGia({ json: reply("ok") });
    await call(f);
    const { url, options } = f.calls[0];
    assert.equal(options.redirect, "error");
    assert.equal(options.method, "POST");
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(url.includes(KEY) || options.body.includes(KEY), false);
  });
});

describe("T120 — callOpenAiChat: phản hồi", () => {
  test("thành công: { ok:true, text } không có khóa truncated", async () => {
    assert.deepEqual(await call(fetchGia({ json: reply("xin chào") })), { ok: true, text: "xin chào" });
  });

  test("phản hồi trống hoặc không có choices -> reason empty", async () => {
    for (const json of [reply(""), reply("   "), {}, { choices: [] }]) {
      assert.deepEqual(await call(fetchGia({ json })), { ok: false, status: 502, reason: "empty" });
    }
  });

  test("finish_reason length: có chữ -> truncated:true; không chữ -> too_long", async () => {
    assert.deepEqual(await call(fetchGia({ json: reply("dở dang", "length") })), { ok: true, text: "dở dang", truncated: true });
    assert.deepEqual(await call(fetchGia({ json: reply("", "length") })), { ok: false, status: 502, reason: "too_long" });
  });
});

describe("T120 — callOpenAiChat: lỗi chỉ mang mã reason", () => {
  const LEAK = new RegExp(`${KEY}|llm\\.example|THAN-LOI-GOC`);
  test("HTTP lỗi: 502 + reason cố định, không lộ thân phản hồi, khóa, địa chỉ", async () => {
    const cases = [[401, "bad_key"], [429, "quota"], [500, "overloaded"], [404, "bad_model"]];
    for (const [status, reason] of cases) {
      const f = fetchGia({ ok: false, status, json: { error: "THAN-LOI-GOC" } });
      const r = await call(f);
      assert.deepEqual(r, { ok: false, status: 502, reason });
      assert.doesNotMatch(JSON.stringify(r), LEAK);
    }
  });

  test("ngoại lệ: timeout/network, thông điệp lỗi gốc không lộ ra", async () => {
    const timeout = Object.assign(new Error(`hết giờ ${URL_GIA} ${KEY}`), { name: "TimeoutError" });
    const t = await call(fetchGia({ throws: timeout }));
    assert.deepEqual(t, { ok: false, status: 502, reason: "timeout" });
    const n = await call(fetchGia({ throws: new Error(`ECONNREFUSED ${URL_GIA} ${KEY}`) }));
    assert.deepEqual(n, { ok: false, status: 502, reason: "network" });
    assert.doesNotMatch(JSON.stringify([t, n]), LEAK);
  });

  test("phản hồi 200 nhưng thân không phải JSON -> reason unknown", async () => {
    const f = fetchGia();
    const impl = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("x"); } });
    assert.deepEqual(await call({ ...f, impl }), { ok: false, status: 502, reason: "unknown" });
  });
});
