// Kiểm thử tự động cho dịch vụ đọc phiếu xét nghiệm (resolveLabProvider, attachComputedLabFlags, readLabSheet).
// Xác minh chuyển nhà cung cấp (fpt -> claude), phân quyền canViewCase, chặn file giả ở cả Demo/Live, gọi Claude/Gemini và không sinh từ chẩn đoán.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { OCR_MAX_FILE_BYTES } from "../lib/ocr/constants.js";
import { readBoundedMultipartFormData } from "../lib/ocr/request-validator.js";
import { buildMergedDraft, formatLabFlagLabel } from "../lib/draft-merger.js";
import { LAB_DEFAULT_NOTE, LAB_OCR_PROMPT } from "../lib/labs/constants.js";
import {
  attachComputedLabFlags,
  readLabSheet,
  resolveLabProvider,
} from "../lib/labs/lab-service.js";

const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_PDF = new TextEncoder().encode(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"
);
const FORBIDDEN_DIAGNOSIS_WORDS = [
  "chẩn đoán",
  "bệnh",
  "nghi ngờ",
  "kết luận",
  "điều trị",
  "thuốc",
];

// Tạo Blob PNG hợp lệ cho kiểm thử
function makePngBlob() {
  return new Blob([VALID_PNG], { type: "image/png" });
}

// Tạo Blob PDF hợp lệ cho kiểm thử
function makePdfBlob() {
  return new Blob([VALID_PDF], { type: "application/pdf" });
}

// Kiểm tra chuỗi bất kỳ không chứa từ cấm liên quan chẩn đoán/điều trị
function assertNoForbiddenWords(text, label) {
  const lower = String(text ?? "").toLowerCase();
  for (const word of FORBIDDEN_DIAGNOSIS_WORDS) {
    assert.equal(
      lower.includes(word),
      false,
      `${label} không được chứa từ cấm "${word}"`
    );
  }
}

describe("resolveLabProvider & readBoundedMultipartFormData(fileField)", () => {
  test("khi LAB_PROVIDER trống: tự lấy theo OCR_PROVIDER và tự chuyển fpt sang claude", () => {
    assert.equal(resolveLabProvider({}).providerName, "claude");
    assert.equal(
      resolveLabProvider({ OCR_PROVIDER: "claude" }).providerName,
      "claude"
    );
    assert.equal(
      resolveLabProvider({ OCR_PROVIDER: "gemini" }).providerName,
      "gemini"
    );
    assert.equal(
      resolveLabProvider({ OCR_PROVIDER: "fpt" }).providerName,
      "claude"
    );
    assert.equal(
      resolveLabProvider({ LAB_PROVIDER: "  ", OCR_PROVIDER: "fpt" })
        .providerName,
      "claude"
    );

    const invalidOcr = resolveLabProvider({ OCR_PROVIDER: "unknown-ocr" });
    assert.equal(invalidOcr.ok, false);
    assert.equal(invalidOcr.status, 503);
  });

  test("khi đặt rõ LAB_PROVIDER: chỉ chấp nhận claude hoặc gemini, từ chối fpt hoặc giá trị lạ với 503", () => {
    assert.equal(
      resolveLabProvider({ LAB_PROVIDER: "gemini", OCR_PROVIDER: "fpt" })
        .providerName,
      "gemini"
    );
    assert.equal(
      resolveLabProvider({ LAB_PROVIDER: "claude", OCR_PROVIDER: "gemini" })
        .providerName,
      "claude"
    );

    const labFpt = resolveLabProvider({ LAB_PROVIDER: "fpt" });
    assert.equal(labFpt.ok, false);
    assert.equal(labFpt.status, 503);

    const labBad = resolveLabProvider({ LAB_PROVIDER: "other" });
    assert.equal(labBad.ok, false);
    assert.equal(labBad.status, 503);
  });

  test("readBoundedMultipartFormData đọc đúng trường file khi truyền { fileField: 'file' }", async () => {
    const form = new FormData();
    form.append("caseId", "CA-001");
    form.append("file", makePdfBlob(), "phieu.pdf");
    form.append("redactedConfirmed", "true");

    const req = new Request("https://app.local/api/doc-phieu-xn", {
      method: "POST",
      body: form,
    });

    const parsed = await readBoundedMultipartFormData(req, {
      fileField: "file",
    });
    assert.equal(parsed.ok, true);
    assert.equal(parsed.caseId, "CA-001");
    assert.equal(parsed.redactedConfirmed, "true");
    assert.ok(parsed.file);
    assert.equal(parsed.file.type, "application/pdf");
  });
});

describe("readLabSheet", () => {
  const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
  const admin = { id: "user_admin_demo", role: "admin" };

  test("trả 401 khi chưa đăng nhập và 403 khi tài khoản admin gọi đọc phiếu xét nghiệm", async () => {
    const resUnauth = await readLabSheet({
      user: null,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "true",
    });
    assert.equal(resUnauth.status, 401);

    const resAdmin = await readLabSheet({
      user: admin,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resAdmin.status, 403);
  });

  test("trả 403 cho ca bác sĩ khác (qua canViewCase) và 404 khi ca không tồn tại", async () => {
    const resForbidden = await readLabSheet({
      user: doctor1,
      caseId: "CA-004",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resForbidden.status, 403);

    const resNotFound = await readLabSheet({
      user: doctor1,
      caseId: "CA-999",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resNotFound.status, 404);
  });

  test("trả 400 khi thiếu xác nhận che họ tên và SĐT ở cả Demo lẫn Live", async () => {
    let fetchCalled = false;
    for (const invalidValue of [undefined, null, "", "false"]) {
      const resDemo = await readLabSheet({
        user: doctor1,
        caseId: "CA-001",
        file: makePdfBlob(),
        redactedConfirmed: invalidValue,
        env: { DEMO_MODE: "true" },
      });
      assert.equal(resDemo.status, 400);

      const resLive = await readLabSheet({
        user: doctor1,
        caseId: "CA-001",
        file: makePdfBlob(),
        redactedConfirmed: invalidValue,
        env: {
          DEMO_MODE: "false",
          LAB_PROVIDER: "claude",
          ANTHROPIC_API_KEY: "secret",
        },
        fetchImpl: async () => {
          fetchCalled = true;
          return { ok: true, json: async () => ({}) };
        },
      });
      assert.equal(resLive.status, 400);
    }
    assert.equal(fetchCalled, false);
  });

  test("từ chối PDF giả (thiếu %%EOF hoặc PNG giả MIME PDF) và file > 5MB ngay ở DEMO_MODE=true", async () => {
    const fakePdf = new Blob([new TextEncoder().encode("%PDF-1.7\nno-eof")], {
      type: "application/pdf",
    });
    const resFakePdf = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: fakePdf,
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resFakePdf.status, 400);

    const pngAsPdf = new Blob([VALID_PNG], { type: "application/pdf" });
    const resMismatch = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: pngAsPdf,
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resMismatch.status, 400);

    let arrayBufferCalled = false;
    const resTooBig = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: {
        size: OCR_MAX_FILE_BYTES + 1,
        type: "application/pdf",
        arrayBuffer: async () => {
          arrayBufferCalled = true;
          return VALID_PDF.buffer;
        },
      },
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assert.equal(resTooBig.status, 400);
    assert.equal(arrayBufferCalled, false);
  });

  test("trả 200 ở chế độ Demo, tự tính cờ bằng classifyLabValue và không gọi mạng", async () => {
    let fetchCalled = false;
    const res = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true", OCR_PROVIDER: "fpt" },
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error("Không được gọi mạng ở chế độ Demo");
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "demo");
    assert.equal(res.body.provider, "claude");
    assert.equal(res.body.durationMs, 0);
    assert.equal(res.body.items.length, 3);
    assert.equal(res.body.items[0].flag, "high");
    assert.equal(res.body.items[1].flag, "low");
    assert.equal(res.body.items[2].flag, "normal");
    assert.equal(fetchCalled, false);
  });

  test("Live Claude gửi khối type:document cho PDF, type:image cho PNG và bỏ qua cờ sai do AI gửi", async () => {
    const capturedBodies = [];
    const fakeAiJson = JSON.stringify([
      {
        name: "Bạch cầu (WBC)",
        value: "11,5",
        unit: "G/L",
        reference: "4,0–10,0",
        flag: "normal",
        comment: "nhận xét bịa thêm",
      },
      {
        name: "CRP",
        value: "5,0",
        unit: "mg/L",
        reference: "<5,0",
        flag: "high",
      },
    ]);

    const fetchStub = async (_url, options) => {
      capturedBodies.push(JSON.parse(options.body));
      return {
        ok: true,
        json: async () => ({ content: [{ type: "text", text: fakeAiJson }] }),
      };
    };

    const resPdf = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        OCR_PROVIDER: "fpt",
        ANTHROPIC_API_KEY: "anthropic-secret",
      },
      fetchImpl: fetchStub,
    });

    assert.equal(resPdf.status, 200);
    assert.equal(resPdf.body.mode, "live");
    assert.equal(resPdf.body.provider, "claude");
    assert.equal(capturedBodies[0].messages[0].content[0].type, "document");
    assert.equal(
      capturedBodies[0].messages[0].content[0].source.media_type,
      "application/pdf"
    );
    assert.equal(resPdf.body.items[0].flag, "high");
    assert.equal(resPdf.body.items[1].flag, "normal");
    assert.equal("comment" in resPdf.body.items[0], false);

    const resPng = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        LAB_PROVIDER: "claude",
        ANTHROPIC_API_KEY: "anthropic-secret",
      },
      fetchImpl: fetchStub,
    });

    assert.equal(resPng.status, 200);
    assert.equal(capturedBodies[1].messages[0].content[0].type, "image");
    assert.equal(
      capturedBodies[1].messages[0].content[0].source.media_type,
      "image/png"
    );
  });

  test("Live Gemini gửi inline_data, responseMimeType=application/json và header x-goog-api-key", async () => {
    const secretKey = "gemini-lab-secret";
    let capturedUrl = "";
    let capturedOptions = null;

    const res = await readLabSheet({
      user: doctor1,
      caseId: "CA-002",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        LAB_PROVIDER: "gemini",
        GEMINI_API_KEY: secretKey,
      },
      fetchImpl: async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify([
                        {
                          name: "HDL-Cholesterol",
                          value: "0,9",
                          unit: "mmol/L",
                          reference: ">1,0",
                        },
                      ]),
                    },
                  ],
                },
              },
            ],
          }),
        };
      },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "live");
    assert.equal(res.body.provider, "gemini");
    assert.equal(res.body.items[0].flag, "low");
    assert.equal(capturedUrl.includes(secretKey), false);
    assert.equal(capturedOptions.headers["x-goog-api-key"], secretKey);
    assert.equal(capturedOptions.redirect, "error");

    const parsedBody = JSON.parse(capturedOptions.body);
    assert.equal(
      parsedBody.contents[0].parts[0].inline_data.mime_type,
      "application/pdf"
    );
    assert.equal(
      parsedBody.generationConfig.responseMimeType,
      "application/json"
    );
  });

  test("trả 422 khi AI trả mảng rỗng hoặc không trích xuất được dòng chỉ số hợp lệ", async () => {
    const res = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePngBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        LAB_PROVIDER: "claude",
        ANTHROPIC_API_KEY: "anthropic-secret",
      },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ content: [{ type: "text", text: "[]" }] }),
      }),
    });

    assert.equal(res.status, 422);
    assert.ok(res.body.error);
  });

  test("trả 503 khi thiếu API key và 502 khi upstream lỗi, tuyệt đối không lộ key gốc", async () => {
    const secretKey = "very-secret-lab-key-888";

    const resNoKey = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "false", LAB_PROVIDER: "claude" },
    });
    assert.equal(resNoKey.status, 503);
    assert.equal(resNoKey.body.error.includes("ANTHROPIC_API_KEY"), false);

    const resUpstreamFail = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: {
        DEMO_MODE: "false",
        LAB_PROVIDER: "gemini",
        GEMINI_API_KEY: secretKey,
      },
      fetchImpl: async () => {
        throw new Error(`Upstream failed with ${secretKey}`);
      },
    });
    assert.equal(resUpstreamFail.status, 502);
    assert.equal(JSON.stringify(resUpstreamFail.body).includes(secretKey), false);
  });

  test("attachComputedLabFlags bỏ qua cờ đầu vào và luôn tính lại bằng classifyLabValue", () => {
    const computed = attachComputedLabFlags([
      {
        name: "Glucose",
        value: "7,0",
        unit: "mmol/L",
        reference: "3,9–6,4",
        flag: "low",
      },
      {
        name: "Định tính",
        value: "<0,5",
        unit: "mg/L",
        reference: "<5,0",
        flag: "high",
      },
      {
        name: "Bạch cầu",
        value: 11.2,
        unit: "G/L",
        reference: "4,0–10,0",
        flag: "normal",
      },
    ]);

    assert.equal(computed[0].flag, "high");
    assert.equal(computed[1].flag, "unknown");
    assert.equal(computed[2].value, "11.2");
    assert.equal(computed[2].flag, "high");
  });

  test("toàn bộ output hệ thống luồng xét nghiệm không chứa bất kỳ từ chẩn đoán nào", async () => {
    assertNoForbiddenWords(LAB_DEFAULT_NOTE, "LAB_DEFAULT_NOTE");
    assertNoForbiddenWords(LAB_OCR_PROMPT, "LAB_OCR_PROMPT");

    for (const flag of ["high", "low", "normal", "unknown", undefined]) {
      assertNoForbiddenWords(formatLabFlagLabel(flag), `flag:${flag}`);
    }

    const demoRes = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "true",
      env: { DEMO_MODE: "true" },
    });
    assertNoForbiddenWords(JSON.stringify(demoRes.body), "readLabSheet Demo");

    const mergedLabOnly = buildMergedDraft({ labItems: demoRes.body.items });
    assertNoForbiddenWords(mergedLabOnly, "buildMergedDraft (lab)");

    const errRedacted = await readLabSheet({
      user: doctor1,
      caseId: "CA-001",
      file: makePdfBlob(),
      redactedConfirmed: "false",
      env: { DEMO_MODE: "true" },
    });
    assertNoForbiddenWords(errRedacted.body.error, "errRedacted");
  });
});
