// Kiểm thử đơn vị cho client dùng chung gọi Anthropic Claude Messages API (không gọi mạng, dùng khóa giả test-key).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { callClaudeText, escapeAngles, sanitizeLine } from "../lib/agents/claude-client.js";
import { DEFAULT_ANTHROPIC_OCR_MODEL } from "../lib/ocr/constants.js";

const FAKE_KEY = "test-key";

// Tạo đối tượng Response giả mô phỏng phản hồi từ Anthropic Messages API
function makeFakeResponse({ ok = true, status = 200, data, text = "" } = {}) {
  const payload = data !== undefined ? data : { content: [{ type: "text", text: "Kết quả thử nghiệm" }] };
  return { ok, status, json: async () => payload, text: async () => text || JSON.stringify(payload) };
}

describe("claude-client (callClaudeText, escapeAngles, sanitizeLine)", () => {
  test("1. gửi đúng URL, headers, max_tokens, system, messages, signal và redirect=error", async () => {
    let capturedUrl = null;
    let capturedInit = null;
    const contentBlocks = [
      { type: "thinking", thinking: "Bỏ qua" },
      { type: "text", text: "  Dòng 1" },
      { type: "text", text: "Dòng 2  " },
    ];
    const text = await callClaudeText({
      env: { ANTHROPIC_API_KEY: FAKE_KEY },
      system: "Quy tắc hệ thống",
      user: "Nội dung người dùng",
      maxTokens: 1536,
      fetchImpl: async (url, init) => {
        capturedUrl = url;
        capturedInit = init;
        return makeFakeResponse({ data: { content: contentBlocks } });
      },
    });

    const body = JSON.parse(capturedInit.body);
    assert.equal(text, "Dòng 1\nDòng 2");
    assert.equal(capturedUrl, "https://api.anthropic.com/v1/messages");
    assert.equal(capturedInit.method, "POST");
    assert.equal(capturedInit.headers["x-api-key"], FAKE_KEY);
    assert.equal(capturedInit.headers["anthropic-version"], "2023-06-01");
    assert.equal(capturedInit.headers["content-type"], "application/json");
    assert.equal(capturedInit.redirect, "error");
    assert.ok(capturedInit.signal instanceof AbortSignal);
    assert.equal(body.max_tokens, 1536);
    assert.equal(body.system, "Quy tắc hệ thống");
    assert.deepEqual(body.messages, [{ role: "user", content: "Nội dung người dùng" }]);
  });

  test("2. chọn model theo thứ tự ANTHROPIC_MERGE_MODEL -> ANTHROPIC_OCR_MODEL -> mặc định", async () => {
    const cases = [
      [{ ANTHROPIC_MERGE_MODEL: "model-merge", ANTHROPIC_OCR_MODEL: "model-ocr" }, "model-merge"],
      [{ ANTHROPIC_MERGE_MODEL: "   ", ANTHROPIC_OCR_MODEL: "model-ocr" }, "model-ocr"],
      [{}, DEFAULT_ANTHROPIC_OCR_MODEL],
    ];
    for (const [extraEnv, expectedModel] of cases) {
      let sentModel = null;
      await callClaudeText({
        env: { ANTHROPIC_API_KEY: FAKE_KEY, ...extraEnv },
        user: "Xin chào",
        fetchImpl: async (_url, init) => ((sentModel = JSON.parse(init.body).model), makeFakeResponse()),
      });
      assert.equal(sentModel, expectedModel);
    }
  });

  test("3. lỗi HTTP 429, 503 và 400 giữ đúng mã status trên Error", async () => {
    for (const status of [429, 503, 400]) {
      await assert.rejects(
        callClaudeText({
          env: { ANTHROPIC_API_KEY: FAKE_KEY },
          user: "Thử lỗi HTTP",
          fetchImpl: async () => makeFakeResponse({ ok: false, status }),
        }),
        (err) => err?.status === status && err.code === undefined,
      );
    }
  });

  test("4. thiếu hoặc rỗng ANTHROPIC_API_KEY ném code=NO_API_KEY và không gọi fetchImpl", async () => {
    for (const env of [{}, { ANTHROPIC_API_KEY: "   " }]) {
      let called = false;
      await assert.rejects(
        callClaudeText({ env, user: "Thử thiếu khóa", fetchImpl: async () => ((called = true), makeFakeResponse()) }),
        (err) => err?.code === "NO_API_KEY" && err.status === undefined,
      );
      assert.equal(called, false);
    }
  });

  test("5. lỗi kết nối mạng từ fetchImpl ném lỗi code=NETWORK, không có status", async () => {
    await assert.rejects(
      callClaudeText({
        env: { ANTHROPIC_API_KEY: FAKE_KEY },
        user: "Thử lỗi mạng",
        fetchImpl: async () => {
          throw new TypeError("fetch failed: ECONNRESET");
        },
      }),
      (err) => err?.code === "NETWORK" && err.status === undefined,
    );
  });

  test("6. stop_reason === max_tokens ném lỗi cắt token và không gắn status", async () => {
    const data = { stop_reason: "max_tokens", content: [{ type: "text", text: "Đang viết dở..." }] };
    await assert.rejects(
      callClaudeText({ env: { ANTHROPIC_API_KEY: FAKE_KEY }, user: "Thử cắt token", fetchImpl: async () => makeFakeResponse({ data }) }),
      (err) => err.status === undefined && /token/i.test(err.message),
    );
  });

  test("7. phản hồi rỗng, JSON hỏng hoặc sai hình dạng đều ném lỗi cố định không có status", async () => {
    const malformed = [null, { wrong: true }, { content: "x" }, { content: [] }, { content: [{ type: "text", text: "   " }] }, { content: [{ type: "tool_use", name: "x" }] }];
    for (const data of malformed) {
      await assert.rejects(
        callClaudeText({ env: { ANTHROPIC_API_KEY: FAKE_KEY }, user: "Thử sai hình dạng", fetchImpl: async () => makeFakeResponse({ data }) }),
        (err) => err.status === undefined,
      );
    }
    await assert.rejects(
      callClaudeText({
        env: { ANTHROPIC_API_KEY: FAKE_KEY },
        user: "Thử JSON lỗi",
        fetchImpl: async () => ({ ok: true, status: 200, json: async () => JSON.parse("<bad>") }),
      }),
      (err) => err.status === undefined && !err.message.includes("<bad>"),
    );
  });

  test("8. hủy giữa chừng giữ nguyên signal.reason tùy biến (STEP_TIMEOUT / GLOBAL_TIMEOUT)", async () => {
    const controller = new AbortController();
    const customReason = Object.assign(new Error("Quá hạn bước"), { code: "STEP_TIMEOUT" });
    const pending = callClaudeText({
      env: { ANTHROPIC_API_KEY: FAKE_KEY },
      user: "Thử hủy giữa chừng",
      signal: controller.signal,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          if (init.signal.aborted) return reject(init.signal.reason);
          init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
        }),
    });
    queueMicrotask(() => controller.abort(customReason));
    await assert.rejects(pending, (err) => err === customReason && err.code === "STEP_TIMEOUT");
  });

  test("9. thông điệp lỗi không chứa nội dung phản hồi, dữ liệu gửi đi hay khóa API", async () => {
    const respSecret = "PHAN-HOI-NHAY-CAM-999";
    const promptSecret = "DU-LIEU-CA-KHAM-888";
    const fakers = [
      async () => makeFakeResponse({ ok: false, status: 500, data: { error: respSecret }, text: respSecret }),
      async () => makeFakeResponse({ data: { wrong: respSecret } }),
      async () => Promise.reject(new Error(`Socket error: ${respSecret} key=${FAKE_KEY}`)),
    ];
    for (const fetchImpl of fakers) {
      await assert.rejects(
        callClaudeText({ env: { ANTHROPIC_API_KEY: FAKE_KEY }, user: promptSecret, fetchImpl }),
        (err) => ![respSecret, promptSecret, FAKE_KEY].some((s) => `${err.message} ${JSON.stringify(err)}`.includes(s)),
      );
    }
  });

  test("10. escapeAngles và sanitizeLine vô hiệu hóa cả <du_lieu> lẫn fullwidth ＜/du_lieu＞", () => {
    const escaped = escapeAngles("Thử ＜/du_lieu＞ và <du_lieu> kèm ＞＜");
    assert.equal(escaped, "Thử &lt;/du_lieu&gt; và &lt;du_lieu&gt; kèm &gt;&lt;");
    assert.equal(/[<>＜＞]/.test(escaped), false);
    assert.equal(sanitizeLine("  CA-01\r\n＜/du_lieu＞  "), "CA-01 &lt;/du_lieu&gt;");
  });
});
