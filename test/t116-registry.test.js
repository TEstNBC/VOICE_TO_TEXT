// Kiểm thử T116: sổ đăng ký nhà cung cấp, bảo vệ địa chỉ/nhãn, và luồng soạn nháp qua từng nhà. Fetch giả, không mạng.
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseCompatEndpoint, sanitizeLabel } from "../lib/draft-providers/adapters/openai-compatible.js";
import { resetDraftLimitsForTest } from "../lib/draft-providers/draft-limits.js";
import { handleDraftRequest } from "../lib/draft-providers/draft-request.js";
import { composeDraftWithProvider } from "../lib/draft-providers/draft-service.js";
import { DRAFT_PROVIDER_NAMES, listAvailableDraftProviders, parseEnabledDraftProviders, resolveDraftProvider } from "../lib/draft-providers/index.js";
import { DOCTOR1 } from "./mcp-helpers.js";
import { GOOD_LINE, draftWith, fakeFetch, jsonReply, makeStores, transcriptRow } from "./t116-helpers.js";

const FULL = {
  FPT_LLM_API_KEY: "k1", GEMINI_API_KEY: "k2", ANTHROPIC_API_KEY: "k3",
  DRAFT_OPENAI_COMPAT_URL: "https://llm.example.test/v1/chat/completions", DRAFT_OPENAI_COMPAT_MODEL: "m1",
};
const on = (list, extra = {}) => ({ ...FULL, DRAFT_PROVIDERS: list, ...extra });
const run = (provider, env, fetchImpl) =>
  composeDraftWithProvider({ user: DOCTOR1, caseId: "CA-001", provider, env, fetchImpl, ...makeStores([transcriptRow()]) });

describe("T116 — sổ đăng ký", () => {
  test("DRAFT_PROVIDERS: mặc định rỗng = tắt hết; tên lạ/trùng bị bỏ; thứ tự theo env", () => {
    assert.deepEqual(DRAFT_PROVIDER_NAMES, ["fpt-llm", "openai-compatible", "gemini", "claude"]);
    assert.deepEqual(parseEnabledDraftProviders({}), []);
    assert.deepEqual(parseEnabledDraftProviders({ DRAFT_PROVIDERS: " Gemini , lạ,, fpt-llm,gemini,__proto__,constructor " }), ["gemini", "fpt-llm"]);
    assert.deepEqual(listAvailableDraftProviders(FULL), []);
  });

  test("FPT_DRAFT_ENABLED=true (cũ) vẫn bật fpt-llm, không trùng khi đã liệt kê", () => {
    assert.deepEqual(parseEnabledDraftProviders({ FPT_DRAFT_ENABLED: " TRUE " }), ["fpt-llm"]);
    assert.deepEqual(parseEnabledDraftProviders({ FPT_DRAFT_ENABLED: "true", DRAFT_PROVIDERS: "fpt-llm" }), ["fpt-llm"]);
    assert.deepEqual(parseEnabledDraftProviders({ FPT_DRAFT_ENABLED: "false" }), []);
  });

  test("listAvailableDraftProviders: chỉ { name, label }, thiếu khóa/cấu hình thì không hiện, không lộ khóa/địa chỉ/model", () => {
    const list = listAvailableDraftProviders(on("fpt-llm,openai-compatible,gemini,claude"));
    assert.deepEqual(list, [
      { name: "fpt-llm", label: "FPT AI" }, { name: "openai-compatible", label: "Máy chủ tương thích OpenAI" },
      { name: "gemini", label: "Google Gemini" }, { name: "claude", label: "Claude (API)" },
    ]);
    assert.doesNotMatch(JSON.stringify(list), /k1|k2|k3|example\.test|"m1"/);
    const partial = listAvailableDraftProviders({ DRAFT_PROVIDERS: "fpt-llm,openai-compatible,gemini,claude", GEMINI_API_KEY: "k" });
    assert.deepEqual(partial.map((p) => p.name), ["gemini"]);
  });

  test("resolveDraftProvider: tên lạ/chưa bật 400 cùng một câu; bật mà thiếu cấu hình 503; ok có compose", () => {
    for (const name of ["lạ", undefined, 7, "claude", "constructor"]) {
      const r = resolveDraftProvider(name, on("gemini"));
      assert.deepEqual([r.ok, r.status], [false, 400], String(name));
    }
    assert.equal(resolveDraftProvider("claude", on("gemini")).error, resolveDraftProvider("lạ", on("gemini")).error);
    assert.equal(resolveDraftProvider("gemini", { DRAFT_PROVIDERS: "gemini" }).status, 503);
    const ok = resolveDraftProvider("gemini", on("gemini"));
    assert.deepEqual([ok.ok, ok.name, ok.label, typeof ok.compose], [true, "gemini", "Google Gemini", "function"]);
  });

  test("openai-compatible: https; http chỉ loopback; cấm tài khoản, hash, query, giao thức lạ", () => {
    const good = ["https://llm.example.test/v1/chat/completions", "http://localhost:11434/v1/chat/completions", "http://127.0.0.1:8000/v1/chat/completions", "http://[::1]:8000/v1/chat/completions"];
    for (const url of good) assert.equal(parseCompatEndpoint(url), url, url);
    const bad = ["http://llm.example.test/v1/chat/completions", "http://localhost.evil.test/v1", "http://10.0.0.5/v1", "https://u:p@llm.example.test/v1", "https://u@llm.example.test/v1",
      "https://llm.example.test/v1?key=abc", "https://llm.example.test/v1?", "https://llm.example.test/v1#x", "https://llm.example.test/v1#", "ftp://llm.example.test/v1", "javascript:alert(1)", "", "khong-phai-url", null];
    for (const url of bad) assert.equal(parseCompatEndpoint(url), null, String(url));
    assert.equal(resolveDraftProvider("openai-compatible", on("openai-compatible", { DRAFT_OPENAI_COMPAT_URL: "http://llm.example.test/v1" })).status, 503);
    assert.equal(resolveDraftProvider("openai-compatible", on("openai-compatible", { DRAFT_OPENAI_COMPAT_MODEL: "sai model!" })).status, 503);
    assert.equal(resolveDraftProvider("openai-compatible", on("openai-compatible", { DRAFT_OPENAI_COMPAT_MODEL: "" })).status, 503);
  });

  test("nhãn tùy chỉnh được làm sạch: bỏ ký tự lạ, tối đa 30, rỗng thì mặc định", () => {
    assert.equal(sanitizeLabel("Phòng khám <b>AI</b> & \"lab\"\n#1"), "Phòng khám bAIb lab1");
    assert.equal(sanitizeLabel("x".repeat(80)).length, 30);
    assert.equal(sanitizeLabel("Máy (nội bộ)_v1.2-a"), "Máy (nội bộ)_v1.2-a");
    for (const empty of ["", "   ", "<>!@#", null, 5]) assert.equal(sanitizeLabel(empty), "Máy chủ tương thích OpenAI");
    const [first] = listAvailableDraftProviders(on("openai-compatible", { DRAFT_OPENAI_COMPAT_LABEL: "Nội bộ <script>x</script>" }));
    assert.equal(first.label, "Nội bộ scriptxscript");
  });
});

describe("T116 — luồng soạn nháp qua từng nhà", () => {
  beforeEach(() => resetDraftLimitsForTest());
  const reply = jsonReply(draftWith(GOOD_LINE));

  for (const [provider, shape, label] of [["openai-compatible", "openai", "Máy chủ tương thích OpenAI"], ["gemini", "gemini", "Google Gemini"], ["claude", "claude", "Claude (API)"]]) {
    test(`${provider}: 200, nhãn trong kết quả và trong canh_bao`, async () => {
      const f = fakeFetch({ content: reply, shape });
      const stores = makeStores([transcriptRow()]);
      const result = await composeDraftWithProvider({ user: DOCTOR1, caseId: "CA-001", provider, env: on(provider), fetchImpl: f.impl, ...stores });
      assert.deepEqual(result, { status: 200, body: { ok: true, provider, label, removedCount: 0, link: "/?ca=CA-001&tab=claude" } });
      assert.equal(stores.draftStore.saved[0].payload.canhBao[0], `Bản nháp do ${label} soạn thử; bác sĩ rà soát kỹ.`);
      assert.equal(f.calls.length, 1);
    });
  }

  test("nhà không được liệt kê (kể cả claude có khóa) không bao giờ gọi mạng; gọi thẳng nhà thiếu cấu hình: 503 không gọi mạng", async () => {
    const f = fakeFetch({ content: reply, shape: "claude" });
    assert.equal((await run("claude", on("gemini"), f.impl)).status, 400);
    assert.equal((await run("claude", { ...FULL, DRAFT_PROVIDERS: "" }, f.impl)).status, 400);
    assert.equal((await run("claude", { DRAFT_PROVIDERS: "claude" }, f.impl)).status, 503);
    assert.equal(f.calls.length, 0);
  });

  test("lỗi nhà trả câu có nhãn, không lộ khóa; lượt dùng chung giữa các nhà (một lượt/(bác sĩ, ca))", async () => {
    const bad = await run("gemini", on("gemini"), fakeFetch({ status: 401, shape: "gemini" }).impl);
    assert.equal(bad.status, 502);
    assert.match(bad.body.error, /^Dịch vụ soạn nháp Google Gemini: /);
    assert.doesNotMatch(JSON.stringify(bad), /k2/);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const slow = async () => { await gate; return { ok: true, json: async () => ({ choices: [{ message: { content: reply } }] }) }; };
    const stores = makeStores([transcriptRow()]);
    const first = composeDraftWithProvider({ user: DOCTOR1, caseId: "CA-001", provider: "fpt-llm", env: on("fpt-llm,gemini"), fetchImpl: slow, ...stores });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const other = await composeDraftWithProvider({ user: DOCTOR1, caseId: "CA-001", provider: "gemini", env: on("fpt-llm,gemini"), fetchImpl: fakeFetch({ shape: "gemini" }).impl, ...stores });
    assert.equal(other.status, 429);
    release();
    assert.equal((await first).status, 200);
  });
});

describe("T116 — /api/nhap-fpt tương thích (provider cố định)", () => {
  beforeEach(() => resetDraftLimitsForTest());
  const post = (body, over = {}) =>
    handleDraftRequest(new Request("http://localhost:3000/api/nhap-fpt", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000", "sec-fetch-site": "same-origin" },
      body: JSON.stringify(body),
    }), { getUser: async () => DOCTOR1, ...makeStores([transcriptRow()]), env: on("fpt-llm,gemini"), fixedProvider: "fpt-llm", fetchImpl: fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) }).impl, ...over });

  test("dùng fpt-llm kể cả khi body ghi provider khác; không có fpt-llm thì 400", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const res = await post({ caseId: "CA-001", provider: "gemini" }, { fetchImpl: f.impl });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).provider, "fpt-llm");
    assert.match(f.calls[0].url, /token-api\.fpt\.ai/);
    assert.equal((await post({ caseId: "CA-001" }, { env: on("gemini") })).status, 400);
  });
});
