// Kiểm thử T89: ẩn tên tệp, giữ trạng thái "Cần chỉnh sửa", tải Word ổn định, route bền hơn, giới hạn giải nén ZIP.
// Chỉ dùng dữ liệu giả theo mã ca, không chạm DB/mạng thật.

import { describe, test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createEmptyCaseDraft, formatNeutralFileLabel } from "../lib/doctor-workspace-helpers.js";
import { transitionCaseWorkflow } from "../lib/review/case-workflow.js";
import { REVOKE_OBJECT_URL_DELAY_MS, triggerBlobDownload } from "../hooks/use-word-export.js";
import { deflateRawSync } from "node:zlib";
import { inflateBounded, readZipEntries, writeZipBuffer } from "../lib/word-export/ooxml-zip.js";

const readText = (rel) => readFileSync(rel, "utf8");
const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("T89-1: không lưu/hiện tên tệp gốc", () => {
  test("nhãn trung tính Tệp N · dung lượng", () => {
    assert.equal(formatNeutralFileLabel(1, 1258291), "Tệp 1 · 1.2 MB");
    assert.equal(formatNeutralFileLabel(3, 2048), "Tệp 3 · 2 KB");
    assert.equal(formatNeutralFileLabel(0, undefined), "Tệp 1 · 0 KB");
  });

  test("hooks và components/doctor không đưa file.name vào state/UI", () => {
    const files = [
      "hooks/use-case-drafts.js",
      "hooks/use-handwriting-ocr.js",
      "hooks/use-lab-ocr.js",
      "components/doctor/handwriting-source.js",
      "components/doctor/lab-source.js",
      "components/doctor/sources-grid.js",
    ];
    for (const rel of files) {
      const code = stripComments(readText(rel));
      assert.equal(/\bfile\??\.name\b/.test(code), false, `Còn dùng file.name: ${rel}`);
    }
    const handwritingUi = stripComments(readText("components/doctor/handwriting-source.js"));
    assert.equal(/item\??\.name\b/.test(handwritingUi), false, "Danh sách tệp viết tay không được hiện item.name");
    assert.match(handwritingUi, /item\.label/);
    assert.match(stripComments(readText("hooks/use-case-drafts.js")), /labFileName:\s*formatNeutralFileLabel\(1,/);
    assert.match(stripComments(readText("hooks/use-handwriting-ocr.js")), /label:\s*formatNeutralFileLabel\(index \+ 1,/);
  });
});

describe("T89-2: giữ trạng thái RETURNED", () => {
  const returned = () => ({ ...createEmptyCaseDraft(), workflowStatus: "returned", mergedDraft: "- Ho khan. [Nguồn: ghi âm]" });

  test("SAVE_DRAFT khi đang returned giữ returned và ghi giờ lưu", () => {
    const res = transitionCaseWorkflow(returned(), { type: "SAVE_DRAFT", timestamp: "10:05" });
    assert.equal(res.ok, true);
    assert.equal(res.state.workflowStatus, "returned");
    assert.equal(res.state.savedAt, "10:05");
  });

  test("EDIT_DRAFT chữ rỗng khi đang returned giữ returned, không gửi duyệt được", () => {
    const res = transitionCaseWorkflow(returned(), { type: "EDIT_DRAFT", text: "  " });
    assert.equal(res.ok, true);
    assert.equal(res.state.workflowStatus, "returned");
    assert.equal(transitionCaseWorkflow(res.state, { type: "SUBMIT_REVIEW" }).ok, false);
  });

  test("luồng RETURNED → EDIT_DRAFT → SAVE_DRAFT → RETURNED → SUBMIT_REVIEW hợp lệ", () => {
    let state = returned();
    const steps = [
      [{ type: "EDIT_DRAFT", text: "- Ho khan 3 ngày. [Nguồn: ghi âm]" }, "returned"],
      [{ type: "SAVE_DRAFT", timestamp: "10:10" }, "returned"],
      [{ type: "SUBMIT_REVIEW" }, "pending_review"],
    ];
    for (const [action, expected] of steps) {
      const res = transitionCaseWorkflow(state, action);
      assert.equal(res.ok, true, action.type);
      assert.equal(res.state.workflowStatus, expected, action.type);
      state = res.state;
    }
  });

  test("SAVE_DRAFT từ empty/draft vẫn về draft như cũ", () => {
    const draft = { ...createEmptyCaseDraft(), workflowStatus: "draft", mergedDraft: "- Sốt. [Nguồn: ghi âm]" };
    assert.equal(transitionCaseWorkflow(draft, { type: "SAVE_DRAFT", timestamp: "08:00" }).state.workflowStatus, "draft");
  });
});

describe("T89-3: tải Word thu hồi object URL sau 1 giây", () => {
  test("không thu hồi ngay sau click, thu hồi sau 1000ms", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const revoked = [];
    const clicks = [];
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const origDocument = globalThis.document;
    URL.createObjectURL = () => "blob:gia-1";
    URL.revokeObjectURL = (url) => revoked.push(url);
    const anchor = { style: {}, click: () => clicks.push(anchor.href), remove: () => {} };
    globalThis.document = { createElement: () => anchor, body: { appendChild: () => {} } };
    try {
      triggerBlobDownload({}, "Ho-so-CA-001.docx");
      assert.deepEqual(clicks, ["blob:gia-1"]);
      assert.equal(anchor.download, "Ho-so-CA-001.docx");
      assert.deepEqual(revoked, [], "Không được thu hồi URL ngay sau click");
      assert.equal(REVOKE_OBJECT_URL_DELAY_MS, 1000);
      mock.timers.tick(999);
      assert.deepEqual(revoked, []);
      mock.timers.tick(1);
      assert.deepEqual(revoked, ["blob:gia-1"]);
    } finally {
      mock.timers.reset();
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      globalThis.document = origDocument;
    }
  });
});

// Nạp route với phụ thuộc giả: bỏ import, bỏ export rồi tiêm NextResponse/session/service qua tham số
function loadRoute(rel, deps) {
  const code = readText(rel).replace(/^import .*$/gm, "").replace(/export async function/g, "async function");
  const names = Object.keys(deps);
  const factory = new Function(...names, `${code}\nreturn { GET: typeof GET === "function" ? GET : undefined, POST: typeof POST === "function" ? POST : undefined };`);
  return factory(...names.map((n) => deps[n]));
}
const NextResponse = { json: (body, init = {}) => ({ body, status: init.status ?? 200, headers: init.headers }) };
const request = { headers: new Headers() };
const boom = async () => { throw new Error("lỗi gốc bí mật: kết nối DB 10.0.0.5"); };

describe("T89-4: route bọc try/catch trả 503 cố định", () => {
  const cases = [
    ["app/api/cases/route.js", { listCasesForUser: () => ({ status: 200, body: {} }) }, "GET", () => [request]],
    ["app/api/cases/[id]/route.js", { getCaseForUser: () => ({ status: 200, body: {} }) }, "GET", () => [request, { params: Promise.resolve({ id: "CA-001" }) }]],
    ["app/api/soniox-key/route.js", { validateSonioxKeyRequest: async () => ({ ok: true, body: { caseId: "CA-001" } }), issueSonioxKey: async () => ({ status: 200, body: {} }) }, "POST", () => [request]],
  ];
  for (const [rel, services, method, args] of cases) {
    test(`${rel}: lỗi bất ngờ → 503, no-store, không lộ lỗi gốc`, async () => {
      const route = loadRoute(rel, { NextResponse, getSessionUser: boom, ...services });
      const res = await route[method](...args());
      assert.equal(res.status, 503);
      assert.equal(res.headers["Cache-Control"], "no-store");
      assert.equal(typeof res.body.error, "string");
      assert.equal(JSON.stringify(res.body).includes("bí mật"), false);
    });
  }

  test("giữ nguyên mã lỗi 401/403/404 và thứ tự đăng nhập → quyền", async () => {
    const list = loadRoute("app/api/cases/route.js", { NextResponse, getSessionUser: async () => null, listCasesForUser: () => ({ status: 401, body: { error: "x" } }) });
    assert.equal((await list.GET(request)).status, 401);
    const one = loadRoute("app/api/cases/[id]/route.js", { NextResponse, getSessionUser: async () => ({ id: "u1" }), getCaseForUser: () => ({ status: 404, body: { error: "x" } }) });
    assert.equal((await one.GET(request, { params: Promise.resolve({ id: "CA-999" }) })).status, 404);
    let validated = false;
    const deps = { NextResponse, validateSonioxKeyRequest: async () => { validated = true; return { ok: true, body: {} }; }, issueSonioxKey: async () => ({ status: 200, body: {} }) };
    assert.equal((await loadRoute("app/api/soniox-key/route.js", { ...deps, getSessionUser: async () => null }).POST(request)).status, 401);
    assert.equal((await loadRoute("app/api/soniox-key/route.js", { ...deps, getSessionUser: async () => ({ id: "u2", role: "admin" }) }).POST(request)).status, 403);
    assert.equal(validated, false, "Chưa đăng nhập/không đủ quyền thì không được đọc body");
  });
});

// Đổi trường "kích thước sau giải nén" (offset 24) của mục Central Directory đầu tiên
function patchDeclaredSize(zip, size) {
  const buf = Buffer.from(zip);
  const cdStart = buf.readUInt32LE(buf.length - 22 + 16);
  buf.writeUInt32LE(size, cdStart + 24);
  return buf;
}

describe("T89-5: giới hạn giải nén ZIP", () => {
  const zip = writeZipBuffer([{ name: "word/document.xml", data: Buffer.alloc(5000, 0x61) }]);

  test("ZIP hợp lệ trong giới hạn vẫn đọc được", () => {
    assert.equal(readZipEntries(zip, { maxUnzippedBytes: 10000 })[0].data.length, 5000);
  });

  test("kích thước khai báo vượt giới hạn → ném lỗi trước khi giải nén (dù dữ liệu thật nhỏ)", () => {
    const small = writeZipBuffer([{ name: "a.xml", data: Buffer.alloc(500, 0x61) }]);
    assert.equal(readZipEntries(small, { maxUnzippedBytes: 1000 }).length, 1);
    assert.throws(() => readZipEntries(patchDeclaredSize(small, 5000), { maxUnzippedBytes: 1000 }), /vượt giới hạn/);
  });

  test("khai man kích thước nhỏ nhưng giải nén ra lớn → bị chặn bởi maxOutputLength", () => {
    const lying = patchDeclaredSize(zip, 10);
    assert.throws(() => readZipEntries(lying, { maxUnzippedBytes: 1000 }), /ZIP giải nén vượt giới hạn cho phép\./);
  });

  test("inflateBounded không sinh quá phần còn lại, readZipEntries dùng nó thay inflate trần", () => {
    const packed = deflateRawSync(Buffer.alloc(5000));
    assert.equal(inflateBounded(packed, 5000).length, 5000);
    assert.throws(() => inflateBounded(packed, 1000), /ZIP giải nén vượt giới hạn cho phép\./);
    const code = stripComments(readText("lib/word-export/ooxml-zip.js"));
    assert.match(code, /inflateRawSync\(raw,\s*\{\s*maxOutputLength/);
    assert.match(code, /inflateBounded\(raw,\s*remaining\)/);
    assert.equal((code.match(/inflateRawSync\(/g) ?? []).length, 1, "Chỉ được gọi inflateRawSync qua inflateBounded");
  });
});
