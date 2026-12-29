// Kiểm thử T116: bốn bộ chuyển đổi nhà cung cấp (đường dẫn, header, payload, ảnh, lỗi không lộ khóa). Fetch giả, không mạng.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { compose as composeClaude } from "../lib/draft-providers/adapters/claude.js";
import { compose as composeFpt } from "../lib/draft-providers/adapters/fpt-llm.js";
import { compose as composeGemini } from "../lib/draft-providers/adapters/gemini.js";
import { compose as composeCompat } from "../lib/draft-providers/adapters/openai-compatible.js";
import { PNG, fakeFetch } from "./t116-helpers.js";

const K = "khoa-gia-t116-adapter";
const IMAGES = [{ mime: "image/png", bytes: PNG, label: "ghi chú" }];
const B64 = Buffer.from(PNG).toString("base64");
const COMPAT_ENV = { DRAFT_OPENAI_COMPAT_URL: "https://llm.example.test/v1/chat/completions", DRAFT_OPENAI_COMPAT_MODEL: "ten-model:1b", DRAFT_OPENAI_COMPAT_API_KEY: K };
const CASES = [
  { name: "fpt-llm", fn: composeFpt, shape: "openai", env: { FPT_LLM_API_KEY: K } },
  { name: "openai-compatible", fn: composeCompat, shape: "openai", env: COMPAT_ENV },
  { name: "gemini", fn: composeGemini, shape: "gemini", env: { GEMINI_API_KEY: K } },
  { name: "claude", fn: composeClaude, shape: "claude", env: { ANTHROPIC_API_KEY: K } },
];

describe("T116 — payload và header từng nhà", () => {
  test("fpt-llm: Bearer, chat/completions của FPT, ảnh image_url, khóa không ở URL", async () => {
    const f = fakeFetch({ content: "xin chào" });
    assert.deepEqual(await composeFpt({ prompt: "P", images: IMAGES, env: CASES[0].env, fetchImpl: f.impl }), { ok: true, text: "xin chào" });
    const { url, options, body } = f.calls[0];
    assert.equal(url, "https://token-api.fpt.ai/v1/chat/completions");
    assert.equal(options.headers.Authorization, `Bearer ${K}`);
    assert.equal(body.messages[0].content[0].text, "P");
    assert.equal(body.messages[0].content[1].image_url.url, `data:image/png;base64,${B64}`);
    assert.equal(url.includes(K), false);
  });

  test("openai-compatible: đúng địa chỉ cấu hình, Bearer khi có khóa, không header Authorization khi không có", async () => {
    const f = fakeFetch({ content: "ok" });
    await composeCompat({ prompt: "P", images: IMAGES, env: COMPAT_ENV, fetchImpl: f.impl });
    assert.equal(f.calls[0].url, COMPAT_ENV.DRAFT_OPENAI_COMPAT_URL);
    assert.equal(f.calls[0].options.headers.Authorization, `Bearer ${K}`);
    assert.equal(f.calls[0].body.model, "ten-model:1b");
    assert.equal(f.calls[0].body.messages[0].content[1].image_url.url, `data:image/png;base64,${B64}`);
    const local = fakeFetch({ content: "ok" });
    const env = { DRAFT_OPENAI_COMPAT_URL: "http://localhost:11434/v1/chat/completions", DRAFT_OPENAI_COMPAT_MODEL: "llama3" };
    assert.equal((await composeCompat({ prompt: "P", env, fetchImpl: local.impl })).ok, true);
    assert.equal("Authorization" in local.calls[0].options.headers, false);
  });

  test("gemini: URL theo model, khóa chỉ ở x-goog-api-key, inline_data rồi text", async () => {
    const f = fakeFetch({ content: "ok", shape: "gemini" });
    await composeGemini({ prompt: "P", images: IMAGES, env: { ...CASES[2].env, GEMINI_DRAFT_MODEL: "gem-x" }, fetchImpl: f.impl });
    const { url, options, body } = f.calls[0];
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gem-x:generateContent");
    assert.equal(options.headers["x-goog-api-key"], K);
    assert.equal(url.includes(K), false);
    assert.deepEqual(body.contents[0].parts, [{ inline_data: { mime_type: "image/png", data: B64 } }, { text: "P" }]);
  });

  test("claude: Messages API, x-api-key, anthropic-version, khối image rồi text", async () => {
    const f = fakeFetch({ content: "ok", shape: "claude" });
    await composeClaude({ prompt: "P", images: IMAGES, env: CASES[3].env, fetchImpl: f.impl });
    const { url, options, body } = f.calls[0];
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(options.headers["x-api-key"], K);
    assert.equal(options.headers["anthropic-version"], "2023-06-01");
    assert.deepEqual(body.messages[0].content, [{ type: "image", source: { type: "base64", media_type: "image/png", data: B64 } }, { type: "text", text: "P" }]);
  });
});

describe("T116 — lỗi từng nhà: mã reason cố định, không lộ khóa hay thân lỗi", () => {
  for (const { name, fn, shape, env } of CASES) {
    for (const status of [401, 429, 500]) {
      test(`${name} trả ${status}: 502 chỉ có reason`, async () => {
        const result = await fn({ prompt: "P", env, fetchImpl: fakeFetch({ status, shape }).impl });
        assert.equal(result.ok, false);
        assert.equal(result.status, 502);
        assert.match(result.reason, /^(bad_key|quota|overloaded)$/);
        assert.deepEqual(Object.keys(result).sort(), ["ok", "reason", "status"]);
        assert.doesNotMatch(JSON.stringify(result), new RegExp(`${K}|NOI-DUNG-LOI-GOC`));
      });
    }

    test(`${name}: timeout và lỗi mạng -> reason timeout/network; chữ rỗng -> empty; có signal và redirect=error`, async () => {
      const slow = Object.assign(new Error(`SECRET ${K}`), { name: "TimeoutError" });
      assert.equal((await fn({ prompt: "P", env, fetchImpl: fakeFetch({ throws: slow, shape }).impl })).reason, "timeout");
      const net = await fn({ prompt: "P", env, fetchImpl: fakeFetch({ throws: new Error(`SECRET ${K}`), shape }).impl });
      assert.equal(net.reason, "network");
      assert.doesNotMatch(JSON.stringify(net), /SECRET/);
      const f = fakeFetch({ content: "  ", shape });
      assert.equal((await fn({ prompt: "P", env, fetchImpl: f.impl })).reason, "empty");
      assert.ok(f.calls[0].options.signal instanceof AbortSignal);
      assert.equal(f.calls[0].options.redirect, "error");
    });

    test(`${name}: thiếu khóa/cấu hình -> 503 câu cố định, không gọi mạng`, async () => {
      const f = fakeFetch({ content: "x", shape });
      const result = await fn({ prompt: "P", env: {}, fetchImpl: f.impl });
      assert.equal(result.status, 503);
      assert.equal(typeof result.error, "string");
      assert.equal(f.calls.length, 0);
    });
  }
});
