// Kiểm thử T116 (giao diện): nút/ô chọn nhà cung cấp soạn nháp — kiểm tĩnh mã nguồn và hàm gọi API với fetch giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  composeDraftWithProviderRequest,
  AI_COMPOSE_DEFAULT_ERROR,
  AI_COMPOSE_NETWORK_ERROR,
} from "../lib/claude-draft/ai-compose-client.js";
import { CLAUDE_DRAFT_REFRESH_EVENT, requestClaudeDraftRefresh } from "../lib/claude-draft/refresh-event.js";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
// Bỏ chú thích để các kiểm tra "không có" không bị lừa bởi comment
const readCode = (rel) => read(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const NEW_FILES = [
  "components/doctor/ai-draft-button.js",
  "components/doctor/claude-chrome-header.js",
  "hooks/use-ai-draft.js",
  "lib/claude-draft/ai-compose-client.js",
  "lib/claude-draft/refresh-event.js",
];

describe("T116 — kiểm tĩnh giao diện chọn nhà cung cấp", () => {
  test("danh sách đi từ app/page.js qua doctor-workspace tới panel; rỗng thì không dựng nút", () => {
    assert.match(read("app/page.js"), /draftProviders=\{listAvailableDraftProviders\(process\.env\)\}/);
    assert.match(read("app/page.js"), /@\/lib\/draft-providers/);
    assert.match(read("components/doctor/doctor-workspace.js"), /draftProviders=\{draftProviders\}/);
    const panel = read("components/doctor/claude-chrome-panel.js");
    assert.match(panel, /draftProviders = \[\]/);
    assert.match(panel, /\{draftProviders\.length > 0 \? \(\s*<AiDraftButton[^>]*providers=\{draftProviders\}[^>]*isLocked=\{isLocked\}[^>]*isSourceBusy=\{isSourceBusy\}[^>]*isRecordingBusy=\{isRecordingBusy\}/);
    for (const rel of ["app/page.js", "components/doctor/doctor-workspace.js", "components/doctor/claude-chrome-panel.js"]) {
      assert.doesNotMatch(read(rel), /fptDraftEnabled|isFptDraftEnabled/, rel);
    }
  });

  test("nút 0/1/nhiều nhà: không hiện / chỉ nút / có <select> nhãn 'Soạn nháp bằng'", () => {
    const btn = read("components/doctor/ai-draft-button.js");
    assert.match(btn, /if \(!current\) return null;/);
    assert.match(btn, /list\.length > 1 \? \(/);
    assert.match(btn, /<select[^>]*value=\{current\.name\}/);
    assert.match(btn, /Soạn nháp bằng\s*\n\s*<select/);
    assert.match(btn, /list\.map\(\(p\) => \(\s*<option key=\{p\.name\} value=\{p\.name\}>\{p\.label\}/);
    assert.match(btn, /list\.find\(\(p\) => p\.name === picked\) \?\? list\[0\]/);
    assert.match(btn, /`Soạn nháp bằng \$\{current\.label\} \(thử\)`/);
  });

  test("nút và ô chọn cao 44px, vừa màn 360px, có aria-busy và dòng lưu ý theo nhãn", () => {
    const btn = read("components/doctor/ai-draft-button.js");
    assert.equal((btn.match(/min-h-11/g) || []).length, 2);
    assert.match(btn, /<select[\s\S]*?className="min-h-11 w-full[^"]*sm:w-auto"/);
    assert.match(btn, /w-full[^`"]*sm:w-auto/);
    assert.match(btn, /flex-wrap/);
    assert.match(btn, /break-words/);
    assert.match(btn, /aria-busy=\{isComposing\}/);
    assert.match(btn, /role="alert"/);
    assert.match(btn, /role="status"/);
    assert.match(btn, /Thử nghiệm: chỉ dữ liệu giả, nháp do \$\{label\} soạn, bác sĩ rà soát kỹ/);
    assert.match(btn, /aiDraftNotice\(current\.label\)/);
  });

  test("lựa chọn chỉ nằm trong state React, mặc định nhà đầu danh sách", () => {
    const btn = read("components/doctor/ai-draft-button.js");
    assert.match(btn, /useState\(""\)/);
    assert.match(btn, /onChange=\{\(event\) => setPicked\(event\.target\.value\)\}/);
  });

  test("nút bị khóa khi ca khóa, đang ghi âm, đang đọc nguồn hoặc đang soạn", () => {
    const btn = read("components/doctor/ai-draft-button.js");
    assert.match(btn, /const blocked = isLocked \|\| isSourceBusy \|\| isRecordingBusy;/);
    assert.match(btn, /const disabled = blocked \|\| isComposing;/);
    assert.match(btn, /<button[\s\S]*?disabled=\{disabled\}/);
  });

  test("hook gửi provider, gọi lại cơ chế tải nháp sau khi soạn xong; tab Nháp từ Claude nghe tín hiệu", () => {
    const hook = read("hooks/use-ai-draft.js");
    assert.match(hook, /composeDraftWithProviderRequest\(\{ caseId, provider \}\)/);
    assert.match(hook, /requestClaudeDraftRefresh\(caseId\)/);
    assert.match(hook, /Nháp từ Claude/);
    const draftHook = read("hooks/use-claude-draft.js");
    assert.match(draftHook, /CLAUDE_DRAFT_REFRESH_EVENT/);
    assert.match(draftHook, /getCtrl\(\)\.reload\(caseId\)/);
  });

  test("gọi đúng /api/nhap-ai bằng POST JSON same-origin, kèm provider", () => {
    const client = read("lib/claude-draft/ai-compose-client.js");
    assert.match(client, /"\/api\/nhap-ai"/);
    assert.doesNotMatch(client, /nhap-fpt/);
    assert.match(client, /method: "POST"/);
    assert.match(client, /"Content-Type": "application\/json"/);
    assert.match(client, /credentials: "same-origin"/);
    assert.match(client, /JSON\.stringify\(\{ caseId: String\(caseId \?\? ""\), provider: String\(provider \?\? ""\) \}\)/);
  });

  test("tên tệp cũ đã đổi hết, không còn tham chiếu", () => {
    for (const old of ["fpt-draft-button", "use-fpt-draft", "fpt-compose-client"]) {
      assert.equal(fs.existsSync(new URL(`../${old.startsWith("use") ? "hooks" : old.includes("button") ? "components/doctor" : "lib/claude-draft"}/${old}.js`, import.meta.url)), false, old);
    }
  });

  test("không console.*, không lưu trình duyệt, không thêm thư viện, dưới 200 dòng", () => {
    for (const rel of [...NEW_FILES, "components/doctor/claude-chrome-panel.js", "components/doctor/doctor-workspace.js", "hooks/use-claude-draft.js", "app/page.js"]) {
      assert.ok(read(rel).split(/\r?\n/).length < 200, rel);
      assert.doesNotMatch(readCode(rel), /console\.|localStorage|sessionStorage|window\.confirm\(/, rel);
    }
  });
});

describe("T116 — hàm gọi API (fetch giả)", () => {
  const reply = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

  test("200 trả số dòng bị bỏ và gửi đúng yêu cầu", async () => {
    let seen;
    const fetchImpl = async (url, options) => {
      seen = { url, options };
      return { ok: true, status: 200, json: async () => ({ ok: true, provider: "gemini", label: "Google Gemini", removedCount: 3, link: "/?ca=CA-001&tab=claude" }) };
    };
    const res = await composeDraftWithProviderRequest({ caseId: "CA-001", provider: "gemini", fetchImpl });
    assert.deepEqual(res, { ok: true, status: 200, removedCount: 3, label: "Google Gemini" });
    assert.equal(seen.url, "/api/nhap-ai");
    assert.equal(seen.options.method, "POST");
    assert.equal(seen.options.credentials, "same-origin");
    assert.deepEqual(JSON.parse(seen.options.body), { caseId: "CA-001", provider: "gemini" });
  });

  test("lỗi có error thì giữ nguyên câu của server; thiếu thì dùng câu chung", async () => {
    const a = await composeDraftWithProviderRequest({ caseId: "CA-001", provider: "fpt-llm", fetchImpl: reply(502, { error: "FPT đang bận." }) });
    assert.deepEqual(a, { ok: false, status: 502, error: "FPT đang bận." });
    const b = await composeDraftWithProviderRequest({ caseId: "CA-001", provider: "fpt-llm", fetchImpl: reply(500, {}) });
    assert.equal(b.error, AI_COMPOSE_DEFAULT_ERROR);
    const c = await composeDraftWithProviderRequest({ caseId: "CA-001", provider: "fpt-llm", fetchImpl: reply(200, { ok: false }) });
    assert.equal(c.ok, false);
  });

  test("lỗi mạng và phản hồi không phải JSON trả câu cố định, không lộ chi tiết", async () => {
    const net = await composeDraftWithProviderRequest({ caseId: "CA-001", fetchImpl: async () => { throw new Error("secret-host:5432"); } });
    assert.deepEqual(net, { ok: false, status: 0, error: AI_COMPOSE_NETWORK_ERROR });
    const bad = await composeDraftWithProviderRequest({
      caseId: "CA-001",
      fetchImpl: async () => ({ ok: false, status: 403, json: async () => { throw new Error("x"); } }),
    });
    assert.equal(bad.error, AI_COMPOSE_DEFAULT_ERROR);
  });

  test("tín hiệu tải lại chỉ mang mã ca", () => {
    const events = [];
    const target = { dispatchEvent: (e) => events.push(e) };
    assert.equal(requestClaudeDraftRefresh("CA-001", target), true);
    assert.equal(events[0].type, CLAUDE_DRAFT_REFRESH_EVENT);
    assert.deepEqual(events[0].detail, { caseId: "CA-001" });
    assert.equal(requestClaudeDraftRefresh("CA-001", null), false);
  });
});
