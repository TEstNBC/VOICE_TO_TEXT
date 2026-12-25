// Kiểm thử tự động cho dịch vụ đọc chữ viết tay (validateOcrRequestHeaders, readBoundedMultipartFormData, recognizeHandwriting).
// Xác minh CSRF chặt, chống DoS chunked stream, chốt che thông tin định danh, phân quyền canViewCase, 3 nhà cung cấp OCR và khóa SSRF.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  OCR_MAX_CONTENT_LENGTH_BYTES,
  OCR_MAX_FILE_BYTES,
} from "../lib/ocr/constants.js";
import {
  readBoundedMultipartFormData,
  recognizeHandwriting,
  validateOcrRequestHeaders,
} from "../lib/ocr/ocr-service.js";

const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

// Tạo Blob PNG hợp lệ dùng lại trong các kịch bản kiểm thử
function makePngBlob() {
  return new Blob([VALID_PNG], { type: "image/png" });
}

describe("validateOcrRequestHeaders & readBoundedMultipartFormData", () => {
  test("chặn sec-fetch-site là cross-site hoặc same-site với mã 403", () => {
    for (const siteValue of ["cross-site", "same-site"]) {
      const req = new Request("https://app.local/api/doc-chu", {
        method: "POST",
        headers: {
          "sec-fetch-site": siteValue,
          "content-type": "multipart/form-data; boundary=---test",
        },
      });

      const res = validateOcrRequestHeaders(req);
      assert.equal(res.ok, false);
      assert.equal(res.status, 403);
    }
  });

  test("chặn yêu cầu có Origin khác host hoặc Origin sai cú pháp với mã 403", () => {
    const reqWrongOrigin = new Request("https://app.local/api/doc-chu", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "content-type": "multipart/form-data; boundary=---test",
      },
    });
    const resWrong = validateOcrRequestHeaders(reqWrongOrigin);
    assert.equal(resWrong.ok, false);
    assert.equal(resWrong.status, 403);

    const reqInvalidOrigin = new Request("https://app.local/api/doc-chu", {
      method: "POST",
      headers: {
        origin: "khong-phai-url",
        "content-type": "multipart/form-data; boundary=---test",
      },
    });
    const resInvalid = validateOcrRequestHeaders(reqInvalidOrigin);
    assert.equal(resInvalid.ok, false);
    assert.equal(resInvalid.status, 403);
  });

  test("chặn sai Content-Type, Content-Length không hợp lệ hoặc vượt ngưỡng 6MB với mã 400", () => {
    const reqJson = new Request("https://app.local/api/doc-chu", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://app.local",
      },
      body: JSON.stringify({ caseId: "CA-001" }),
    });
    const resJson = validateOcrRequestHeaders(reqJson);
    assert.equal(resJson.ok, false);
    assert.equal(resJson.status, 400);

    for (const badLen of [
      "0",
      "-5",
      "not-a-number",
      String(OCR_MAX_CONTENT_LENGTH_BYTES + 1),
    ]) {
      const reqBadLen = new Request("https://app.local/api/doc-chu", {
        method: "POST",
        headers: {
          "content-type": "multipart/form-data; boundary=---test",
          "content-length": badLen,
          origin: "https://app.local",
        },
        body: "dummy",
      });
      const resBadLen = validateOcrRequestHeaders(reqBadLen);
      assert.equal(resBadLen.ok, false);
      assert.equal(resBadLen.status, 400);
    }
  });

  test("chấp nhận multipart/form-data hợp lệ cùng Origin qua x-forwarded-host và đọc đủ trường", async () => {
    const form = new FormData();
    form.append("caseId", "CA-001");
    form.append("image", makePngBlob(), "note.png");
    form.append("redactedConfirmed", "true");

    const req = new Request("https://internal.local/api/doc-chu", {
      method: "POST",
      headers: {
        "sec-fetch-site": "same-origin",
        origin: "https://clinic.example.vn",
        "x-forwarded-host": "clinic.example.vn, proxy.local",
      },
      body: form,
    });

    const headerRes = validateOcrRequestHeaders(req);
    assert.equal(headerRes.ok, true);

    const formRes = await readBoundedMultipartFormData(req);
    assert.equal(formRes.ok, true);
    assert.equal(formRes.caseId, "CA-001");
    assert.equal(formRes.redactedConfirmed, "true");
    assert.ok(formRes.file);
    assert.equal(typeof formRes.file.arrayBuffer, "function");
  });

  test("hủy stream chunked không có Content-Length khi vượt quá 6MB và trả 400", async () => {
    let streamCancelled = false;
    let chunksProduced = 0;
    const oneMbChunk = new Uint8Array(1024 * 1024);

    const oversizedStream = new ReadableStream({
      pull(controller) {
        chunksProduced += 1;
        if (chunksProduced <= 10) {
          controller.enqueue(oneMbChunk);
        } else {
          controller.close();
        }
      },
      cancel() {
        streamCancelled = true;
      },
    });

    const reqChunked = new Request("https://app.local/api/doc-chu", {
      method: "POST",
      headers: {
        "sec-fetch-site": "same-origin",
        origin: "https://app.local",
        "content-type": "multipart/form-data; boundary=---chunked",
      },
      body: oversizedStream,
      duplex: "half",
    });

    assert.equal(validateOcrRequestHeaders(reqChunked).ok, true);

    const formRes = await readBoundedMultipartFormData(reqChunked);
    assert.equal(formRes.ok, false);
    assert.equal(formRes.status, 400);
    assert.equal(streamCancelled, true);
    assert.ok(chunksProduced < 10);
  });
});

describe("recognizeHandwriting", () => {
  const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
  const admin = { id: "user_admin_demo", role: "admin" };

  test("trả 401 khi chưa đăng nhập hoặc thiếu id hợp lệ", async () => {
    const resNull = await recognizeHandwriting({
      user: null,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
    });
    assert.equal(resNull.status, 401);

    const resBlank = await recognizeHandwriting({
      user: { id: "   ", role: "doctor" },
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
    });
    assert.equal(resBlank.status, 401);
  });

  test("trả 403 khi tài khoản admin gọi đọc chữ viết tay", async () => {
    const res = await recognizeHandwriting({
      user: admin,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(res.status, 403);
    assert.ok(res.body.error);
  });

  test("trả 400 khi thiếu caseId hoặc caseId rỗng", async () => {
    const resMissing = await recognizeHandwriting({
      user: doctor1,
      caseId: "",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resMissing.status, 400);

    const resNull = await recognizeHandwriting({
      user: doctor1,
      caseId: null,
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resNull.status, 400);
  });

  test("trả 403 khi bác sĩ 1 gửi ca CA-004 của bác sĩ 2 và trả 404 khi ca không tồn tại", async () => {
    const resForbidden = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-004",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resForbidden.status, 403);

    const resNotFound = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-999",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resNotFound.status, 404);
  });

  test("từ chối 400 khi thiếu xác nhận che họ tên và SĐT ở cả Demo lẫn Live", async () => {
    let fetchCalled = false;
    for (const invalidConfirmed of [undefined, null, "", "false"]) {
      const resDemo = await recognizeHandwriting({
        user: doctor1,
        caseId: "CA-001",
        file: makePngBlob(),
        redactedConfirmed: invalidConfirmed,
        env: { DEMO_MODE: "true", OCR_PROVIDER: "claude" },
      });
      assert.equal(resDemo.status, 400);

      const resLive = await recognizeHandwriting({
        user: doctor1,
        caseId: "CA-001",
        file: makePngBlob(),
        redactedConfirmed: invalidConfirmed,
        env: {
          DEMO_MODE: "false",
          OCR_PROVIDER: "claude",
          ANTHROPIC_API_KEY: "secret",
        },
        fetchImpl: async () => {
          fetchCalled = true;
          throw new Error("Không được gọi OCR khi chưa xác nhận che thông tin");
        },
      });
      assert.equal(resLive.status, 400);
    }
    assert.equal(fetchCalled, false);
  });

  test("từ chối tệp giả magic bytes hoặc vượt quá 5MB với mã 400 ngay cả khi DEMO_MODE=true", async () => {
    const fakeImage = new Blob([new TextEncoder().encode("not an image")], {
      type: "image/jpeg",
    });
    const resFake = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: fakeImage,
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true", OCR_PROVIDER: "claude" },
    });
    assert.equal(resFake.status, 400);

    let arrayBufferCalled = false;
    const oversizedMock = {
      size: OCR_MAX_FILE_BYTES + 1,
      type: "image/png",
      arrayBuffer: async () => {
        arrayBufferCalled = true;
        return VALID_PNG.buffer;
      },
    };
    const resOversized = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: oversizedMock,
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true", OCR_PROVIDER: "claude" },
    });
    assert.equal(resOversized.status, 400);
    assert.equal(arrayBufferCalled, false);
  });

  test("trả 200 kèm văn bản mẫu ở chế độ Demo và không gọi fetch ra ngoài", async () => {
    let fetchCalled = false;
    const res = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true", OCR_PROVIDER: "gemini" },
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error("Không được gọi mạng ở chế độ Demo");
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "demo");
    assert.equal(res.body.provider, "gemini");
    assert.equal(res.body.durationMs, 0);
    assert.ok(res.body.text.includes("Ho khan 3 ngày"));
    assert.equal(fetchCalled, false);
  });

  test("gọi đúng endpoint, headers và redirect:error khi OCR_PROVIDER=claude", async () => {
    let capturedUrl = "";
    let capturedOptions = null;

    const res = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "claude",
        ANTHROPIC_API_KEY: "anthropic-secret-123",
      },
      fetchImpl: async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return {
          ok: true,
          json: async () => ({
            content: [{ type: "text", text: "Ho khan 3 ngày, 36.7 độ." }],
          }),
        };
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "live");
    assert.equal(res.body.provider, "claude");
    assert.equal(res.body.text, "Ho khan 3 ngày, 36.7 độ.");
    assert.equal(capturedUrl, "https://api.anthropic.com/v1/messages");
    assert.equal(capturedOptions.headers["x-api-key"], "anthropic-secret-123");
    assert.equal(capturedOptions.headers["anthropic-version"], "2023-06-01");
    assert.equal(capturedOptions.redirect, "error");
  });

  test("gọi đúng Gemini với x-goog-api-key, redirect:error và chặn tên model không hợp lệ", async () => {
    const secretKey = "gemini-secret-xyz";
    let capturedUrl = "";
    let capturedOptions = null;

    const res = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "gemini",
        GEMINI_API_KEY: secretKey,
        GEMINI_OCR_MODEL: "gemini-3.8-flash",
      },
      fetchImpl: async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return {
          ok: true,
          json: async () => ({
            candidates: [
              { content: { parts: [{ text: "Mạch 78 lần/phút." }] } },
            ],
          }),
        };
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "live");
    assert.equal(res.body.provider, "gemini");
    assert.equal(res.body.text, "Mạch 78 lần/phút.");
    assert.equal(
      capturedUrl,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent"
    );
    assert.equal(capturedUrl.includes("key="), false);
    assert.equal(capturedUrl.includes(secretKey), false);
    assert.equal(capturedOptions.headers["x-goog-api-key"], secretKey);
    assert.equal(capturedOptions.redirect, "error");

    let badModelFetchCalled = false;
    const resBadModel = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "gemini",
        GEMINI_API_KEY: secretKey,
        GEMINI_OCR_MODEL: "gemini-3.8-flash?key=leaked",
      },
      fetchImpl: async () => {
        badModelFetchCalled = true;
        return { ok: true, json: async () => ({}) };
      },
    });
    assert.equal(resBadModel.status, 503);
    assert.equal(badModelFetchCalled, false);
  });

  test("gọi đúng FPT.AI với FormData, redirect:error, lọc định danh và xử lý errorCode chặt", async () => {
    let capturedUrl = "";
    let capturedOptions = null;

    const res = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "fpt",
        FPT_AI_API_KEY: "fpt-secret-456",
      },
      fetchImpl: async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return {
          ok: true,
          json: async () => ({
            errorCode: "0",
            data: [
              {
                name: "Nguyen Van A",
                fullname: "NGUYEN VAN A",
                home: "Nam Dinh",
                dob: "01/01/1990",
                phone: "0912345678",
                address: "Ha Noi",
                note: "HA 130/80 mmHg, SĐT 0987654321, CCCD 001090123456",
              },
            ],
          }),
        };
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "live");
    assert.equal(res.body.provider, "fpt");
    assert.equal(capturedUrl, "https://api.fpt.ai/vision/idr/vnm/");
    assert.equal(capturedOptions.headers["api-key"], "fpt-secret-456");
    assert.equal(capturedOptions.redirect, "error");
    assert.ok(capturedOptions.body instanceof FormData);
    assert.equal(res.body.text.includes("Nguyen Van A"), false);
    assert.equal(res.body.text.includes("NGUYEN VAN A"), false);
    assert.equal(res.body.text.includes("Nam Dinh"), false);
    assert.equal(res.body.text.includes("01/01/1990"), false);
    assert.equal(res.body.text.includes("Ha Noi"), false);
    assert.equal(res.body.text.includes("0987654321"), false);
    assert.equal(res.body.text.includes("001090123456"), false);
    assert.ok(res.body.text.includes("HA 130/80 mmHg"));
    assert.ok(res.body.text.includes("[đã ẩn thông tin định danh]"));

    const resBadCode = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "fpt",
        FPT_AI_API_KEY: "fpt-secret-456",
      },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ errorCode: "", data: [{ text: "khong hop le" }] }),
      }),
    });
    assert.equal(resBadCode.status, 502);
  });

  test("trả 503 khi OCR_PROVIDER không hợp lệ hoặc thiếu API key, không lộ tên biến môi trường", async () => {
    const resUnknown = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "false", OCR_PROVIDER: "unknown" },
    });
    assert.equal(resUnknown.status, 503);

    const resMissingKey = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "false", OCR_PROVIDER: "gemini", GEMINI_API_KEY: "  " },
    });
    assert.equal(resMissingKey.status, 503);
    assert.equal(resMissingKey.body.error.includes("GEMINI_API_KEY"), false);
  });

  test("trả 502 khi upstream lỗi 500 hoặc lỗi mạng, không lộ key gốc", async () => {
    const secretKey = "super-secret-ocr-key-999";

    const resHttp500 = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "claude",
        ANTHROPIC_API_KEY: secretKey,
      },
      fetchImpl: async () => ({
        ok: false,
        status: 500,
        json: async () => ({ error: `Bad key ${secretKey}` }),
      }),
    });
    assert.equal(resHttp500.status, 502);
    assert.equal(JSON.stringify(resHttp500.body).includes(secretKey), false);

    const resNetworkErr = await recognizeHandwriting({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "gemini",
        GEMINI_API_KEY: secretKey,
      },
      fetchImpl: async () => {
        throw new Error(`Network failed for ${secretKey}`);
      },
    });
    assert.equal(resNetworkErr.status, 502);
    assert.equal(JSON.stringify(resNetworkErr.body).includes(secretKey), false);
  });

  test("chặn SSRF với mã 502 và không gọi fetchImpl khi FPT_AI_OCR_URL nằm ngoài tên miền FPT.AI", async () => {
    const blockedUrls = [
      "http://127.0.0.1:8080/internal",
      "https://169.254.169.254/latest",
      "https://localhost:8443/ocr",
      "https://evil.example/ocr",
      "https://user:pass@api.fpt.ai/vision/idr/vnm/",
    ];

    for (const unsafeUrl of blockedUrls) {
      let fptCalled = false;
      const res = await recognizeHandwriting({
        user: doctor1,
        caseId: "CA-001",
        file: makePngBlob(),
        redactedConfirmed: "true",
        env: {
          DEMO_MODE: "false",
          OCR_PROVIDER: "fpt",
          FPT_AI_API_KEY: "fpt-secret-key",
          FPT_AI_OCR_URL: unsafeUrl,
        },
        fetchImpl: async () => {
          fptCalled = true;
          return {
            ok: true,
            json: async () => ({ errorCode: 0, text: "test" }),
          };
        },
      });
      assert.equal(res.status, 502, `Phải chặn URL: ${unsafeUrl}`);
      assert.equal(fptCalled, false, `Không được gọi fetch với URL: ${unsafeUrl}`);
    }
  });
});
