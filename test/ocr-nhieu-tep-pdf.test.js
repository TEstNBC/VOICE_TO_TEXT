// Kiểm thử đọc nhiều ảnh và PDF: nhận diện PDF thật, chọn tệp, đọc song song ở client, ghép văn bản, chặn PDF với FPT.
// Chạy độc lập bằng node --test với fetch giả, không gọi mạng thật.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { OCR_CLIENT_CONCURRENCY, OCR_MAX_FILES } from "../lib/ocr/constants.js";
import {
  detectPdfFromMagicBytes,
  validateHandwritingFileMeta,
  validateHandwritingImage,
} from "../lib/ocr/file-validator.js";
import { pickOcrFiles } from "../lib/ocr/pick-files.js";
import { joinOcrTexts, readFilesWithOcr, summarizeOcrResults } from "../lib/ocr/read-files-client.js";
import { recognizeHandwriting } from "../lib/ocr/ocr-service.js";

const enc = new TextEncoder();
const PDF_OK = enc.encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
const PDF_CUT = enc.encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n");
const doctor = { id: "user_bacsi1_demo", role: "doctor" };

describe("kiểm tra PDF cho đọc chữ viết tay", () => {
  test("nhận PDF thật, từ chối PDF cắt dở hoặc giả mạo", () => {
    assert.equal(detectPdfFromMagicBytes(PDF_OK), "application/pdf");
    assert.equal(detectPdfFromMagicBytes(PDF_CUT), null);
    assert.equal(detectPdfFromMagicBytes(enc.encode("<html>%%EOF")), null);
    assert.equal(validateHandwritingFileMeta({ size: 1024, type: "application/pdf" }).ok, true);
    assert.equal(validateHandwritingImage({ bytes: PDF_OK, declaredMime: "application/pdf" }).mime, "application/pdf");
    assert.equal(validateHandwritingImage({ bytes: PDF_OK, declaredMime: "image/png" }).ok, false);
    assert.equal(validateHandwritingImage({ bytes: PDF_CUT, declaredMime: "application/pdf" }).ok, false);
  });
});

describe("chọn nhiều tệp", () => {
  test("giữ tệp hợp lệ, bỏ tệp sai loại và giới hạn số lượng", () => {
    const good = (i) => ({ name: `a${i}.png`, size: 100, type: "image/png" });
    const bad = { name: "x.svg", size: 100, type: "image/svg+xml" };
    const res = pickOcrFiles({ current: [good(0)], picked: [bad, good(1)] });
    assert.equal(res.accepted.length, 2);
    assert.match(res.firstError, /^Tệp 1:/); // T77: không đưa tên tệp vào thông báo

    const many = Array.from({ length: OCR_MAX_FILES + 2 }, (_, i) => good(i));
    const capped = pickOcrFiles({ picked: many });
    assert.equal(capped.accepted.length, OCR_MAX_FILES);
    assert.match(capped.firstError, /tối đa/);
  });
});

describe("đọc nhiều tệp ở client", () => {
  test("giữ đúng thứ tự, giới hạn đồng thời và gom lỗi từng tệp", async () => {
    let running = 0;
    let peak = 0;
    const files = ["a", "b", "c", "d"].map((name) => new File(["x"], name));
    const fetchImpl = async (_url, init) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      const id = init.body.get("image").name;
      if (id === "c") return { ok: false, json: async () => ({ error: "Tệp hỏng" }) };
      return { ok: true, json: async () => ({ mode: "live", provider: "claude", text: `nd-${id}`, truncated: id === "d" }) };
    };
    const results = await readFilesWithOcr({ caseId: "CA-001", files, fetchImpl });
    assert.ok(peak <= OCR_CLIENT_CONCURRENCY, `đồng thời ${peak}`);
    assert.deepEqual(results.map((r) => r.ok), [true, true, false, true]);

    const summary = summarizeOcrResults(results);
    assert.equal(summary.okCount, 3);
    assert.match(summary.text, /=== Tệp 1 ===\nnd-a\n\n=== Tệp 2 ===\nnd-b\n\n=== Tệp 4 ===\nnd-d/);
    assert.ok(!summary.text.includes("a.png"));
    assert.ok(summary.warnings.some((w) => w.startsWith("Tệp 3: Tệp hỏng")));
    assert.ok(summary.warnings.some((w) => /bị cắt/.test(w)));
  });

  test("một tệp thì không thêm tiêu đề; Demo chỉ lấy một bản; tất cả lỗi thì okCount 0", () => {
    assert.equal(joinOcrTexts([{ ok: true, text: "Mạch 78" }]), "Mạch 78");
    const demo = summarizeOcrResults([
      { ok: true, mode: "demo", provider: "claude", text: "mẫu" },
      { ok: true, mode: "demo", provider: "claude", text: "mẫu" },
    ]);
    assert.equal(demo.text, "mẫu");
    assert.equal(demo.meta.mode, "demo");
    assert.equal(summarizeOcrResults([{ ok: false, error: "x" }]).okCount, 0);
  });
});

describe("server đọc PDF", () => {
  const baseEnv = { DEMO_MODE: "false", ANTHROPIC_API_KEY: "khoa-gia" };
  const pdfBlob = () => new Blob([PDF_OK], { type: "application/pdf" });

  test("Claude nhận PDF dạng khối document", async () => {
    let sent = null;
    const res = await recognizeHandwriting({
      user: doctor, caseId: "CA-001", file: pdfBlob(), redactedConfirmed: "true",
      env: { ...baseEnv, OCR_PROVIDER: "claude" },
      fetchImpl: async (_u, init) => {
        sent = JSON.parse(init.body);
        return { ok: true, json: async () => ({ content: [{ type: "text", text: "Mạch 78" }], stop_reason: "end_turn" }) };
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(sent.messages[0].content[0].type, "document");
    assert.equal(sent.messages[0].content[0].source.media_type, "application/pdf");
  });

  test("FPT.AI từ chối PDF mà không gọi mạng", async () => {
    let called = false;
    const res = await recognizeHandwriting({
      user: doctor, caseId: "CA-001", file: pdfBlob(), redactedConfirmed: "true",
      env: { ...baseEnv, OCR_PROVIDER: "fpt", FPT_AI_API_KEY: "khoa-gia" },
      fetchImpl: async () => { called = true; return { ok: true, json: async () => ({}) }; },
    });
    assert.equal(res.status, 400);
    assert.equal(called, false);
  });
});

describe("tình huống biên khi đọc nhiều tệp", () => {
  test("tệp đầu lỗi thì tệp sau vẫn giữ đúng số thứ tự trong tiêu đề", () => {
    const text = joinOcrTexts([{ ok: false, error: "x" }, { ok: true, text: "nội dung" }]);
    assert.equal(text, "=== Tệp 2 ===\nnội dung");
  });

  test("đã hủy thì không gửi thêm yêu cầu nào", async () => {
    const controller = new AbortController();
    controller.abort();
    let called = 0;
    const results = await readFilesWithOcr({
      caseId: "CA-001",
      files: [new File(["x"], "a.png"), new File(["x"], "b.png")],
      signal: controller.signal,
      fetchImpl: async () => { called += 1; return { ok: true, json: async () => ({}) }; },
    });
    assert.equal(called, 0);
    assert.ok(results.every((r) => r === undefined));
  });

  test("cảnh báo khi văn bản ghép dài hơn giới hạn gộp hồ sơ", () => {
    const long = "a".repeat(12001);
    const summary = summarizeOcrResults([{ ok: true, mode: "live", provider: "claude", text: long }]);
    assert.ok(summary.warnings.some((w) => /giới hạn gộp hồ sơ/.test(w)));
  });

  test("Gemini nhận PDF dạng inline_data application/pdf", async () => {
    let sent = null;
    const res = await recognizeHandwriting({
      user: doctor, caseId: "CA-001", file: new Blob([PDF_OK], { type: "application/pdf" }), redactedConfirmed: "true",
      env: { DEMO_MODE: "false", OCR_PROVIDER: "gemini", GEMINI_API_KEY: "khoa-gia", GEMINI_OCR_MODEL: "gemini-3.8-flash" },
      fetchImpl: async (_u, init) => {
        sent = JSON.parse(init.body);
        return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Mạch 78" }] } }] }) };
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(sent.contents[0].parts[0].inline_data.mime_type, "application/pdf");
  });
});
