// Kiểm thử T114 (giao diện): nút "Soạn nháp bằng FPT (thử)" — kiểm tĩnh mã nguồn và hàm gọi API với fetch giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  composeDraftWithFptRequest,
  FPT_COMPOSE_DEFAULT_ERROR,
  FPT_COMPOSE_NETWORK_ERROR,
} from "../lib/claude-draft/fpt-compose-client.js";
import { CLAUDE_DRAFT_REFRESH_EVENT, requestClaudeDraftRefresh } from "../lib/claude-draft/refresh-event.js";

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
// Bỏ chú thích để các kiểm tra "không có" không bị lừa bởi comment
const readCode = (rel) => read(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const NEW_FILES = [
  "components/doctor/fpt-draft-button.js",
  "components/doctor/claude-chrome-header.js",
  "hooks/use-fpt-draft.js",
  "lib/claude-draft/fpt-compose-client.js",
  "lib/claude-draft/refresh-event.js",
];

describe("T114 — kiểm tĩnh giao diện nút FPT", () => {
  test("cờ đi từ app/page.js qua doctor-workspace tới panel; cờ tắt thì không dựng nút", () => {
    assert.match(read("app/page.js"), /fptDraftEnabled=\{isFptDraftEnabled\(process\.env\)\}/);
    assert.match(read("app/page.js"), /@\/lib\/fpt-draft\/fpt-draft-mode/);
    assert.match(read("components/doctor/doctor-workspace.js"), /fptDraftEnabled=\{fptDraftEnabled\}/);
    const panel = read("components/doctor/claude-chrome-panel.js");
    assert.match(panel, /fptDraftEnabled = false/);
    assert.match(panel, /\{fptDraftEnabled \? \(\s*<FptDraftButton[^>]*isLocked=\{isLocked\}[^>]*isSourceBusy=\{isSourceBusy\}[^>]*isRecordingBusy=\{isRecordingBusy\}/);
  });

  test("nút cao 44px, vừa màn 360px, có aria-busy và dòng lưu ý dữ liệu giả", () => {
    const btn = read("components/doctor/fpt-draft-button.js");
    assert.match(btn, /min-h-11/);
    assert.match(btn, /w-full[^`"]*sm:w-auto/);
    assert.match(btn, /flex-wrap/);
    assert.match(btn, /break-words/);
    assert.match(btn, /aria-busy=\{isComposing\}/);
    assert.match(btn, /Soạn nháp bằng FPT \(thử\)/);
    assert.match(btn, /Thử nghiệm: chỉ dữ liệu giả, nháp do FPT soạn, bác sĩ rà soát kỹ/);
  });

  test("nút bị khóa khi ca khóa, đang ghi âm, đang đọc nguồn hoặc đang soạn", () => {
    const btn = read("components/doctor/fpt-draft-button.js");
    assert.match(btn, /const blocked = isLocked \|\| isSourceBusy \|\| isRecordingBusy;/);
    assert.match(btn, /const disabled = blocked \|\| isComposing;/);
    assert.match(btn, /disabled=\{disabled\}/);
  });

  test("hook gọi lại cơ chế tải nháp sẵn có sau khi soạn xong; tab Nháp từ Claude nghe tín hiệu", () => {
    const hook = read("hooks/use-fpt-draft.js");
    assert.match(hook, /requestClaudeDraftRefresh\(caseId\)/);
    assert.match(hook, /Nháp từ Claude/);
    const draftHook = read("hooks/use-claude-draft.js");
    assert.match(draftHook, /CLAUDE_DRAFT_REFRESH_EVENT/);
    assert.match(draftHook, /getCtrl\(\)\.reload\(caseId\)/);
  });

  test("gọi đúng /api/nhap-fpt bằng POST JSON same-origin", () => {
    const client = read("lib/claude-draft/fpt-compose-client.js");
    assert.match(client, /"\/api\/nhap-fpt"/);
    assert.match(client, /method: "POST"/);
    assert.match(client, /"Content-Type": "application\/json"/);
    assert.match(client, /credentials: "same-origin"/);
  });

  test("không console.*, không lưu trình duyệt, không thêm thư viện, dưới 200 dòng", () => {
    for (const rel of [...NEW_FILES, "components/doctor/claude-chrome-panel.js", "components/doctor/doctor-workspace.js", "hooks/use-claude-draft.js", "app/page.js"]) {
      assert.ok(read(rel).split(/\r?\n/).length < 200, rel);
      assert.doesNotMatch(readCode(rel), /console\.|localStorage|sessionStorage|window\.confirm\(/, rel);
    }
  });
});

describe("T114 — hàm gọi API (fetch giả)", () => {
  const reply = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

  test("200 trả số dòng bị bỏ và gửi đúng yêu cầu", async () => {
    let seen;
    const fetchImpl = async (url, options) => {
      seen = { url, options };
      return { ok: true, status: 200, json: async () => ({ ok: true, removedCount: 3, link: "/?ca=CA-001&tab=claude" }) };
    };
    const res = await composeDraftWithFptRequest({ caseId: "CA-001", fetchImpl });
    assert.deepEqual(res, { ok: true, status: 200, removedCount: 3 });
    assert.equal(seen.url, "/api/nhap-fpt");
    assert.equal(seen.options.method, "POST");
    assert.equal(seen.options.credentials, "same-origin");
    assert.deepEqual(JSON.parse(seen.options.body), { caseId: "CA-001" });
  });

  test("lỗi có error thì giữ nguyên câu của server; thiếu thì dùng câu chung", async () => {
    const a = await composeDraftWithFptRequest({ caseId: "CA-001", fetchImpl: reply(502, { error: "FPT đang bận." }) });
    assert.deepEqual(a, { ok: false, status: 502, error: "FPT đang bận." });
    const b = await composeDraftWithFptRequest({ caseId: "CA-001", fetchImpl: reply(500, {}) });
    assert.equal(b.error, FPT_COMPOSE_DEFAULT_ERROR);
    const c = await composeDraftWithFptRequest({ caseId: "CA-001", fetchImpl: reply(200, { ok: false }) });
    assert.equal(c.ok, false);
  });

  test("lỗi mạng và phản hồi không phải JSON trả câu cố định, không lộ chi tiết", async () => {
    const net = await composeDraftWithFptRequest({ caseId: "CA-001", fetchImpl: async () => { throw new Error("secret-host:5432"); } });
    assert.deepEqual(net, { ok: false, status: 0, error: FPT_COMPOSE_NETWORK_ERROR });
    const bad = await composeDraftWithFptRequest({
      caseId: "CA-001",
      fetchImpl: async () => ({ ok: false, status: 403, json: async () => { throw new Error("x"); } }),
    });
    assert.equal(bad.error, FPT_COMPOSE_DEFAULT_ERROR);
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
