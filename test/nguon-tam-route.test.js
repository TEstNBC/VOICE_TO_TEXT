// Kiểm thử nghiệp vụ tiếp nhận nguồn tạm (upload-service, transcript-text), đọc multipart và kiểm tĩnh route /api/nguon-tam.
// Dùng kho lưu giả trong bộ nhớ theo mẫu test/temp-sources.test.js, không chạm PostgreSQL thật.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBoundedMultipartFormData } from "../lib/ocr/request-validator.js";
import { TEMP_SOURCE_MAX_TRANSCRIPT_BYTES } from "../lib/temp-sources/constants.js";
import { prepareTranscriptForStore } from "../lib/temp-sources/transcript-text.js";
import { saveTempFile, saveTempTranscript } from "../lib/temp-sources/upload-service.js";

const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
const ADMIN = { id: "user_admin_demo", role: "admin" };
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
const BAD_BYTES = new Uint8Array([0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77]);

// Tạo tệp giả lập tương thích Web File kèm tên tệp nhạy cảm để kiểm chứng không lọt xuống store
function makeMockFile(bytes, type, name = "ho-ten-benh-nhan.jpg") {
  return {
    name,
    size: bytes.byteLength,
    type,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

// Kho lưu giả trong bộ nhớ ghi nhận lời gọi và tham số upsert gần nhất
function makeStore() {
  const calls = [];
  let lastUpsert = null;
  return {
    calls,
    get lastUpsert() { return lastUpsert; },
    async upsertSource(args) {
      calls.push("upsert");
      lastUpsert = args;
      return { expiresAt: new Date(Date.now() + 60_000) };
    },
  };
}

describe("saveTempFile — xác nhận che, magic bytes, tham số đầu vào và multipart", () => {
  test("redactedConfirmed thiếu hoặc 'false' trả 400 và không gọi store", async () => {
    const store = makeStore();
    const base = { caseId: "CA-001", kind: "ghi_chu", seq: "0", fileCount: "1", file: makeMockFile(JPEG_BYTES, "image/jpeg") };
    for (const redactedConfirmed of [undefined, null, "", "false"]) {
      assert.equal((await saveTempFile({ user: DOCTOR1, form: { ...base, redactedConfirmed }, store })).status, 400);
    }
    assert.equal(store.calls.length, 0);
  });

  test("chặn tệp sai magic bytes hoặc khai sai MIME; tệp đúng lưu MIME thật và không kèm tên tệp", async () => {
    const store = makeStore();
    const base = { caseId: "CA-001", kind: "ghi_chu", seq: "0", fileCount: "1", redactedConfirmed: "true" };

    assert.equal((await saveTempFile({ user: DOCTOR1, form: { ...base, file: makeMockFile(BAD_BYTES, "image/png") }, store })).status, 400);
    assert.equal((await saveTempFile({ user: DOCTOR1, form: { ...base, file: makeMockFile(JPEG_BYTES, "image/png") }, store })).status, 400);
    assert.equal(store.calls.length, 0);

    const okJpg = await saveTempFile({ user: DOCTOR1, form: { ...base, file: makeMockFile(JPEG_BYTES, "image/jpeg", "secret-name.jpg") }, store });
    assert.equal(okJpg.status, 200);
    assert.equal(store.lastUpsert.mime, "image/jpeg");
    assert.equal("name" in store.lastUpsert, false);
    assert.equal(JSON.stringify(store.lastUpsert).includes("secret-name.jpg"), false);

    const okPdf = await saveTempFile({ user: DOCTOR1, form: { ...base, kind: "phieu_xn", file: makeMockFile(PDF_BYTES, "application/pdf", "lab-secret.pdf") }, store });
    assert.equal(okPdf.status, 200);
    assert.equal(JSON.stringify(store.lastUpsert).includes("lab-secret.pdf"), false);
    assert.equal(store.lastUpsert.mime, "application/pdf");
    // MIME khai chữ hoa: phải lưu MIME từ magic bytes, không lưu nguyên giá trị trình duyệt khai
    assert.equal((await saveTempFile({ user: DOCTOR1, form: { ...base, file: makeMockFile(JPEG_BYTES, "IMAGE/JPEG") }, store })).status, 200);
    assert.equal(store.lastUpsert.mime, "image/jpeg");
  });

  test("chặn POST kind=loi_thoai và các giá trị seq, fileCount không hợp lệ", async () => {
    const store = makeStore();
    const base = { caseId: "CA-001", kind: "ghi_chu", seq: "0", fileCount: "1", redactedConfirmed: "true", file: makeMockFile(JPEG_BYTES, "image/jpeg") };
    const invalidForms = [
      { kind: "loi_thoai" }, { seq: "" }, { seq: "1.5" }, { seq: "5" }, { seq: null },
      { fileCount: undefined }, { fileCount: "" }, { fileCount: "0" }, { fileCount: "6" }, { seq: "2", fileCount: "2" },
    ];
    for (const patch of invalidForms) {
      assert.equal((await saveTempFile({ user: DOCTOR1, form: { ...base, ...patch }, store })).status, 400);
    }
    assert.equal(store.calls.length, 0);
  });

  test("readBoundedMultipartFormData trả đủ kind, seq, fileCount cùng các trường cũ", async () => {
    const fd = new FormData();
    fd.set("caseId", "CA-001");
    fd.set("kind", "ghi_chu");
    fd.set("seq", "2");
    fd.set("fileCount", "3");
    fd.set("redactedConfirmed", "true");
    fd.set("file", new Blob([JPEG_BYTES], { type: "image/jpeg" }), "a.jpg");

    const parsed = await readBoundedMultipartFormData(
      new Request("http://localhost/api/nguon-tam", { method: "POST", body: fd }),
      { fileField: "file" }
    );
    assert.equal(parsed.ok, true);
    assert.equal(parsed.caseId, "CA-001");
    assert.equal(parsed.kind, "ghi_chu");
    assert.equal(parsed.seq, "2");
    assert.equal(parsed.fileCount, "3");
    assert.equal(parsed.redactedConfirmed, "true");
    assert.equal(typeof parsed.file?.arrayBuffer, "function");
  });
});

describe("saveTempTranscript, phân quyền ca khám và kiểm tĩnh route", () => {
  test("chuẩn hóa lời thoại, che SĐT thường/fullwidth và email, giữ nguyên 10⁹/L và m²", async () => {
    const store = makeStore();
    const raw = "Gọi 0912 345 678 hoặc ０９１２\u200B ３４５ ６７８, mail bacsi@example.com. BC 10⁹/L, da 1.8 m².";
    const res = await saveTempTranscript({ user: DOCTOR1, body: { caseId: "CA-001", text: raw }, store });
    assert.equal(res.status, 200);
    assert.equal(store.lastUpsert.kind, "loi_thoai");
    assert.equal(store.lastUpsert.seq, 0);
    assert.equal(store.lastUpsert.fileCount, 1);
    assert.equal(store.lastUpsert.mime, "text/plain");

    const savedText = new TextDecoder().decode(store.lastUpsert.bytes);
    assert.equal(savedText.includes("0912 345 678"), false);
    assert.equal(savedText.includes("０９１２"), false);
    assert.equal(savedText.includes("bacsi@example.com"), false);
    assert.ok(savedText.includes("10⁹/L") && savedText.includes("m²"));
    assert.equal(prepareTranscriptForStore(123), "");
  });

  test("chuỗi rất dài không dấu cách không làm bước che chạy chậm (tránh treo máy chủ)", () => {
    const startedAt = performance.now();
    prepareTranscriptForStore("a".repeat(TEMP_SOURCE_MAX_TRANSCRIPT_BYTES));
    assert.ok(performance.now() - startedAt < 2000);
  });

  test("lời thoại rỗng, toàn khoảng trắng, không phải chuỗi hoặc quá 128 KB trả 400", async () => {
    const store = makeStore();
    for (const badText of ["", "   \n\t ", "\u200B\uFEFF", null, 123, {}]) {
      const res = await saveTempTranscript({ user: DOCTOR1, body: { caseId: "CA-001", text: badText }, store });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, "Lời trao đổi đang trống.");
    }
    const tooBig = "a".repeat(TEMP_SOURCE_MAX_TRANSCRIPT_BYTES + 1);
    assert.equal((await saveTempTranscript({ user: DOCTOR1, body: { caseId: "CA-001", text: tooBig }, store })).status, 400);
    assert.equal(store.calls.length, 0);
  });

  test("CA-004 (403), CA-999 (404), admin (403), chưa đăng nhập (401) bị chặn cho cả tệp và lời thoại", async () => {
    const store = makeStore();
    const cases = [[DOCTOR1, "CA-004", 403], [DOCTOR1, "CA-999", 404], [ADMIN, "CA-001", 403], [null, "CA-001", 401]];
    for (const [user, caseId, expected] of cases) {
      const fileRes = await saveTempFile({
        user,
        form: { caseId, kind: "ghi_chu", seq: "0", fileCount: "1", redactedConfirmed: "true", file: makeMockFile(JPEG_BYTES, "image/jpeg") },
        store,
      });
      const textRes = await saveTempTranscript({ user, body: { caseId, text: "Ho khan 2 ngày." }, store });
      assert.equal(fileRes.status, expected);
      assert.equal(textRes.status, expected);
    }
    assert.equal(store.calls.length, 0);
  });

  test("kiểm tĩnh route /api/nguon-tam và upload-service", () => {
    const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
    const route = read("app/api/nguon-tam/route.js");
    const service = read("lib/temp-sources/upload-service.js");
    const transcript = read("lib/temp-sources/transcript-text.js");

    const postBody = route.slice(route.indexOf("export async function POST"));
    const jsonBody = route.slice(route.indexOf("async function handleJsonMutation"), route.indexOf("export async function GET"));
    // Mỗi bước phải có thật (khác -1) và đúng thứ tự: thiếu bước kiểm header hoặc kiểm vai là trượt
    const assertOrder = (src, steps) => {
      const at = steps.map((step) => src.indexOf(step));
      assert.ok(at.every((pos, i) => pos > (i ? at[i - 1] : -1)), `Thiếu bước hoặc sai thứ tự: ${steps} -> ${at}`);
    };
    assert.ok(route.includes('"Cache-Control": "no-store"'));
    assert.equal(route.split("NextResponse.json(").length, 2, "Mọi phản hồi phải đi qua jsonNoStore");
    assertOrder(postBody, ["validateOcrRequestHeaders(", "getSessionUser(", "checkOcrDoctorAuth(", "if (authError) return", "readBoundedMultipartFormData("]);
    assertOrder(jsonBody, ["validateAdminMutationHeaders(", "getSessionUser(", "checkOcrDoctorAuth(", "if (authError) return", "readBoundedAdminJsonBody("]);
    assert.equal(route.split("return handleJsonMutation(").length, 3, "PUT và DELETE phải dùng chung chuỗi bảo vệ");
    assert.equal(/checkAiApiMode|readTempSources|validateMergeRequestHeaders|readBoundedJsonBody/.test(route), false);
    assert.equal(/\.\.\/db|temp-queries/.test(service), false);
    for (const src of [route, service, transcript]) {
      assert.equal(/\bconsole\./.test(src), false);
      assert.ok(src.split(/\r?\n/).length < 200);
    }
  });
});
