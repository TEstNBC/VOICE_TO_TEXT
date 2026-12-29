// Kiểm thử T106: nhà cung cấp fpt-llm cho đọc chữ viết tay và phiếu xét nghiệm.
// Mọi lời gọi mạng đều dùng fetch giả; key và dữ liệu đều giả (CA-001).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readLabSheet, resolveLabProvider } from "../lib/labs/lab-service.js";
import { resolveMergeProvider } from "../lib/merge/providers.js";
import { recognizeHandwriting } from "../lib/ocr/ocr-service.js";
import { recognizeWithFptLlm } from "../lib/ocr/providers/fpt-llm.js";
import { resolveOcrProvider } from "../lib/ocr/providers/index.js";
import { extractSymptoms } from "../lib/symptoms/symptom-service.js";

const KEY = "khoa-gia-fpt";
const ENV = { DEMO_MODE: "false", OCR_PROVIDER: "fpt-llm", FPT_LLM_API_KEY: KEY };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const doctor = { id: "user_bacsi1_demo", role: "doctor" };
const PDF_MESSAGE = /chưa đọc được PDF.*chụp ảnh/;

const png = () => new Blob([PNG], { type: "image/png" });
const pdf = () => new Blob([new TextEncoder().encode("%PDF-1.7\n1 0 obj\nendobj\n%%EOF\n")], { type: "application/pdf" });

// Fetch giả trả đúng dạng Chat Completions và ghi lại lần gọi
function fakeFetch(content, finishReason = "stop") {
  const calls = [];
  const impl = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content }, finish_reason: finishReason }] }) };
  };
  return { calls, impl };
}

const run = (fetchImpl, extra = {}) =>
  recognizeWithFptLlm({ bytes: PNG, mimeType: "image/png", env: ENV, fetchImpl, ...extra });

describe("T106 — adapter recognizeWithFptLlm", () => {
  test("gửi đúng model, data URL, header Bearer; URL không chứa key", async () => {
    const { calls, impl } = fakeFetch("Mạch 78");
    const result = await run(impl, { prompt: "Đọc ảnh", maxTokens: 100, responseMimeType: "application/json" });
    assert.deepEqual(result, { ok: true, text: "Mạch 78", truncated: false });
    const [{ url, options }] = calls;
    assert.equal(url, "https://token-api.fpt.ai/v1/chat/completions");
    assert.equal(url.includes(KEY), false);
    assert.equal(options.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(JSON.parse(options.body), {
      model: "Qwen4-35B-A3B",
      messages: [{ role: "user", content: [
        { type: "text", text: "Đọc ảnh" },
        { type: "image_url", image_url: { url: `data:image/png;base64,${Buffer.from(PNG).toString("base64")}` } },
      ] }],
      max_tokens: 100 + 4096, // maxTokens thử 100 + phần đệm suy nghĩ FPT_LLM_THINKING_HEADROOM
      temperature: 0,
    });
  });

  test("dùng FPT_LLM_MODEL, FPT_LLM_URL và bỏ dấu / thừa ở cuối", async () => {
    const { calls, impl } = fakeFetch("ok");
    await run(impl, { env: { ...ENV, FPT_LLM_MODEL: "model-khac_1.0", FPT_LLM_URL: "https://mkp-api.fptcloud.com/v1///" } });
    assert.equal(calls[0].url, "https://mkp-api.fptcloud.com/v1/chat/completions");
    assert.equal(JSON.parse(calls[0].options.body).model, "model-khac_1.0");
  });

  test("đọc content dạng mảng và bỏ khối <think> ở đầu", async () => {
    const parts = [{ type: "text", text: "Ho khan" }, { type: "khac" }, { type: "text", text: "Sốt nhẹ" }];
    assert.equal((await run(fakeFetch(parts).impl)).text, "Ho khan\nSốt nhẹ");
    assert.equal((await run(fakeFetch("<think>\nnghĩ 1\nnghĩ 2\n</think>\n\nHo khan").impl)).text, "Ho khan");
    // Chỉ có thẻ đóng (thẻ mở nằm trong prompt) và nhiều khối <think> liền nhau
    assert.equal((await run(fakeFetch("Okay, the user wants...\n</think>\n\nHo khan").impl)).text, "Ho khan");
    assert.equal((await run(fakeFetch("<think>a</think><think>b</think>Ho khan").impl)).text, "Ho khan");
  });

  test("content rỗng, finish_reason length và <think> chưa đóng", async () => {
    assert.equal((await run(fakeFetch("").impl)).reason, "empty");
    assert.equal((await run(fakeFetch(null).impl)).reason, "empty");
    assert.equal((await run(fakeFetch("", "length").impl)).reason, "too_long");
    assert.equal((await run(fakeFetch("<think>đang nghĩ dở", "length").impl)).reason, "too_long");
    assert.deepEqual(await run(fakeFetch("Ho kh", "length").impl), { ok: true, text: "Ho kh", truncated: true });
  });

  test("lỗi HTTP 401/429/500 có reason đúng, không lộ key hay thân lỗi", async () => {
    for (const [status, reason] of [[401, "bad_key"], [429, "quota"], [500, "overloaded"]]) {
      const result = await run(async () => ({ ok: false, status, json: async () => ({ message: `bi-mat ${KEY}` }) }));
      assert.equal(result.ok, false);
      assert.equal(result.status, 502);
      assert.equal(result.reason, reason);
      assert.match(result.error, /^Dịch vụ đọc chữ viết tay:/);
      assert.equal(result.error.includes(KEY), false);
    }
  });

  test("hết giờ chờ trả timeout, mất mạng trả network", async () => {
    const hang = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        const keepAlive = setTimeout(() => reject(new Error("không bị huỷ")), 2000);
        signal.addEventListener("abort", () => {
          clearTimeout(keepAlive);
          reject(signal.reason);
        });
      });
    assert.equal((await run(hang, { timeoutMs: 5 })).reason, "timeout");
    assert.equal((await run(async () => { throw new TypeError("fetch failed"); })).reason, "network");
  });

  test("PDF trả 400 nhắc chụp ảnh và không gọi fetch", async () => {
    const { calls, impl } = fakeFetch("x");
    const result = await run(impl, { mimeType: "application/pdf" });
    assert.equal(result.status, 400);
    assert.match(result.error, PDF_MESSAGE);
    assert.equal(calls.length, 0);
  });

  test("thiếu key, URL hoặc model sai định dạng: 503 và không gọi fetch", async () => {
    const { calls, impl } = fakeFetch("x");
    const bad = [
      { FPT_LLM_API_KEY: " " },
      { FPT_LLM_URL: "http://token-api.fpt.ai/v1" },
      { FPT_LLM_URL: "https://user:pass@token-api.fpt.ai/v1" },
      { FPT_LLM_URL: "https://token-api.fpt.ai/v1?key=abc" },
      { FPT_LLM_URL: "https://token-api.fpt.ai/v1#x" },
      { FPT_LLM_URL: "https://api.openai.com/v1" },
      { FPT_LLM_URL: "https://fpt.ai.example.com/v1" },
      { FPT_LLM_URL: "khong-phai-url" },
      { FPT_LLM_MODEL: "model?key=lo" },
    ];
    for (const override of bad) {
      const result = await run(impl, { env: { ...ENV, ...override } });
      assert.equal(result.status, 503, JSON.stringify(override));
    }
    assert.equal(calls.length, 0);
  });
});

describe("T106 — chọn nhà cung cấp", () => {
  test("OCR và phiếu xét nghiệm chọn được fpt-llm", () => {
    assert.equal(resolveOcrProvider(ENV).adapter, recognizeWithFptLlm);
    for (const env of [{ OCR_PROVIDER: "fpt-llm" }, { LAB_PROVIDER: " FPT-LLM ", OCR_PROVIDER: "claude" }]) {
      const lab = resolveLabProvider(env);
      assert.equal(lab.providerName, "fpt-llm");
      assert.equal(lab.adapter, recognizeWithFptLlm);
    }
  });

  test("gộp hồ sơ chuyển sang claude, lọc triệu chứng không lỗi cấu hình", async () => {
    assert.equal(resolveMergeProvider({ OCR_PROVIDER: "fpt-llm" }).providerName, "claude");
    const result = await extractSymptoms({
      user: doctor,
      body: { caseId: "CA-001", speechText: "Tôi ho ba ngày." },
      env: { ...ENV, ANTHROPIC_API_KEY: "khoa-gia" },
      fetchImpl: async () => ({ ok: true, json: async () => ({ content: [{ type: "text", text: "[]" }] }) }),
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.provider, "claude");
  });
});

describe("T106 — luồng nghiệp vụ", () => {
  const input = { user: doctor, caseId: "CA-001", redactedConfirmed: "true", env: ENV };
  const rows = JSON.stringify([{ name: "Glucose (đói)", value: "5,6", unit: "mmol/L", reference: "3,9 - 6,4" }]);

  test("readLabSheet đọc ảnh PNG qua fpt-llm", async () => {
    const { calls, impl } = fakeFetch(rows);
    const result = await readLabSheet({ ...input, file: png(), fetchImpl: impl });
    assert.equal(result.status, 200);
    assert.equal(result.body.provider, "fpt-llm");
    assert.equal(result.body.items[0].value, "5,6");
    assert.equal("response_format" in JSON.parse(calls[0].options.body), false);
  });

  test("readLabSheet: PDF nhận câu nhắc chụp ảnh, không gọi fetch", async () => {
    const { calls, impl } = fakeFetch(rows);
    const result = await readLabSheet({ ...input, file: pdf(), fetchImpl: impl });
    assert.equal(result.status, 400);
    assert.match(result.body.error, PDF_MESSAGE);
    assert.equal(calls.length, 0);
  });

  test("readLabSheet: lỗi 429 báo đúng tên dịch vụ phiếu", async () => {
    const result = await readLabSheet({ ...input, file: png(), fetchImpl: async () => ({ ok: false, status: 429 }) });
    assert.equal(result.status, 502);
    assert.match(result.body.error, /^Dịch vụ đọc phiếu xét nghiệm: đã hết lượt/);
  });

  test("recognizeHandwriting đọc ảnh và chặn PDF", async () => {
    const { calls, impl } = fakeFetch("Ho khan 3 ngày");
    const image = await recognizeHandwriting({ ...input, file: png(), fetchImpl: impl });
    assert.equal(image.status, 200);
    assert.equal(image.body.provider, "fpt-llm");
    assert.equal(image.body.text, "Ho khan 3 ngày");
    const doc = await recognizeHandwriting({ ...input, file: pdf(), fetchImpl: impl });
    assert.equal(doc.status, 400);
    assert.match(doc.body.error, PDF_MESSAGE);
    assert.equal(calls.length, 1);
  });
});
