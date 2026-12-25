// Kiểm thử phân loại lỗi AI ngoài (T63): đủ bảng mã lỗi, 3 dịch vụ (đọc chữ, phiếu, gộp), chống rò rỉ bí mật và cấu hình Gemini 3.8 Flash.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  classifyUpstreamException,
  classifyUpstreamResponse,
  describeUpstreamError,
} from "../lib/ai/upstream-error.js";
import {
  DEFAULT_GEMINI_OCR_MODEL,
  GEMINI_THINKING_HEADROOM,
  OCR_MAX_TOKENS,
} from "../lib/ocr/constants.js";
import { MERGE_MAX_TOKENS, MERGE_TIMEOUT_MS } from "../lib/merge/constants.js";
import { recognizeHandwriting } from "../lib/ocr/ocr-service.js";
import { readLabSheet } from "../lib/labs/lab-service.js";
import { mergeCaseRecord } from "../lib/merge/merge-service.js";
import { generateMergeWithGemini } from "../lib/merge/providers.js";

const VALID_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const doctor = { id: "user_bacsi1_demo", role: "doctor" };
const makePng = () => new Blob([VALID_PNG], { type: "image/png" });
const jsonRes = (status, data) => ({ ok: false, status, json: async () => data });
const nonJsonRes = (status) => ({ ok: false, status, json: async () => { throw new SyntaxError("not json"); } });

describe("classifyUpstreamResponse & classifyUpstreamException & describeUpstreamError", () => {
  test("phân loại đủ mọi dòng trong bảng lỗi HTTP và thân JSON", async () => {
    assert.equal(await classifyUpstreamResponse(jsonRes(401, { error: "unauthorized" })), "bad_key");
    assert.equal(await classifyUpstreamResponse(jsonRes(403, { error: "forbidden" })), "bad_key");
    assert.equal(await classifyUpstreamResponse(jsonRes(400, { error: { details: [{ reason: "API_KEY_INVALID" }] } })), "bad_key");

    assert.equal(await classifyUpstreamResponse(jsonRes(402, {})), "billing");
    assert.equal(await classifyUpstreamResponse(jsonRes(400, { error: { status: "FAILED_PRECONDITION" } })), "billing");
    assert.equal(await classifyUpstreamResponse(jsonRes(403, { error: { details: [{ reason: "FREE_TIER_VERIFICATION_REQUIRED" }] } })), "billing");
    assert.equal(await classifyUpstreamResponse(jsonRes(400, { error: { message: "Your credit balance is too low" } })), "billing");

    assert.equal(await classifyUpstreamResponse(jsonRes(404, { error: "not found" })), "bad_model");
    assert.equal(await classifyUpstreamResponse(jsonRes(429, { error: "rate limit" })), "quota");
    for (const code of [500, 502, 503, 504, 529]) {
      assert.equal(await classifyUpstreamResponse(jsonRes(code, {})), "overloaded", `HTTP ${code}`);
    }
    for (const code of [400, 413, 415]) {
      assert.equal(await classifyUpstreamResponse(jsonRes(code, { error: "invalid" })), "bad_request", `HTTP ${code}`);
    }
    assert.equal(await classifyUpstreamResponse(jsonRes(418, {})), "unknown");
  });

  test("xử lý thân lỗi không phải JSON và response là undefined", async () => {
    assert.equal(await classifyUpstreamResponse(nonJsonRes(403)), "bad_key");
    assert.equal(await classifyUpstreamResponse(nonJsonRes(429)), "quota");
    assert.equal(await classifyUpstreamResponse(nonJsonRes(503)), "overloaded");
    assert.equal(await classifyUpstreamResponse(nonJsonRes(400)), "bad_request");
    assert.equal(await classifyUpstreamResponse(undefined), "unknown");
    assert.equal(await classifyUpstreamResponse(null), "unknown");
  });

  test("phân loại ngoại lệ timeout và network", () => {
    const timeoutErr = new Error("timed out");
    timeoutErr.name = "TimeoutError";
    const abortErr = new Error("aborted");
    abortErr.name = "AbortError";
    assert.equal(classifyUpstreamException(timeoutErr), "timeout");
    assert.equal(classifyUpstreamException(abortErr), "timeout");
    assert.equal(classifyUpstreamException(new TypeError("fetch failed")), "network");
    assert.equal(classifyUpstreamException(null), "network");
    assert.equal(classifyUpstreamException(new SyntaxError("Unexpected token")), "unknown");
  });

  test("describeUpstreamError luôn bắt đầu bằng tên dịch vụ và giữ câu cũ cho unknown", () => {
    const svc = "Dịch vụ đọc phiếu xét nghiệm";
    for (const reason of ["bad_key", "billing", "bad_model", "quota", "overloaded", "bad_request", "timeout", "network", "empty", "too_long"]) {
      const msg = describeUpstreamError(svc, reason);
      assert.ok(msg.startsWith(svc), `reason=${reason}: ${msg}`);
      assert.ok(!msg.includes("tạm thời không phản hồi hợp lệ"), `reason=${reason}`);
    }
    assert.equal(describeUpstreamError(svc, "unknown"), `${svc} tạm thời không phản hồi hợp lệ.`);
    assert.equal(describeUpstreamError(svc, undefined), `${svc} tạm thời không phản hồi hợp lệ.`);
    assert.equal(describeUpstreamError(svc, "ma_la"), `${svc} tạm thời không phản hồi hợp lệ.`);
  });
});

describe("T63 tích hợp trên cả 3 dịch vụ (đọc chữ, phiếu, gộp) và chống rò rỉ", () => {
  const secretToken = "KHOA-GIA-123";
  const clinicalNote = "Đau ngực trái lan vai 2 giờ";

  test("đọc chữ viết tay (Gemini & Claude): báo đúng lý do, không lộ khóa hay nội dung khám", async () => {
    const res404 = await recognizeHandwriting({
      user: doctor, caseId: "CA-001", file: makePng(), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", OCR_PROVIDER: "gemini", GEMINI_API_KEY: secretToken },
      fetchImpl: async () => jsonRes(404, { error: { message: `${secretToken} ${clinicalNote}` } }),
    });
    assert.equal(res404.status, 502);
    assert.match(res404.body.error, /^Dịch vụ đọc chữ viết tay:.*model/);
    const raw404 = JSON.stringify(res404);
    assert.equal(raw404.includes(secretToken), false);
    assert.equal(raw404.includes(clinicalNote), false);

    const resEmpty = await recognizeHandwriting({
      user: doctor, caseId: "CA-001", file: makePng(), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", OCR_PROVIDER: "claude", ANTHROPIC_API_KEY: secretToken },
      fetchImpl: async () => ({ ok: true, json: async () => ({ content: [] }) }),
    });
    assert.equal(resEmpty.status, 502);
    assert.match(resEmpty.body.error, /^Dịch vụ đọc chữ viết tay:.*không trả về nội dung/);
  });

  test("đọc phiếu xét nghiệm: đổi sang describeUpstreamError, chuyển too_long và giữ 503 thiếu khóa", async () => {
    const res503 = await readLabSheet({
      user: doctor, caseId: "CA-001", file: makePng(), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", LAB_PROVIDER: "gemini", GEMINI_API_KEY: "" },
    });
    assert.equal(res503.status, 503);

    const res429 = await readLabSheet({
      user: doctor, caseId: "CA-001", file: makePng(), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", LAB_PROVIDER: "gemini", GEMINI_API_KEY: secretToken },
      fetchImpl: async () => jsonRes(429, { error: { message: `${secretToken} ${clinicalNote}` } }),
    });
    assert.equal(res429.status, 502);
    assert.match(res429.body.error, /^Dịch vụ đọc phiếu xét nghiệm:.*hết lượt/);
    assert.equal(JSON.stringify(res429).includes(secretToken), false);
    assert.equal(JSON.stringify(res429).includes(clinicalNote), false);

    const resTooLong = await readLabSheet({
      user: doctor, caseId: "CA-001", file: makePng(), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", LAB_PROVIDER: "gemini", GEMINI_API_KEY: secretToken },
      fetchImpl: async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [] }, finishReason: "MAX_TOKENS" }] }) }),
    });
    assert.equal(resTooLong.status, 502);
    assert.match(resTooLong.body.error, /^Dịch vụ đọc phiếu xét nghiệm:.*quá dài vượt giới hạn/);

    // Bảng đọc dở (kể cả khi phần có được vẫn là JSON hợp lệ) không được đưa cho bác sĩ như bảng đủ
    const resCut = await readLabSheet({
      user: doctor, caseId: "CA-001", file: makePng(), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", LAB_PROVIDER: "gemini", GEMINI_API_KEY: secretToken },
      fetchImpl: async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '[{"name":"Glucose","value":"5.2"}]' }] }, finishReason: "MAX_TOKENS" }] }) }),
    });
    assert.equal(resCut.status, 502);
    assert.match(resCut.body.error, /quá dài vượt giới hạn/);
  });

  test("gộp hồ sơ (Claude & Gemini): báo lỗi timeout/billing, không lộ bí mật và chặn bản nháp bị cắt", async () => {
    const resBilling = await mergeCaseRecord({
      user: doctor,
      body: { caseId: "CA-001", doctorNote: clinicalNote },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "claude", ANTHROPIC_API_KEY: secretToken },
      fetchImpl: async () => jsonRes(400, { error: { message: `Your credit balance is too low ${secretToken} ${clinicalNote}` } }),
    });
    assert.equal(resBilling.status, 502);
    assert.match(resBilling.body.error, /^Dịch vụ gộp hồ sơ:.*gói cước/);
    assert.equal(JSON.stringify(resBilling).includes(secretToken), false);
    assert.equal(JSON.stringify(resBilling).includes(clinicalNote), false);

    const resTimeout = await mergeCaseRecord({
      user: doctor,
      body: { caseId: "CA-001", doctorNote: clinicalNote },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "gemini", GEMINI_API_KEY: secretToken },
      fetchImpl: async () => {
        const err = new Error(`aborted ${secretToken}`);
        err.name = "TimeoutError";
        throw err;
      },
    });
    assert.equal(resTimeout.status, 502);
    assert.match(resTimeout.body.error, /^Dịch vụ gộp hồ sơ:.*quá lâu/);
    assert.equal(JSON.stringify(resTimeout).includes(secretToken), false);

    // Gemini gộp mà finishReason === MAX_TOKENS phải trả lỗi too_long dù có một phần văn bản
    const cut = await generateMergeWithGemini({
      userPrompt: "Nguồn thử",
      env: { GEMINI_API_KEY: secretToken },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "- Bản nháp cắt dở" }] }, finishReason: "MAX_TOKENS" }] }),
      }),
    });
    assert.equal(cut.ok, false);
    assert.equal(cut.status, 502);
    assert.equal(cut.reason, "too_long");
    assert.match(cut.error, /^Dịch vụ gộp hồ sơ:.*quá dài vượt giới hạn/);
  });

  test("cấu hình mặc định Gemini 3.8 Flash, cộng GEMINI_THINKING_HEADROOM và không gửi tham số thinking", async () => {
    assert.equal(DEFAULT_GEMINI_OCR_MODEL, "gemini-3.8-flash");
    assert.equal(GEMINI_THINKING_HEADROOM, 8192);
    assert.equal(MERGE_TIMEOUT_MS, 60000);

    let ocrSent = null;
    await recognizeHandwriting({
      user: doctor, caseId: "CA-001", file: makePng(), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", OCR_PROVIDER: "gemini", GEMINI_API_KEY: secretToken },
      fetchImpl: async (_url, init) => {
        ocrSent = JSON.parse(init.body);
        return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Mạch 78" }] } }] }) };
      },
    });
    assert.equal(ocrSent.generationConfig.maxOutputTokens, OCR_MAX_TOKENS + GEMINI_THINKING_HEADROOM);
    assert.equal("thinkingConfig" in ocrSent.generationConfig, false);
    assert.equal("thinking" in ocrSent, false);

    let mergeSent = null;
    await generateMergeWithGemini({
      userPrompt: "Nguồn thử",
      env: { GEMINI_API_KEY: secretToken },
      fetchImpl: async (_url, init) => {
        mergeSent = JSON.parse(init.body);
        return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "- Ý 1 [Nguồn: bác sĩ]" }] } }] }) };
      },
    });
    assert.equal(mergeSent.generationConfig.maxOutputTokens, MERGE_MAX_TOKENS + GEMINI_THINKING_HEADROOM);
    assert.equal("thinkingConfig" in mergeSent.generationConfig, false);
    assert.equal("thinking" in mergeSent, false);
  });
});
