// Kiểm thử tự động cho API gộp hồ sơ (/api/gop-ho-so): CSRF, giới hạn stream JSON <= 128KB, quyền canViewCase, nhà cung cấp và Demo/Live.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { MERGE_MAX_BODY_BYTES } from "../lib/merge/constants.js";
import { mergeCaseRecord } from "../lib/merge/merge-service.js";
import { resolveMergeProvider } from "../lib/merge/providers.js";
import {
  readBoundedJsonBody,
  validateMergeRequestHeaders,
} from "../lib/merge/request-validator.js";

const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const admin = { id: "user_admin_demo", role: "admin" };

function makeJsonReq(body, headers = {}, url = "https://app.local/api/gop-ho-so") {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://app.local", ...headers },
    body: text,
  });
}

describe("validateMergeRequestHeaders & readBoundedJsonBody", () => {
  test("1. chặn sec-fetch-site là cross-site hoặc same-site với mã 403", () => {
    for (const site of ["cross-site", "same-site"]) {
      const res = validateMergeRequestHeaders(makeJsonReq({ caseId: "CA-001" }, { "sec-fetch-site": site }));
      assert.equal(res.ok, false);
      assert.equal(res.status, 403);
    }
  });

  test("2. chặn Origin sai/lỗi cú pháp với 403 và chấp nhận x-forwarded-host hợp lệ", () => {
    assert.equal(validateMergeRequestHeaders(makeJsonReq({}, { origin: "https://evil.example" })).status, 403);
    assert.equal(validateMergeRequestHeaders(makeJsonReq({}, { origin: "not-a-url" })).status, 403);
    const okReq = makeJsonReq(
      { caseId: "CA-001" },
      { "sec-fetch-site": "same-origin", origin: "https://clinic.vn", "x-forwarded-host": "clinic.vn, proxy" },
      "https://internal.local/api/gop-ho-so"
    );
    assert.equal(validateMergeRequestHeaders(okReq).ok, true);
  });

  test("3. chặn sai Content-Type, Content-Length không hợp lệ hoặc > 128KB với mã 400", () => {
    const wrongCt = new Request("https://app.local/api/gop-ho-so", {
      method: "POST",
      headers: { "content-type": "text/plain", origin: "https://app.local" },
      body: "hi",
    });
    assert.equal(validateMergeRequestHeaders(wrongCt).status, 400);

    for (const len of ["0", "-5", "abc", String(MERGE_MAX_BODY_BYTES + 1)]) {
      const req = makeJsonReq({ caseId: "CA-001" }, { "content-length": len });
      assert.equal(validateMergeRequestHeaders(req).status, 400);
    }
  });

  test("4. hủy stream chunked không có Content-Length khi vượt 128KB và trả 400", async () => {
    let streamCancelled = false;
    let chunksProduced = 0;
    const chunk32Kb = new Uint8Array(32 * 1024).fill(97);
    const oversizedStream = new ReadableStream({
      pull(controller) {
        chunksProduced += 1;
        if (chunksProduced <= 8) controller.enqueue(chunk32Kb);
        else controller.close();
      },
      cancel() {
        streamCancelled = true;
      },
    });
    const req = new Request("https://app.local/api/gop-ho-so", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin", origin: "https://app.local", "content-type": "application/json" },
      body: oversizedStream,
      duplex: "half",
    });
    assert.equal(validateMergeRequestHeaders(req).ok, true);
    const bodyRes = await readBoundedJsonBody(req);
    assert.equal(bodyRes.ok, false);
    assert.equal(bodyRes.status, 400);
    assert.equal(streamCancelled, true);
    assert.ok(chunksProduced < 8);
  });

  test("5. từ chối JSON lỗi cú pháp hoặc JSON mảng với mã 400", async () => {
    assert.equal((await readBoundedJsonBody(makeJsonReq("{broken"))).status, 400);
    assert.equal((await readBoundedJsonBody(makeJsonReq("[1,2]"))).status, 400);
    const valid = await readBoundedJsonBody(makeJsonReq({ caseId: "CA-001", speechText: "Ho" }));
    assert.equal(valid.ok, true);
    assert.equal(valid.body.caseId, "CA-001");
  });
});

describe("mergeCaseRecord & resolveMergeProvider", () => {
  test("6. trả 401 khi chưa đăng nhập hoặc id rỗng", async () => {
    assert.equal((await mergeCaseRecord({ user: null, body: { caseId: "CA-001", speechText: "Ho" } })).status, 401);
    assert.equal((await mergeCaseRecord({ user: { id: "  ", role: "doctor" }, body: { caseId: "CA-001" } })).status, 401);
  });

  test("7. trả 403 khi tài khoản không phải bác sĩ (admin)", async () => {
    const res = await mergeCaseRecord({
      user: admin,
      body: { caseId: "CA-001", speechText: "Ho khan" },
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 403);
  });

  test("8. trả 400 khi thiếu caseId hoặc caseId rỗng", async () => {
    assert.equal((await mergeCaseRecord({ user: doctor1, body: { caseId: "", speechText: "Ho" } })).status, 400);
    assert.equal((await mergeCaseRecord({ user: doctor1, body: { speechText: "Ho" } })).status, 400);
  });

  test("9. trả 403 khi bác sĩ 1 gửi ca CA-004 của bác sĩ 2 (qua canViewCase)", async () => {
    const res = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-004", speechText: "Đầy bụng" },
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 403);
  });

  test("10. trả 404 khi mã ca khám không tồn tại", async () => {
    const res = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-999", speechText: "Ho khan" },
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 404);
  });

  test("11. trả 400 khi cả 4 nguồn đều rỗng hoặc sai kiểu dữ liệu", async () => {
    const emptyRes = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "  ", handwritingText: "\n", labItems: [], doctorNote: "" },
      env: { DEMO_MODE: "true" },
    });
    assert.equal(emptyRes.status, 400);

    const badType = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", speechText: 123 },
      env: { DEMO_MODE: "true" },
    });
    assert.equal(badType.status, 400);
  });

  test("12. resolveMergeProvider: OCR_PROVIDER=fpt tự chuyển sang claude; MERGE_PROVIDER lạ trả 503", () => {
    assert.equal(resolveMergeProvider({ OCR_PROVIDER: "fpt" }).providerName, "claude");
    assert.equal(resolveMergeProvider({ MERGE_PROVIDER: "", OCR_PROVIDER: "gemini" }).providerName, "gemini");
    assert.equal(resolveMergeProvider({ MERGE_PROVIDER: "claude", OCR_PROVIDER: "gemini" }).providerName, "claude");
    assert.equal(resolveMergeProvider({ MERGE_PROVIDER: "abc" }).status, 503);
    assert.equal(resolveMergeProvider({ MERGE_PROVIDER: "fpt" }).status, 503);
  });

  test("13. DEMO_MODE=true trả 200 với mọi gạch đầu dòng gắn [Nguồn: ...], tính lại cờ XN, không gọi fetchImpl", async () => {
    let fetchCalled = false;
    const res = await mergeCaseRecord({
      user: doctor1,
      body: {
        caseId: "CA-001",
        speechText: "Ho khan 3 ngày.",
        labItems: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0–10,0", flag: "low" }],
      },
      env: { DEMO_MODE: "true", OCR_PROVIDER: "fpt" },
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error("Không được gọi mạng ở Demo");
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "demo");
    assert.equal(res.body.provider, "claude");
    assert.equal(fetchCalled, false);
    assert.ok(res.body.draft.includes("- Ho khan 3 ngày. [Nguồn: ghi âm]"));
    assert.ok(res.body.draft.includes("- WBC: 11,2 G/L (tham chiếu 4,0–10,0) — Cao [Nguồn: xét nghiệm]"));
  });

  test("14. Live Gemini gửi header x-goog-api-key (không gắn lên URL) và redirect:error", async () => {
    const secret = "gemini-merge-secret-777";
    let capturedUrl = "";
    let capturedOpts = null;
    const res = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "Ho khan 3 ngày, không sốt." },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "gemini", GEMINI_API_KEY: secret },
      fetchImpl: async (url, opts) => {
        capturedUrl = url;
        capturedOpts = opts;
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "- Ho khan 3 ngày, không sốt. [Nguồn: ghi âm]" }] } }],
          }),
        };
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "live");
    assert.equal(res.body.provider, "gemini");
    assert.equal(capturedUrl.includes(secret), false);
    assert.equal(capturedOpts.headers["x-goog-api-key"], secret);
    assert.equal(capturedOpts.redirect, "error");
  });

  test("15. Live Claude gửi x-api-key, anthropic-version và redirect:error", async () => {
    let capturedUrl = "";
    let capturedOpts = null;
    const res = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", handwritingText: "Nhiệt độ 36,7°C." },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "claude", ANTHROPIC_API_KEY: "claude-secret" },
      fetchImpl: async (url, opts) => {
        capturedUrl = url;
        capturedOpts = opts;
        return {
          ok: true,
          json: async () => ({ content: [{ type: "text", text: "- Nhiệt độ 36,7°C. [Nguồn: viết tay]" }] }),
        };
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.provider, "claude");
    assert.equal(capturedUrl, "https://api.anthropic.com/v1/messages");
    assert.equal(capturedOpts.headers["x-api-key"], "claude-secret");
    assert.equal(capturedOpts.headers["anthropic-version"], "2023-06-01");
    assert.equal(capturedOpts.redirect, "error");
  });

  test("16. trả 422 khi AI trả toàn dòng thiếu nguồn; 503 khi thiếu key; 502 không lộ key khi upstream lỗi", async () => {
    const secret = "super-secret-merge-key-999";
    const res422 = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "Ho khan." },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "claude", ANTHROPIC_API_KEY: secret },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ content: [{ type: "text", text: "- Ho khan nhưng không gắn nguồn" }] }),
      }),
    });
    assert.equal(res422.status, 422);

    const res503 = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "Ho khan." },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "gemini" },
    });
    assert.equal(res503.status, 503);
    assert.equal(res503.body.error.includes("GEMINI_API_KEY"), false);

    const res502 = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "Ho khan." },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "gemini", GEMINI_API_KEY: secret },
      fetchImpl: async () => {
        throw new Error(`Upstream failed for ${secret}`);
      },
    });
    assert.equal(res502.status, 502);
    assert.equal(JSON.stringify(res502.body).includes(secret), false);
  });

  test("17. readBoundedJsonBody giải mã đúng ký tự tiếng Việt UTF-8 3 byte bị chia giữa 2 chunk", async () => {
    const payload = { caseId: "CA-001", speechText: "Hồ sơ bệnh án độ 3, tiếng Việt đầy đủ" };
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const lead3ByteIdx = encoded.findIndex((b) => (b & 0xf0) === 0xe0);
    assert.ok(lead3ByteIdx > 0);

    const chunk1 = encoded.slice(0, lead3ByteIdx + 1);
    const chunk2 = encoded.slice(lead3ByteIdx + 1);
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(chunk1);
        controller.enqueue(chunk2);
        controller.close();
      },
    });
    const req = new Request("https://app.local/api/gop-ho-so", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://app.local" },
      body: stream,
      duplex: "half",
    });

    const parsed = await readBoundedJsonBody(req);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.body.speechText, payload.speechText);
  });

  test("18. làm sạch ký tự xuống dòng trong labItems và trả 400 ở Demo nếu nguồn chỉ chứa '-   '", async () => {
    const resLab = await mergeCaseRecord({
      user: doctor1,
      body: {
        caseId: "CA-001",
        labItems: [{ name: "WBC\n- Giả mạo", value: "11,2\r\n", unit: "G/L\t", reference: "4,0–10,0" }],
      },
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resLab.status, 200);
    const bullets = resLab.body.draft.split("\n").filter((line) => line.startsWith("- "));
    assert.equal(bullets.length, 1);
    assert.equal(bullets[0].includes("\n"), false);
    assert.ok(bullets[0].endsWith("[Nguồn: xét nghiệm]"));

    const resDashOnly = await mergeCaseRecord({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "-   " },
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resDashOnly.status, 400);
  });

  test("19. Live chỉ có labItems dựng bảng chuẩn mà không gọi fetchImpl; có chữ + lab nhưng AI lỗi chữ trả 422", async () => {
    let fetchCalled = false;
    const labOnlyRes = await mergeCaseRecord({
      user: doctor1,
      body: {
        caseId: "CA-001",
        labItems: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0–10,0" }],
      },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "claude" },
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error("Không được gọi AI khi ca chỉ có xét nghiệm");
      },
    });
    assert.equal(labOnlyRes.status, 200);
    assert.equal(labOnlyRes.body.mode, "live");
    assert.equal(fetchCalled, false);
    assert.ok(labOnlyRes.body.draft.includes("- WBC: 11,2 G/L (tham chiếu 4,0–10,0) — Cao [Nguồn: xét nghiệm]"));

    const missingTextBullets = await mergeCaseRecord({
      user: doctor1,
      body: {
        caseId: "CA-001",
        speechText: "Ho khan 3 ngày.",
        labItems: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0–10,0" }],
      },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "claude", ANTHROPIC_API_KEY: "test-key" },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ content: [{ type: "text", text: "- Chẩn đoán: Viêm phổi [Nguồn: ghi âm]" }] }),
      }),
    });
    assert.equal(missingTextBullets.status, 422);
  });
});
