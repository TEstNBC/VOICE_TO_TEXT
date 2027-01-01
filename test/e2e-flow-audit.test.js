// Kiểm thử tích hợp luồng đầu–cuối (T1..T8), cách ly phân quyền 2 chiều và quét tĩnh quy chuẩn bảo mật toàn dự án.
// Chạy độc lập bằng node --test trên các module ESM thuần trong lib/, không phụ thuộc PostgreSQL hay next/server.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { getCaseForUser, listCasesForUser } from "../lib/cases.js";
import { issueSonioxKey } from "../lib/soniox/key-service.js";
import { createTranscriptAssembler } from "../lib/soniox/transcript-assembler.js";
import { recognizeHandwriting } from "../lib/ocr/ocr-service.js";
import { readLabSheet } from "../lib/labs/lab-service.js";
import { classifyLabValue } from "../lib/labs/reference-range.js";
import { mergeCaseRecord } from "../lib/merge/merge-service.js";
import { transitionCaseWorkflow } from "../lib/review/case-workflow.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { clearAdminAuditEventsForTest, listAdminAuditEvents } from "../lib/admin/audit-memory.js";
import { createUserByAdmin, getAdminOverviewForUser, patchUserByAdmin } from "../lib/admin/admin-service.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEMO_ENV = { DEMO_MODE: "true", OCR_PROVIDER: "claude" };
const BACSI1 = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo 1", email: "bacsi1@demo.local" };
const ADMIN = { id: "user_admin_demo", role: "admin", name: "Quản trị Demo", email: "admin@demo.local" };
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
const API_ROUTES = ["app/api/cases/route.js", "app/api/cases/[id]/route.js", "app/api/soniox-key/route.js", "app/api/doc-chu/route.js", "app/api/doc-phieu-xn/route.js", "app/api/gop-ho-so/route.js", "app/api/xuat-word/route.js", "app/api/nguon-tam/route.js", "app/api/nhap-claude/route.js", "app/api/admin/overview/route.js", "app/api/admin/users/route.js"];
const T9_FILES = ["README.md", "proxy.js", "app/api/cases/route.js", "app/api/cases/[id]/route.js", "app/api/soniox-key/route.js", "lib/soniox/key-service.js", "lib/admin/audit-memory.js", "app/admin/page.js", "components/admin/accounts-panel.js", "docker-compose.yml", ".env.example", "test/e2e-flow-audit.test.js"];

// Tạo đối tượng tệp giả lập tương thích Web File (size, type, arrayBuffer) cho OCR và phiếu xét nghiệm
function makeMockFile(bytes, type) {
  return { size: bytes.byteLength, type, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
}

// Giải nén tệp word/document.xml từ Buffer .docx OOXML trên RAM bằng node:zlib
function extractDocxXml(buf) {
  let eocdPos = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocdPos = i; break; }
  }
  assert.ok(eocdPos >= 0, "Không tìm thấy chữ ký ZIP EOCD");
  let pos = buf.readUInt32LE(eocdPos + 16);
  for (let i = 0; i < buf.readUInt16LE(eocdPos + 10); i += 1) {
    const nameLen = buf.readUInt16LE(pos + 28);
    if (buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8") === "word/document.xml") {
      const localOff = buf.readUInt32LE(pos + 42);
      const start = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
      const raw = buf.subarray(start, start + buf.readUInt32LE(pos + 20));
      return (buf.readUInt16LE(pos + 10) === 0 ? raw : inflateRawSync(raw)).toString("utf8");
    }
    pos += 46 + nameLen + buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32);
  }
  throw new Error("Không tìm thấy word/document.xml trong tệp .docx");
}

// Duyệt đệ quy tất cả đường dẫn tệp trong thư mục dự án (bỏ qua node_modules và .next)
function walkFiles(dirPath, acc = []) {
  if (!fs.existsSync(dirPath)) return acc;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc); else acc.push(full);
  }
  return acc;
}

// Bỏ chú thích dòng và khối để quét tĩnh chính xác phần mã nguồn thực thi
function stripJsComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

// Xác minh tài khoản bị chặn 403 trên cả 6 dịch vụ ca khám (T1, T3..T7)
async function assertAllCaseServicesForbidden(user, caseId) {
  const pngFile = makeMockFile(PNG_BYTES, "image/png");
  const pdfFile = makeMockFile(PDF_BYTES, "application/pdf");
  const stub = { caseId, workflowStatus: "approved", approvalConfirmed: true, mergedDraft: "- Ho [Nguồn: ghi âm]" };
  assert.equal(getCaseForUser(user, caseId).status, 403);
  assert.equal((await issueSonioxKey({ user, caseId, env: DEMO_ENV })).status, 403);
  assert.equal((await recognizeHandwriting({ user, caseId, file: pngFile, redactedConfirmed: "true", env: DEMO_ENV })).status, 403);
  assert.equal((await readLabSheet({ user, caseId, file: pdfFile, redactedConfirmed: "true", env: DEMO_ENV })).status, 403);
  assert.equal((await mergeCaseRecord({ user, body: { caseId, speechText: "Ho" }, env: DEMO_ENV })).status, 403);
  assert.equal((await exportApprovedCaseDocx({ user, body: stub })).status, 403);
}

describe("T9 — Kiểm chứng luồng đầu–cuối, phân quyền 2 chiều và quét tĩnh bảo mật", () => {
  test("1. Luồng khám bệnh khép kín của bacsi1 trên CA-001 (T1 -> T7)", async () => {
    const listRes = listCasesForUser(BACSI1);
    assert.equal(listRes.status, 200);
    assert.deepEqual(listRes.body.cases.map((c) => c.id), ["CA-001", "CA-002", "CA-003"]);
    assert.equal(JSON.stringify(listRes.body).includes("patientName"), false);
    assert.deepEqual((await issueSonioxKey({ user: BACSI1, caseId: "CA-001", env: DEMO_ENV })).body, { mode: "demo" });
    let sonioxRedirect = "";
    await issueSonioxKey({ user: BACSI1, caseId: "CA-001", env: { DEMO_MODE: "false", SONIOX_API_KEY: "k" }, fetchImpl: async (_u, opts) => { sonioxRedirect = opts.redirect; return { ok: true, json: async () => ({ api_key: "tmp" }) }; } });
    assert.equal(sonioxRedirect, "error");
    const assembler = createTranscriptAssembler();
    assembler.ingestResponse({ tokens: [{ text: "Ho khan 3 ngày, không sốt, ăn ngủ bình thường.", is_final: true, speaker: "1" }, { text: "Ghi nhận triệu chứng ho khan.", is_final: true, speaker: "2" }] });
    const speechSample = `${assembler.getText()} Liên hệ 0912345678. Chẩn đoán: Viêm phổi cấp, kê đơn uống 3 viên/ngày.`;
    assert.ok(speechSample.includes("[Người nói 1]:"));
    const pngFile = makeMockFile(PNG_BYTES, "image/png");
    assert.equal((await recognizeHandwriting({ user: BACSI1, caseId: "CA-001", file: pngFile, redactedConfirmed: "false", env: DEMO_ENV })).status, 400);
    const ocrRes = await recognizeHandwriting({ user: BACSI1, caseId: "CA-001", file: pngFile, redactedConfirmed: "true", env: DEMO_ENV });
    assert.equal(ocrRes.status, 200);
    assert.ok(ocrRes.body.text.length > 0);
    const labRes = await readLabSheet({ user: BACSI1, caseId: "CA-001", file: makeMockFile(PDF_BYTES, "application/pdf"), redactedConfirmed: "true", env: DEMO_ENV });
    assert.equal(labRes.status, 200);
    assert.ok(labRes.body.items.length > 0);
    for (const item of labRes.body.items) assert.equal(item.flag, classifyLabValue(item));
    const mergeBody = { caseId: "CA-001", speechText: speechSample, handwritingText: ocrRes.body.text, labItems: labRes.body.items, doctorNote: listRes.body.cases[0].sampleSources.doctorNote };
    const demoMerge = await mergeCaseRecord({ user: BACSI1, body: mergeBody, env: DEMO_ENV });
    assert.equal(demoMerge.status, 200);
    for (const tag of ["[Nguồn: ghi âm]", "[Nguồn: viết tay]", "[Nguồn: xét nghiệm]", "[Nguồn: bác sĩ]"]) assert.ok(demoMerge.body.draft.includes(tag), `Thiếu nhãn ${tag}`);
    assert.equal(demoMerge.body.draft.includes("0912345678"), false);
    const aiText = "DIỄN BIẾN & TRIỆU CHỨNG\n- Ho khan 3 ngày, không sốt, ăn ngủ bình thường. [Nguồn: ghi âm]\n- Chẩn đoán: Viêm phổi cấp, kê đơn uống 3 viên/ngày. [Nguồn: ghi âm]";
    const liveMerge = await mergeCaseRecord({ user: BACSI1, body: mergeBody, env: { DEMO_MODE: "false", MERGE_PROVIDER: "claude", ANTHROPIC_API_KEY: "test-key" }, fetchImpl: async () => ({ ok: true, json: async () => ({ content: [{ type: "text", text: aiText }] }) }) });
    assert.equal(liveMerge.status, 200);
    assert.equal(liveMerge.body.draft.includes("Viêm phổi") || liveMerge.body.draft.includes("3 viên/ngày"), false);
    let wf = { workflowStatus: "empty", mergedDraft: "", approvalConfirmed: false };
    const steps = [[{ type: "EDIT_DRAFT", text: liveMerge.body.draft }, "draft"], [{ type: "SUBMIT_REVIEW" }, "pending_review"], [{ type: "RETURN_FOR_REVISION" }, "returned"], [{ type: "SUBMIT_REVIEW" }, "pending_review"], [{ type: "TOGGLE_APPROVAL_CONFIRM", checked: true }, "pending_review"], [{ type: "APPROVE_AND_SIGN", timestamp: "09:45", doctorLabel: BACSI1.name }, "approved"]];
    for (const [action, expected] of steps) {
      wf = transitionCaseWorkflow(wf, action).state;
      assert.equal(wf.workflowStatus, expected);
    }
    const docxRes = await exportApprovedCaseDocx({ user: BACSI1, body: { caseId: "CA-001", workflowStatus: wf.workflowStatus, approvalConfirmed: wf.approvalConfirmed, approvedAt: wf.approvedAt, approvedBy: "Kẻ giả mạo", patientName: "Trần Thị Mai", mergedDraft: wf.mergedDraft, labItems: labRes.body.items } });
    assert.equal(docxRes.status, 200);
    const xml = extractDocxXml(docxRes.buffer);
    assert.ok(xml.includes("CA-001") && !xml.includes("[Nguồn:") && xml.includes(BACSI1.name));
    assert.equal(xml.includes("0912345678") || xml.includes("Trần Thị Mai") || xml.includes("Kẻ giả mạo"), false);
  });

  test("2. Cách ly phân quyền 2 chiều Bác sĩ <-> Quản trị viên (T1, T3..T8)", async () => {
    clearAdminAuditEventsForTest();
    await assertAllCaseServicesForbidden(BACSI1, "CA-004");
    let dbCalls = 0;
    const hitDb = async () => { dbCalls += 1; return { ok: true, users: [], sessions: [], user: {}, revokedCount: 0 }; };
    const spyDeps = { queryAdminUsersAndSessions: hitDb, insertManagedUser: hitDb, updateManagedUserRole: hitDb, revokeManagedUserSessions: hitDb };
    assert.equal((await getAdminOverviewForUser({ actor: BACSI1, deps: spyDeps })).status, 403);
    assert.equal((await createUserByAdmin({ actor: BACSI1, body: {}, deps: spyDeps })).status, 403);
    assert.equal((await patchUserByAdmin({ actor: BACSI1, body: {}, deps: spyDeps })).status, 403);
    const origNow = Date.now;
    Date.now = () => 1700000000000;
    // Dùng email khác nhau cho từng lần thử để kiểm tra bộ đệm vòng 50 bản ghi và id duy nhất trong cùng 1ms (tránh bị lọc trùng 3 giây)
    try { for (let i = 0; i < 52; i += 1) await getAdminOverviewForUser({ actor: { ...BACSI1, email: `bacsi-flood-${i}@demo.local` }, deps: spyDeps }); } finally { Date.now = origNow; }
    assert.equal(dbCalls, 0);
    const alerts = listAdminAuditEvents();
    assert.equal(alerts.length, 50);
    assert.equal(alerts.every((e) => e.tone === "alert") && new Set(alerts.map((e) => e.id)).size === 50, true);
    assert.equal(listCasesForUser(ADMIN).body.cases.length, 0);
    await assertAllCaseServicesForbidden(ADMIN, "CA-001");
    const mockOverview = async () => ({ users: [{ id: ADMIN.id, name: ADMIN.name, email: ADMIN.email, role: "admin", password: "SECRET_HASH", emailVerified: true }], sessions: [{ id: "s1", userId: ADMIN.id, token: "SECRET_TOKEN", expiresAt: new Date(Date.now() + 60_000).toISOString() }] });
    const adminRes = await getAdminOverviewForUser({ actor: ADMIN, deps: { queryAdminUsersAndSessions: mockOverview } });
    assert.equal(adminRes.status, 200);
    const json = JSON.stringify(adminRes.body);
    assert.equal(json.includes("password") || json.includes("token") || json.includes("SECRET_HASH") || json.includes("SECRET_TOKEN"), false);
  });

  test("3. Quét tĩnh quy chuẩn kiến trúc & bảo mật toàn dự án (T0..T9)", () => {
    for (const cfg of ["tailwind.config.js", "tailwind.config.mjs", "tailwind.config.ts"]) assert.equal(fs.existsSync(path.join(ROOT_DIR, cfg)), false);
    for (const rel of T9_FILES) assert.ok(fs.readFileSync(path.join(ROOT_DIR, rel), "utf8").split(/\r?\n/).length < 200, `Quá 200 dòng: ${rel}`);
    for (const dir of ["app", "components", "hooks", "lib", "scripts", "test"]) {
      for (const file of walkFiles(path.join(ROOT_DIR, dir))) assert.equal(/\.(ts|tsx)$/.test(file), false, `Không được có file TS: ${file}`);
    }
    const proxySrc = fs.readFileSync(path.join(ROOT_DIR, "proxy.js"), "utf8");
    assert.ok(proxySrc.includes('pathname === "/_next"') && proxySrc.includes("/_next/") && proxySrc.includes("/favicon.ico") && proxySrc.includes("_next(?:/|$)"));
    assert.ok(fs.readFileSync(path.join(ROOT_DIR, "docker-compose.yml"), "utf8").includes("127.0.0.1:5432:5432"));
    const envEx = fs.readFileSync(path.join(ROOT_DIR, ".env.example"), "utf8");
    assert.ok(envEx.includes("ANTHROPIC_MERGE_MODEL=") && envEx.includes("GEMINI_MERGE_MODEL="));
    const sonioxRoute = fs.readFileSync(path.join(ROOT_DIR, "app/api/soniox-key/route.js"), "utf8");
    assert.ok(sonioxRoute.indexOf("getSessionUser(") < sonioxRoute.indexOf("validateSonioxKeyRequest(") && sonioxRoute.indexOf('user.role !== "doctor"') < sonioxRoute.indexOf("validateSonioxKeyRequest("));
    const adminPage = fs.readFileSync(path.join(ROOT_DIR, "app/admin/page.js"), "utf8");
    assert.ok(adminPage.indexOf("if (!canAccessAdmin(user))") < adminPage.indexOf("recordAdminAuditEvent(") && adminPage.indexOf("recordAdminAuditEvent(") < adminPage.indexOf("AdminAccessDeniedView user=") && adminPage.indexOf("AdminAccessDeniedView user=") < adminPage.indexOf("getAdminOverviewForUser("));
    const accountsPanel = fs.readFileSync(path.join(ROOT_DIR, "components/admin/accounts-panel.js"), "utf8");
    assert.ok(accountsPanel.includes("w-full min-w-0") && accountsPanel.includes("sm:flex-1") && accountsPanel.includes("break-words"));
    const readme = fs.readFileSync(path.join(ROOT_DIR, "README.md"), "utf8");
    assert.ok(readme.includes("docker compose up -d") && readme.includes("DEMO_MODE=false") && readme.includes("Phần CHẠY THẬT") && readme.includes("| 8. Khu Quản trị (`/admin`) |"));
    for (const dir of ["app", "components", "hooks", "lib"]) {
      for (const file of walkFiles(path.join(ROOT_DIR, dir))) {
        const raw = fs.readFileSync(file, "utf8");
        const code = stripJsComments(raw);
        assert.equal(raw.includes("Trần Thị Mai"), false, `Chứa tên mẫu cấm: ${file}`);
        // Cấm console.* trong mã nguồn; ngoại lệ duy nhất: audit-persist.js được 1 console.error với chuỗi cố định (không biến/template)
        const consoleCalls = code.match(/\bconsole\.(?:log|error|warn)\s*\(/g) ?? [];
        const isPersist = path.relative(ROOT_DIR, file).split(path.sep).join("/") === "lib/admin/audit-persist.js";
        assert.equal(consoleCalls.length, isPersist ? 1 : 0, `Chứa console log: ${file}`);
        if (isPersist) assert.ok(/\bconsole\.error\(\s*"[^"`$\\]*"\s*\)/.test(code), "audit-persist.js chỉ được log một chuỗi cố định");
        assert.equal(/\b(?:writeFile(?:Sync)?|createWriteStream)\s*\(/.test(code), false, `Chứa ghi đĩa: ${file}`);
        assert.equal(/\b(?:localStorage|sessionStorage)\b/.test(code), false, `Chứa web storage: ${file}`);
        if (dir === "components" || dir === "hooks") assert.equal(/\bprocess\.env\b/.test(code), false, `Client chứa process.env: ${file}`);
      }
    }
    for (const rel of API_ROUTES) assert.ok(fs.readFileSync(path.join(ROOT_DIR, rel), "utf8").includes('"Cache-Control": "no-store"'), `Thiếu no-store: ${rel}`);
  });
});
