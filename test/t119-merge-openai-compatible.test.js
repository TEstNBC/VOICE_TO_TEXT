// T119: gộp hồ sơ và lọc triệu chứng dùng nhà openai-compatible (fetch giả, không gọi mạng, chỉ dữ liệu giả).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { mergeCaseRecord } from "../lib/merge/merge-service.js";
import { generateMergeWithOpenAiCompat } from "../lib/merge/providers-openai-compatible.js";
import { resolveMergeProvider } from "../lib/merge/providers.js";
import { extractSymptoms } from "../lib/symptoms/symptom-service.js";

const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const KEY = "KHOA-GIA-MERGE-119";
const URL_OK = "https://ai.example.test/v1/chat/completions";
const ENV = { DEMO_MODE: "false", MERGE_PROVIDER: "openai-compatible", OPENAI_COMPAT_URL: URL_OK, OPENAI_COMPAT_MODEL: "model-chung", OPENAI_COMPAT_API_KEY: KEY };
const reply = (content, finish_reason = "stop") => ({ ok: true, json: async () => ({ choices: [{ message: { content }, finish_reason }] }) });
const body = { caseId: "CA-001", speechText: "Ho khan 3 ngày." };

describe("T119 chọn nhà gộp hồ sơ", () => {
  test("MERGE_PROVIDER=openai-compatible chọn đúng nhà này", () => {
    const r = resolveMergeProvider({ MERGE_PROVIDER: " OpenAI-Compatible " });
    assert.equal(r.ok, true);
    assert.equal(r.providerName, "openai-compatible");
    assert.equal(r.adapter, generateMergeWithOpenAiCompat);
  });
  test("MERGE_PROVIDER trống: theo OCR_PROVIDER=openai-compatible; fpt/fpt-llm vẫn claude", () => {
    assert.equal(resolveMergeProvider({ OCR_PROVIDER: "openai-compatible" }).providerName, "openai-compatible");
    assert.equal(resolveMergeProvider({ OCR_PROVIDER: "fpt" }).providerName, "claude");
    assert.equal(resolveMergeProvider({ OCR_PROVIDER: "fpt-llm" }).providerName, "claude");
    assert.equal(resolveMergeProvider({}).providerName, "claude");
    assert.equal(resolveMergeProvider({ MERGE_PROVIDER: "gemini" }).providerName, "gemini");
  });
  test("tên lạ bị 503", () => {
    assert.equal(resolveMergeProvider({ MERGE_PROVIDER: "openai" }).status, 503);
    assert.equal(resolveMergeProvider({ OCR_PROVIDER: "openai-compat" }).status, 503);
  });
});

describe("T119 adapter gộp hồ sơ", () => {
  test("gửi Bearer, prompt hệ thống + dữ liệu, redirect:error, đúng model/scope merge", async () => {
    let seen;
    const env = { ...ENV, OCR_OPENAI_COMPAT_MODEL: "model-ocr", MERGE_OPENAI_COMPAT_MODEL: "model-merge" };
    const r = await generateMergeWithOpenAiCompat({ userPrompt: "DU-LIEU-X", systemPrompt: "HE-THONG-Y", env, fetchImpl: async (url, opts) => { seen = { url, opts }; return reply("- ý [Nguồn: ghi âm]"); } });
    assert.deepEqual(r, { ok: true, text: "- ý [Nguồn: ghi âm]" });
    assert.equal(seen.url, URL_OK);
    assert.equal(seen.opts.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(seen.opts.redirect, "error");
    const payload = JSON.parse(seen.opts.body);
    assert.equal(payload.model, "model-merge");
    assert.deepEqual(payload.messages[0], { role: "system", content: "HE-THONG-Y" });
    assert.equal(payload.messages[1].role, "user");
    assert.ok(payload.messages[1].content[0].text.includes("DU-LIEU-X"));
    assert.equal(payload.messages[1].content[0].text.includes("HE-THONG-Y"), false);
    assert.equal(seen.opts.body.includes(KEY), false);
  });
  test("không khóa thì không gửi header Authorization", async () => {
    let headers;
    const { OPENAI_COMPAT_API_KEY, ...noKey } = ENV;
    await generateMergeWithOpenAiCompat({ userPrompt: "u", env: noKey, fetchImpl: async (_u, o) => { headers = o.headers; return reply("x"); } });
    assert.equal("Authorization" in headers, false);
  });
  test("thiếu cấu hình: 503 câu cố định, không lộ tên biến, không gọi mạng", async () => {
    let called = false;
    const r = await generateMergeWithOpenAiCompat({ userPrompt: "u", env: { OPENAI_COMPAT_API_KEY: KEY }, fetchImpl: async () => { called = true; } });
    assert.equal(r.status, 503);
    assert.equal(called, false);
    assert.doesNotMatch(JSON.stringify(r), /OPENAI|COMPAT|_URL|_MODEL|KHOA-GIA/);
  });
  test("lỗi upstream 502: không lộ khóa, địa chỉ, thân lỗi", async () => {
    const leak = { error: { message: `sai khóa ${KEY} tại ${URL_OK}` } };
    for (const status of [401, 429, 500]) {
      const r = await generateMergeWithOpenAiCompat({ userPrompt: "u", env: ENV, fetchImpl: async () => ({ ok: false, status, json: async () => leak }) });
      assert.equal(r.status, 502);
      assert.doesNotMatch(JSON.stringify(r), /KHOA-GIA|ai\.example|sai khóa/);
    }
    const net = await generateMergeWithOpenAiCompat({ userPrompt: "u", env: ENV, fetchImpl: async () => { throw new Error(`lỗi ${KEY}`); } });
    assert.equal(net.status, 502);
    assert.doesNotMatch(JSON.stringify(net), /KHOA-GIA/);
  });
  test("kết quả bị cắt dở (finish_reason=length) không được nhận: too_long", async () => {
    const r = await generateMergeWithOpenAiCompat({ userPrompt: "u", env: ENV, fetchImpl: async () => reply("- dở dang", "length") });
    assert.equal(r.ok, false);
    assert.equal(r.status, 502);
    assert.equal(r.reason, "too_long");
  });
});

describe("T119 mergeCaseRecord và lọc triệu chứng với nhà này", () => {
  test("gộp hồ sơ live: tóm tắt đúng, provider openai-compatible", async () => {
    const res = await mergeCaseRecord({ user: doctor1, body, env: ENV, fetchImpl: async () => reply("- Ho khan 3 ngày. [Nguồn: ghi âm]") });
    assert.equal(res.status, 200);
    assert.equal(res.body.provider, "openai-compatible");
    assert.ok(res.body.draft.includes("Ho khan 3 ngày. [Nguồn: ghi âm]"));
  });
  test("hậu kiểm nguồn vẫn chạy: dòng không nhãn nguồn bị loại -> 422", async () => {
    const res = await mergeCaseRecord({ user: doctor1, body, env: ENV, fetchImpl: async () => reply("- Ho khan 3 ngày.") });
    assert.equal(res.status, 422);
  });
  test("lỗi 502/503/truncated qua mergeCaseRecord không lộ khóa hay thân lỗi", async () => {
    const bad = await mergeCaseRecord({ user: doctor1, body, env: ENV, fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ m: KEY }) }) });
    assert.equal(bad.status, 502);
    const none = await mergeCaseRecord({ user: doctor1, body, env: { DEMO_MODE: "false", MERGE_PROVIDER: "openai-compatible" }, fetchImpl: async () => { throw new Error("không gọi"); } });
    assert.equal(none.status, 503);
    const cut = await mergeCaseRecord({ user: doctor1, body, env: ENV, fetchImpl: async () => reply("- Ho khan 3 ngày. [Nguồn: ghi âm]", "length") });
    assert.equal(cut.status, 502);
    for (const r of [bad, none, cut]) assert.doesNotMatch(JSON.stringify(r), /KHOA-GIA|OPENAI_COMPAT|ai\.example/);
  });
  test("lọc triệu chứng chạy được (theo MERGE_PROVIDER và theo OCR_PROVIDER)", async () => {
    const aiText = JSON.stringify([{ text: "Ho 3 ngày", quote: "Tôi ho ba ngày", certain: true }]);
    const sb = { caseId: "CA-001", speechText: "Tôi ho ba ngày." };
    let payload;
    const viaMerge = await extractSymptoms({ user: doctor1, body: sb, env: ENV, fetchImpl: async (_u, o) => { payload = o.body; return reply(aiText); } });
    assert.equal(viaMerge.status, 200);
    assert.equal(viaMerge.body.provider, "openai-compatible");
    assert.deepEqual(viaMerge.body.items, [{ text: "Ho 3 ngày", quote: "Tôi ho ba ngày", certain: true }]);
    assert.ok(JSON.parse(payload).messages[1].content[0].text.includes("<du_lieu>"));
    const { MERGE_PROVIDER, ...rest } = ENV;
    const viaOcr = await extractSymptoms({ user: doctor1, body: sb, env: { ...rest, OCR_PROVIDER: "openai-compatible" }, fetchImpl: async () => reply(aiText) });
    assert.equal(viaOcr.body.provider, "openai-compatible");
    const cut = await extractSymptoms({ user: doctor1, body: sb, env: ENV, fetchImpl: async () => reply(aiText, "length") });
    assert.equal(cut.status, 502);
  });
});
