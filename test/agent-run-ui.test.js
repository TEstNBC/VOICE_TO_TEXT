// Kiểm thử T29 bước 5c: hàm thuần describeAgentRun (ca 1..4) và kiểm tĩnh giao diện chuỗi agent (ca 5..9).
// Không cần trình duyệt, không gọi mạng; mọi tệp tạo/sửa đều dưới 200 dòng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeAgentRun } from "../lib/agents/agent-run-view.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_AGENTS = [
  ["A1", "Làm sạch lời khám"],
  ["A2", "Đọc phiếu xét nghiệm"],
  ["A3", "Đọc chữ viết tay"],
  ["A4", "Gộp bản nháp"],
  ["A5", "Soát an toàn"],
];
const T29_5C_FILES = [
  "app/page.js",
  "hooks/use-merge-draft.js",
  "lib/agents/agent-run-view.js",
  "components/doctor/agent-run-steps.js",
  "components/doctor/merge-panel.js",
  "components/doctor/doctor-workspace.js",
  "test/agent-run-view.test.js",
  "test/agent-run-ui.test.js",
  "test/agent-run-ui-edge.test.js",
];

// Đọc nội dung tệp theo đường dẫn tương đối tính từ gốc dự án
function readProjectFile(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
}

// Bỏ chú thích dòng và khối để kiểm tĩnh phần mã nguồn thực thi (giống e2e-flow-audit.test.js)
function stripJsComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

// Duyệt đệ quy danh sách tệp trong thư mục (bỏ qua node_modules và .next)
function walkFiles(dirPath, acc = []) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else acc.push(full);
  }
  return acc;
}

describe("T29 bước 5c — Giao diện chuỗi agent (ca 1..9)", () => {
  test("1. describeAgentRun với null, {}, steps rỗng, chuỗi, số, mảng: luôn trả 5 dòng A1..A5 'Bỏ qua', không ném lỗi", () => {
    const inputs = [null, undefined, {}, { steps: [] }, "chuỗi lạ", 2026, false, ["A1", "A2"], { steps: "sai-kieu" }];
    for (const input of inputs) {
      const result = describeAgentRun(input);
      assert.equal(result.degraded, false);
      assert.equal(result.summary, "");
      assert.equal(result.steps.length, 5);
      assert.deepEqual(
        result.steps.map((s) => [s.id, s.label, s.statusLabel, s.tone, s.seconds, s.retried]),
        EXPECTED_AGENTS.map(([id, label]) => [id, label, "Bỏ qua", "muted", null, false])
      );
    }
  });

  test("2. Chuỗi ok đủ 5 bước: đúng nhãn tiếng Việt, statusLabel 'Xong', tone 'ok', làm tròn seconds và retried", () => {
    const result = describeAgentRun({
      status: "ok",
      degraded: false,
      steps: [
        { agentId: "A1", status: "ok", durationMs: 1500, attempts: 1 },
        { agentId: "A2", status: "ok", durationMs: 840, attempts: 2 },
        { agentId: "A3", status: "ok", durationMs: 1260, attempts: 1 },
        { agentId: "A4", status: "ok", durationMs: 3050, attempts: 3 },
        { agentId: "A5", status: "ok", durationMs: 0, attempts: 1 },
      ],
    });
    assert.deepEqual(
      result.steps.map((s) => [s.id, s.label]),
      EXPECTED_AGENTS
    );
    assert.ok(result.steps.every((s) => s.statusLabel === "Xong" && s.tone === "ok"));
    assert.deepEqual(result.steps.map((s) => s.seconds), [1.5, 0.8, 1.3, 3.1, 0]);
    assert.deepEqual(result.steps.map((s) => s.retried), [false, true, false, true, false]);
  });

  test("3. Bước blocked ('Bị chặn'), timeout ('Quá giờ'), error và failed ('Lỗi') đều mang tone 'alert'", () => {
    const result = describeAgentRun({
      status: "error",
      steps: [
        { agentId: "A1", status: "blocked", durationMs: 300, attempts: 1 },
        { agentId: "A2", status: "timeout", durationMs: 15000, attempts: 2 },
        { agentId: "A3", status: "error", durationMs: 200, attempts: 1 },
        { agentId: "A4", status: "failed", durationMs: 450, attempts: 1 },
      ],
    });
    assert.deepEqual(
      result.steps.map((s) => [s.id, s.statusLabel, s.tone]),
      [
        ["A1", "Bị chặn", "alert"],
        ["A2", "Quá giờ", "alert"],
        ["A3", "Lỗi", "alert"],
        ["A4", "Lỗi", "alert"],
        ["A5", "Bỏ qua", "muted"],
      ]
    );
  });

  test("4. degraded: true có câu cảnh báo 'Một số nguồn không được xử lý'; degraded: false không có", () => {
    const degradedRun = describeAgentRun({ degraded: true, steps: [] });
    assert.equal(degradedRun.degraded, true);
    assert.ok(degradedRun.summary.includes("Một số nguồn không được xử lý"));

    const normalRun = describeAgentRun({ degraded: false, steps: [] });
    assert.equal(normalRun.degraded, false);
    assert.equal(normalRun.summary.includes("Một số nguồn không được xử lý"), false);
    assert.equal(normalRun.summary, "");
  });

  test("5. Tĩnh hooks/use-merge-draft.js: endpoint mặc định /api/gop-ho-so, whitelist agentRun, fetch(endpoint), abort và chặn đúp", () => {
    const code = stripJsComments(readProjectFile("hooks/use-merge-draft.js"));
    assert.match(code, /const\s+DEFAULT_MERGE_ENDPOINT\s*=\s*"\/api\/gop-ho-so"/);
    assert.match(code, /useMergeDraft\(\{\s*caseId,\s*endpoint\s*=\s*DEFAULT_MERGE_ENDPOINT/);
    assert.match(code, /function\s+sanitizeAgentRun\s*\(/);
    for (const key of ["status", "degraded", "steps", "agentId", "durationMs", "attempts", "error"]) {
      assert.match(code, new RegExp(`\\b${key}\\b`), `Thiếu khóa whitelist: ${key}`);
    }
    assert.match(code, /\bfetch\(\s*endpoint\s*,/);
    assert.doesNotMatch(code, /\bfetch\(\s*["'`]/);
    assert.match(code, /new\s+AbortController\(\)/);
    assert.match(code, /abortControllerRef\.current\.abort\(\)/);
    assert.match(code, /if\s*\(\s*!caseId\s*\|\|\s*isMergingRef\.current\s*\)\s*return/);
  });

  test("6. Tĩnh app/page.js truyền agentChainEnabled từ isAgentChainEnabled; components/ và hooks/ không chứa process.env", () => {
    const pageCode = stripJsComments(readProjectFile("app/page.js"));
    assert.match(pageCode, /import\s*\{\s*isAgentChainEnabled\s*\}\s*from\s*"@\/lib\/agents\/agent-run-service"/);
    assert.match(pageCode, /const\s+agentChainEnabled\s*=\s*isAgentChainEnabled\(process\.env\)/);
    assert.match(pageCode, /<DoctorWorkspace[\s\S]*?agentChainEnabled=\{agentChainEnabled\}/);

    for (const dir of ["components", "hooks"]) {
      const files = walkFiles(path.join(ROOT_DIR, dir)).filter((f) => f.endsWith(".js"));
      assert.ok(files.length > 0);
      for (const file of files) {
        const clean = stripJsComments(fs.readFileSync(file, "utf8"));
        assert.doesNotMatch(clean, /\bprocess\.env\b/, `Không được dùng process.env ở client: ${file}`);
      }
    }
  });

  test("7. Tĩnh merge-panel.js: giữ nút cũ, chỉ render nút chuỗi khi agentChainEnabled, khóa chéo cả hai nút", () => {
    const code = stripJsComments(readProjectFile("components/doctor/merge-panel.js"));
    assert.ok(code.includes("✦ Gộp vào mẫu Word"));
    assert.ok(code.includes("Đang chạy chuỗi agent..."));
    assert.match(code, /const\s+isBusyMerging\s*=\s*isMerging\s*\|\|\s*isAgentRunning/);
    assert.match(code, /const\s+disableMerge\s*=\s*isBusyMerging\s*\|\|\s*isSourceBusy\s*\|\|\s*isLocked/);
    assert.match(code, /onClick=\{handleClickMerge\}[\s\S]*?disabled=\{disableMerge\}[\s\S]*?✦ Gộp vào mẫu Word/);
    assert.match(code, /\{agentChainEnabled\s*\?\s*\(\s*<button[\s\S]*?onClick=\{handleClickRunAgentChain\}[\s\S]*?disabled=\{disableMerge\}/);
  });

  test("8. Tĩnh doctor-workspace.js: hook thứ hai /api/agent-runs, abortEditingStreams hủy cả hai, mọi file < 200 dòng", () => {
    const code = stripJsComments(readProjectFile("components/doctor/doctor-workspace.js"));
    assert.match(code, /const\s+mergeDraft\s*=\s*useMergeDraft\(\{\s*caseId:\s*currentCaseId,\s*onMerged:/);
    assert.match(code, /const\s+agentChain\s*=\s*useMergeDraft\(\{\s*caseId:\s*currentCaseId,\s*endpoint:\s*"\/api\/agent-runs"/);
    const abortBlock = code.match(/function\s+abortEditingStreams\(\)\s*\{[\s\S]*?\}/)?.[0] ?? "";
    assert.match(abortBlock, /\bmergeDraft\.abortMerge\(\)/);
    assert.match(abortBlock, /\bagentChain\.abortMerge\(\)/);

    for (const rel of T29_5C_FILES) {
      const lineCount = readProjectFile(rel).split(/\r?\n/).length;
      assert.ok(lineCount < 200, `Tệp vượt ngưỡng dưới 200 dòng (${lineCount}): ${rel}`);
    }
  });

  test("9. Tĩnh agent-run-steps.js: bố cục 360px (min-w-0, flex-wrap, break-words), không XSS, không in error thô", () => {
    const code = stripJsComments(readProjectFile("components/doctor/agent-run-steps.js"));
    for (const cls of ["min-w-0", "flex-wrap", "break-words"]) {
      assert.ok(code.includes(cls), `Thiếu lớp co giãn 360px: ${cls}`);
    }
    assert.doesNotMatch(code, /dangerouslySetInnerHTML/);
    assert.match(code, /\{step\.statusLabel\}/);
    assert.doesNotMatch(code, /\.\s*error\b|\[\s*["'`]error["'`]\s*\]/);
  });
});
