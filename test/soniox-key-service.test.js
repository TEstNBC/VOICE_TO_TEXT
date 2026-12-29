// Kiểm thử tự động cho dịch vụ cấp khóa tạm Soniox (issueSonioxKey).
// Xác minh kiểm soát quyền theo canViewCase, chế độ Demo, thiếu cấu hình và che giấu khóa gốc khi lỗi.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  issueSonioxKey,
  validateSonioxKeyRequest,
} from "../lib/soniox/key-service.js";
import {
  SONIOX_TEMP_KEY_TTL_SECONDS,
  SONIOX_TEMP_KEY_URL,
} from "../lib/soniox/constants.js";

describe("issueSonioxKey", () => {
  const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
  const admin = { id: "user_admin_demo", role: "admin" };

  test("trả 401 khi chưa đăng nhập hoặc user thiếu id hợp lệ", async () => {
    const resNull = await issueSonioxKey({ user: null, caseId: "CA-001" });
    assert.equal(resNull.status, 401);
    assert.ok(resNull.body.error);

    const resEmptyId = await issueSonioxKey({
      user: { id: "  ", role: "doctor" },
      caseId: "CA-001",
    });
    assert.equal(resEmptyId.status, 401);
  });

  test("trả 403 khi admin không truyền caseId", async () => {
    const res = await issueSonioxKey({
      user: admin,
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 403);
    assert.ok(res.body.error);
  });

  test("trả 403 khi admin truyền caseId của bác sĩ", async () => {
    const res = await issueSonioxKey({
      user: admin,
      caseId: "CA-001",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.temporaryApiKey, undefined);
  });

  test("trả 403 khi bác sĩ 1 xin key cho ca CA-004 của bác sĩ 2", async () => {
    const res = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-004",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.temporaryApiKey, undefined);
  });

  test("trả 404 khi mã ca khám không tồn tại", async () => {
    const res = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-999",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 404);
    assert.ok(res.body.error);
  });

  test("trả 400 khi bác sĩ hợp lệ gửi thiếu caseId (undefined hoặc null) và không cấp key", async () => {
    let fetchCalled = false;
    const resUndefined = await issueSonioxKey({
      user: doctor1,
      env: { DEMO_MODE: "false", SONIOX_API_KEY: "real-key" },
      fetchImpl: async () => {
        fetchCalled = true;
        return { ok: true, json: async () => ({ api_key: "should-not-issue" }) };
      },
    });
    assert.equal(resUndefined.status, 400);
    assert.equal(resUndefined.body.temporaryApiKey, undefined);

    const resNull = await issueSonioxKey({
      user: doctor1,
      caseId: null,
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resNull.status, 400);
    assert.equal(fetchCalled, false);
  });

  test("trả 400 khi caseId là chuỗi rỗng hoặc sai kiểu", async () => {
    const resEmpty = await issueSonioxKey({
      user: doctor1,
      caseId: "   ",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resEmpty.status, 400);

    const resNumber = await issueSonioxKey({
      user: doctor1,
      caseId: 123,
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resNumber.status, 400);
  });

  test("trả 200 mode demo khi DEMO_MODE=true và không gọi fetch ra ngoài", async () => {
    let fetchCalled = false;
    const mockFetch = async () => {
      fetchCalled = true;
      throw new Error("Không được gọi fetch ở chế độ Demo");
    };

    const res = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-001",
      env: { DEMO_MODE: "true", SONIOX_API_KEY: "secret-should-not-be-used" },
      fetchImpl: mockFetch,
    });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { mode: "demo" });
    assert.equal(fetchCalled, false);
  });

  test("trả 503 khi DEMO_MODE=false và thiếu SONIOX_API_KEY, không lộ tên biến môi trường", async () => {
    const res = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-001",
      env: { DEMO_MODE: "false", SONIOX_API_KEY: "   " },
    });

    assert.equal(res.status, 503);
    assert.ok(res.body.error);
    assert.equal(res.body.error.includes("SONIOX_API_KEY"), false);
  });

  test("trả 200 mode live với temporaryApiKey khi mock fetch thành công và gửi đúng tham số", async () => {
    let capturedUrl = "";
    let capturedOptions = null;

    const mockFetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          api_key: "temp-key-123",
          expires_at: "2026-12-16T10:00:00Z",
        }),
      };
    };

    const res = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-001",
      env: { DEMO_MODE: "false", SONIOX_API_KEY: "real-server-key-xyz" },
      fetchImpl: mockFetch,
    });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      mode: "live",
      temporaryApiKey: "temp-key-123",
      expiresAt: "2026-12-16T10:00:00Z",
    });
    assert.equal(capturedUrl, SONIOX_TEMP_KEY_URL);
    assert.equal(capturedOptions.method, "POST");
    assert.equal(
      capturedOptions.headers.Authorization,
      "Bearer real-server-key-xyz"
    );
    assert.equal(capturedOptions.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(capturedOptions.body), {
      usage_type: "transcribe_websocket",
      expires_in_seconds: SONIOX_TEMP_KEY_TTL_SECONDS,
    });
  });

  test("trả 502 khi Soniox phản hồi lỗi hoặc lỗi mạng và tuyệt đối không lộ khóa gốc", async () => {
    const secretKey = "soniox-secret-master-key-999";

    const resHttpError = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-001",
      env: { DEMO_MODE: "false", SONIOX_API_KEY: secretKey },
      fetchImpl: async () => ({
        ok: false,
        status: 500,
        json: async () => ({ message: `Invalid key ${secretKey}` }),
      }),
    });
    assert.equal(resHttpError.status, 502);
    assert.equal(JSON.stringify(resHttpError.body).includes(secretKey), false);

    const resNetworkError = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-001",
      env: { DEMO_MODE: "false", SONIOX_API_KEY: secretKey },
      fetchImpl: async () => {
        throw new Error(`Network failed with ${secretKey}`);
      },
    });
    assert.equal(resNetworkError.status, 502);
    assert.equal(
      JSON.stringify(resNetworkError.body).includes(secretKey),
      false
    );

    const resMissingKey = await issueSonioxKey({
      user: doctor1,
      caseId: "CA-001",
      env: { DEMO_MODE: "false", SONIOX_API_KEY: secretKey },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ expires_at: "2026-12-16T10:00:00Z" }),
      }),
    });
    assert.equal(resMissingKey.status, 502);
  });
});

describe("validateSonioxKeyRequest", () => {
  test("chặn yêu cầu sec-fetch-site là cross-site với mã 403", async () => {
    const req = new Request("https://app.local/api/soniox-key", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({ caseId: "CA-001" }),
    });

    const result = await validateSonioxKeyRequest(req);
    assert.equal(result.ok, false);
    assert.equal(result.status, 403);
  });

  test("chặn yêu cầu có Origin khác host hoặc Origin không hợp lệ với mã 403", async () => {
    const reqWrongOrigin = new Request("https://app.local/api/soniox-key", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
      },
      body: JSON.stringify({ caseId: "CA-001" }),
    });

    const resWrong = await validateSonioxKeyRequest(reqWrongOrigin);
    assert.equal(resWrong.ok, false);
    assert.equal(resWrong.status, 403);

    const reqInvalidOrigin = new Request("https://app.local/api/soniox-key", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "not-a-valid-url",
      },
      body: JSON.stringify({ caseId: "CA-001" }),
    });

    const resInvalid = await validateSonioxKeyRequest(reqInvalidOrigin);
    assert.equal(resInvalid.ok, false);
    assert.equal(resInvalid.status, 403);
  });

  test("chặn body rỗng, JSON lỗi hoặc JSON mảng với mã 400", async () => {
    const reqEmpty = new Request("https://app.local/api/soniox-key", {
      method: "POST",
      headers: { origin: "https://app.local", "content-type": "application/json" },
      body: "",
    });
    const resEmpty = await validateSonioxKeyRequest(reqEmpty);
    assert.equal(resEmpty.ok, false);
    assert.equal(resEmpty.status, 400);

    const reqInvalidJson = new Request("https://app.local/api/soniox-key", {
      method: "POST",
      headers: { origin: "https://app.local", "content-type": "application/json" },
      body: "{bad-json",
    });
    const resInvalidJson = await validateSonioxKeyRequest(reqInvalidJson);
    assert.equal(resInvalidJson.ok, false);
    assert.equal(resInvalidJson.status, 400);

    const reqArray = new Request("https://app.local/api/soniox-key", {
      method: "POST",
      headers: { origin: "https://app.local", "content-type": "application/json" },
      body: JSON.stringify(["CA-001"]),
    });
    const resArray = await validateSonioxKeyRequest(reqArray);
    assert.equal(resArray.ok, false);
    assert.equal(resArray.status, 400);
  });

  test("chấp nhận yêu cầu cùng Origin kèm JSON object hợp lệ", async () => {
    const req = new Request("https://internal.local/api/soniox-key", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "sec-fetch-site": "same-origin",
        origin: "https://app.example.vn",
        "x-forwarded-host": "app.example.vn, proxy.local",
      },
      body: JSON.stringify({ caseId: "CA-001" }),
    });

    const result = await validateSonioxKeyRequest(req);
    assert.equal(result.ok, true);
    assert.deepEqual(result.body, { caseId: "CA-001" });
  });
});
