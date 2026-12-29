// T119 (phần A): nhà openai-compatible cho đọc chữ viết tay và đọc phiếu xét nghiệm. Fetch giả, khóa và dữ liệu đều giả (CA-001).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkAiApiMode } from "../lib/ai/ai-api-mode.js";
import { isFptOcrOnlyEnabled } from "../lib/ai/fpt-ocr-mode.js";
import { readLabSheet, resolveLabProvider } from "../lib/labs/lab-service.js";
import { recognizeHandwriting } from "../lib/ocr/ocr-service.js";
import { resolveOcrProvider } from "../lib/ocr/providers/index.js";
import { recognizeWithOpenAiCompat } from "../lib/ocr/providers/openai-compatible.js";
import { summarizeOcrResults } from "../lib/ocr/read-files-client.js";

const KEY = "KHOA-GIA-OCR-T119";
const URL_OK = "https://ai.example.test/v1/chat/completions";
const BASE = { DEMO_MODE: "false", AI_API_ENABLED: "true", OPENAI_COMPAT_URL: URL_OK, OPENAI_COMPAT_MODEL: "model-chung", OPENAI_COMPAT_API_KEY: KEY };
const OCR_ENV = { ...BASE, OCR_PROVIDER: "openai-compatible" };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const doctor = { id: "user_bacsi1_demo", role: "doctor" };
const png = () => new Blob([PNG], { type: "image/png" });
const pdf = () => new Blob([new TextEncoder().encode("%PDF-1.7\n1 0 obj\nendobj\n%%EOF\n")], { type: "application/pdf" });
const LAB_JSON = JSON.stringify([{ name: "Glucose", value: "5.4", unit: "mmol/L", reference: "3.9-6.4" }]);

function fake(content, finish = "stop") {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content }, finish_reason: finish }] }) };
  };
  return { calls, impl };
}
const ocr = (env, fetchImpl, file = png()) =>
  recognizeHandwriting({ user: doctor, caseId: "CA-001", file, redactedConfirmed: "true", env, fetchImpl });
const lab = (env, fetchImpl, file = png()) =>
  readLabSheet({ user: doctor, caseId: "CA-001", file, redactedConfirmed: "true", env, fetchImpl });

describe("T119 chọn nhà cung cấp", () => {
  test("OCR_PROVIDER=openai-compatible được nhận; mặc định vẫn claude; tên lạ 503", () => {
    assert.equal(resolveOcrProvider(OCR_ENV).providerName, "openai-compatible");
    assert.equal(resolveOcrProvider({}).providerName, "claude");
    assert.equal(resolveOcrProvider({ OCR_PROVIDER: "openai-khac" }).status, 503);
  });

  test("LAB_PROVIDER tường minh; trống thì theo OCR_PROVIDER; nhà cũ không đổi", () => {
    assert.equal(resolveLabProvider({ LAB_PROVIDER: "openai-compatible" }).providerName, "openai-compatible");
    assert.equal(resolveLabProvider({ OCR_PROVIDER: "openai-compatible" }).providerName, "openai-compatible");
    assert.equal(resolveLabProvider({ OCR_PROVIDER: "openai-compatible", LAB_PROVIDER: "gemini" }).providerName, "gemini");
    assert.equal(resolveLabProvider({}).providerName, "claude");
    assert.equal(resolveLabProvider({ OCR_PROVIDER: "fpt-llm" }).providerName, "fpt-llm");
    assert.equal(resolveLabProvider({ LAB_PROVIDER: "la" }).status, 503);
  });
});

describe("T119 đọc chữ viết tay", () => {
  test("gửi đúng địa chỉ, Bearer, ảnh data URL, model OCR riêng, redirect:error", async () => {
    const { calls, impl } = fake("Mạch 78");
    const res = await ocr({ ...OCR_ENV, OCR_OPENAI_COMPAT_MODEL: "doc-anh" }, impl);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.provider, "openai-compatible");
    assert.equal(res.body.text, "Mạch 78");
    assert.equal(res.body.truncated, false);
    const [{ url, init }] = calls;
    assert.equal(url, URL_OK);
    assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(init.redirect, "error");
    const body = JSON.parse(init.body);
    assert.equal(body.model, "doc-anh");
    assert.match(body.messages[0].content[1].image_url.url, /^data:image\/png;base64,/);
  });

  test("bị cắt (finish_reason length) -> truncated và cảnh báo bị cắt", async () => {
    const res = await ocr(OCR_ENV, fake("Mạch 7", "length").impl);
    assert.equal(res.body.truncated, true);
    assert.equal(summarizeOcrResults([{ ok: true, ...res.body }]).warnings.some((w) => /bị cắt/.test(w)), true);
  });

  test("thiếu cấu hình: 503 câu cố định, không lộ tên biến, không gọi mạng", async () => {
    const { calls, impl } = fake("x");
    const res = await ocr({ ...OCR_ENV, OPENAI_COMPAT_URL: "" }, impl);
    assert.equal(res.status, 503);
    assert.doesNotMatch(res.body.error, /OPENAI|COMPAT|URL|MODEL/);
    assert.equal(calls.length, 0);
  });

  test("lỗi 502 không lộ khóa, địa chỉ hay thân lỗi", async () => {
    const fails = [
      async () => ({ ok: false, status: 500, text: async () => `lỗi ${KEY} ${URL_OK}`, json: async () => ({ error: KEY }) }),
      async () => { throw new Error(`${KEY} ${URL_OK}`); },
    ];
    for (const f of fails) {
      const res = await ocr(OCR_ENV, f);
      assert.equal(res.status, 502);
      const text = JSON.stringify(res.body);
      assert.equal(text.includes(KEY), false);
      assert.equal(text.includes("ai.example.test"), false);
    }
  });

  test("không có khóa thì không gửi header Authorization", async () => {
    const { calls, impl } = fake("ok");
    const { OPENAI_COMPAT_API_KEY: _k, ...noKey } = OCR_ENV;
    await ocr(noKey, impl);
    assert.equal(Object.hasOwn(calls[0].init.headers, "Authorization"), false);
  });

  test("PDF bị từ chối 400 trước khi gọi mạng (cả Demo)", async () => {
    for (const env of [OCR_ENV, { ...OCR_ENV, DEMO_MODE: "true" }]) {
      const { calls, impl } = fake("x");
      const res = await ocr(env, impl, pdf());
      assert.equal(res.status, 400);
      assert.match(res.body.error, /PDF.*chụp ảnh/);
      assert.equal(calls.length, 0);
    }
  });
});

describe("T119 đọc phiếu xét nghiệm", () => {
  test("LAB_PROVIDER trống + OCR_PROVIDER=openai-compatible: dùng nhà này, model scope lab", async () => {
    const { calls, impl } = fake(LAB_JSON);
    const env = { ...OCR_ENV, OCR_OPENAI_COMPAT_MODEL: "model-ocr", LAB_OPENAI_COMPAT_MODEL: "model-lab" };
    const res = await lab(env, impl);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.provider, "openai-compatible");
    assert.equal(res.body.items[0].name, "Glucose");
    assert.equal(JSON.parse(calls[0].init.body).model, "model-lab");
    assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`);
    assert.equal(Object.hasOwn(JSON.parse(calls[0].init.body), "response_format"), false);
  });

  test("LAB_PROVIDER=openai-compatible khi OCR_PROVIDER là nhà khác", async () => {
    const res = await lab({ ...BASE, LAB_PROVIDER: "openai-compatible" }, fake(LAB_JSON).impl);
    assert.equal(res.body.provider, "openai-compatible");
  });

  test("PDF 400 trước khi gọi mạng; thiếu cấu hình 503 không lộ tên biến; bị cắt 502", async () => {
    const { calls, impl } = fake(LAB_JSON);
    const p = await lab(OCR_ENV, impl, pdf());
    assert.equal(p.status, 400);
    assert.match(p.body.error, /PDF.*chụp ảnh/);
    assert.equal(calls.length, 0);
    const miss = await lab({ ...OCR_ENV, OPENAI_COMPAT_MODEL: "" }, impl);
    assert.equal(miss.status, 503);
    assert.doesNotMatch(miss.body.error, /OPENAI|COMPAT|MODEL/);
    const cut = await lab(OCR_ENV, fake("[{", "length").impl);
    assert.equal(cut.status, 502);
  });

  test("PDF bị chặn cả ở Demo (như live) và ở chính adapter, mime lạ 400", async () => {
    const demo = await lab({ ...OCR_ENV, DEMO_MODE: "true" }, fake("x").impl, pdf());
    assert.equal(demo.status, 400);
    const { calls, impl } = fake("x");
    for (const mimeType of ["application/pdf", "image/gif"]) {
      for (const scope of ["ocr", "lab"]) {
        const r = await recognizeWithOpenAiCompat({ bytes: PNG, mimeType, env: OCR_ENV, fetchImpl: impl, scope });
        assert.equal(r.status, 400);
        assert.equal(r.reason, undefined);
        if (mimeType === "application/pdf") assert.match(r.error, /PDF.*chụp ảnh/);
      }
    }
    assert.equal(calls.length, 0);
  });

  test("lỗi 502 không lộ khóa", async () => {
    const res = await lab(OCR_ENV, async () => { throw new Error(KEY); });
    assert.equal(res.status, 502);
    assert.equal(JSON.stringify(res.body).includes(KEY), false);
  });
});

describe("T119 cổng AI_API_ENABLED", () => {
  test("FPT_OCR_ENABLED=true KHÔNG mở cho openai-compatible; fpt-llm vẫn mở", () => {
    const env = { FPT_OCR_ENABLED: "true", OCR_PROVIDER: "openai-compatible" };
    assert.equal(isFptOcrOnlyEnabled(env, "ocr"), false);
    assert.equal(isFptOcrOnlyEnabled({ ...env, LAB_PROVIDER: "openai-compatible" }, "lab"), false);
    assert.equal(checkAiApiMode(env, { fptOcr: "ocr" }).status, 403);
    assert.equal(checkAiApiMode(env, { fptOcr: "lab" }).status, 403);
    assert.equal(checkAiApiMode({ ...env, AI_API_ENABLED: "true" }, { fptOcr: "ocr" }), null);
    assert.equal(checkAiApiMode({ FPT_OCR_ENABLED: "true", OCR_PROVIDER: "fpt-llm" }, { fptOcr: "ocr" }), null);
  });
});
