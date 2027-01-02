// Kiểm thử quy chuẩn tổ chức thư mục dự án (T23):
// 1. Ngăn docs/ 01 -> 99 và bảng index docs/README.md có đủ 1 dòng cho mọi tệp.
// 2. Thư mục gốc chỉ chứa tệp khung bắt buộc (ALLOWED_ROOT_FILES).
// 3. Hook PreToolUse (.claude/hooks/chan-ghi-goc.mjs) chặn cứng (exit 2) tệp lạ ở gốc.
// 4. Script scripts/sync-ai-config.mjs đồng bộ chính xác từ .claude/ sang .agents/ và .codex/.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ALLOWED_ROOT_FILES, checkRootWritePlacement } from "../.claude/hooks/chan-ghi-goc.mjs";
import { syncAiConfig } from "../scripts/sync-ai-config.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_DOC_BUCKETS = [
  "01-tong-quan",
  "02-ky-thuat",
  "03-san-pham",
  "04-van-hanh",
  "05-mau",
  "06-design",
  "99-ghi-chu",
];

// Duyệt đệ quy danh sách đường dẫn tương đối (dấu /) của mọi tệp bên trong một thư mục
function listFilesRelative(baseDir, currentDir = baseDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) listFilesRelative(baseDir, full, acc);
    else acc.push(path.relative(baseDir, full).split(path.sep).join("/"));
  }
  return acc;
}

describe("T23 — Tổ chức thư mục chuẩn 01->99, hook chặn ghi gốc và đồng bộ đa AI", () => {
  test("1. docs/ chia đúng ngăn 01->99 (+ giao-viec) và mọi tệp đều có trong index docs/README.md", () => {
    const docsDir = path.join(ROOT_DIR, "docs");
    const subDirs = fs
      .readdirSync(docsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    assert.deepEqual(subDirs, [...EXPECTED_DOC_BUCKETS, "giao-viec"].sort());

    const indexContent = fs.readFileSync(path.join(docsDir, "README.md"), "utf8");
    for (const rel of listFilesRelative(docsDir)) {
      if (rel === "README.md") continue;
      assert.ok(indexContent.includes(`\`${rel}\``), `Thiếu dòng index trong docs/README.md cho tệp: ${rel}`);
    }
  });

  test("2. Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc (không còn tệp lẻ ở gốc)", () => {
    for (const entry of fs.readdirSync(ROOT_DIR, { withFileTypes: true })) {
      const full = path.join(ROOT_DIR, entry.name);
      if (entry.isDirectory() || fs.statSync(full).isDirectory() || entry.name === ".git" || entry.name.startsWith(".env")) continue;
      assert.ok(ALLOWED_ROOT_FILES.has(entry.name), `Tệp lạ không được nằm ở gốc dự án: ${entry.name}`);
    }
  });

  test("3. Hook chan-ghi-goc.mjs chặn exit 2 khi ghi tệp lẻ ở gốc và cho qua exit 0 khi ghi đúng chỗ", () => {
    const blocked = checkRootWritePlacement("bao-cao-final-v2-FIX.html", ROOT_DIR);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.message.includes("bao-cao-final-v2-FIX.html"));
    assert.equal(checkRootWritePlacement("docs/02-ky-thuat/bao-cao.html", ROOT_DIR).allowed, true);
    assert.equal(checkRootWritePlacement("README.md", ROOT_DIR).allowed, true);

    const hookScript = path.join(ROOT_DIR, ".claude/hooks/chan-ghi-goc.mjs");
    const badRun = spawnSync(
      process.execPath,
      [hookScript],
      {
        cwd: ROOT_DIR,
        input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: "bao-cao-final-v2-FIX.html" } }),
        encoding: "utf8",
      },
    );
    assert.equal(badRun.status, 2);
    assert.ok(badRun.stderr.includes('Chặn: không tạo "bao-cao-final-v2-FIX.html" ở gốc dự án.'));

    const goodRun = spawnSync(
      process.execPath,
      [hookScript],
      {
        cwd: ROOT_DIR,
        input: JSON.stringify({ tool_name: "Write", tool_input: { file_path: "docs/02-ky-thuat/bao-cao.html" } }),
        encoding: "utf8",
      },
    );
    assert.equal(goodRun.status, 0);
  });

  test("4. syncAiConfig sinh đủ rules, skills và codex agents từ nguồn .claude/", () => {
    for (const expected of [
      ".agents/rules/docs-docs-placement.md",
      ".agents/rules/docs-asset-placement.md",
      ".agents/skills/giao-viec/SKILL.md",
      ".codex/agents/planner.toml",
      ".codex/agents/reviewer.toml",
      ".codex/agents/tester.toml",
    ]) {
      assert.equal(fs.existsSync(path.join(ROOT_DIR, expected)), true, `Thiếu tệp đồng bộ: ${expected}`);
    }

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ai-sync-test-"));
    try {
      fs.mkdirSync(path.join(tmpRoot, ".claude/rules/docs"), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, ".claude/agents"), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, ".claude/rules/docs/sample.md"), "---\ndescription: Mẫu\n---\nNội dung luật\n");
      fs.writeFileSync(path.join(tmpRoot, ".claude/agents/demo.md"), "---\nname: demo\ndescription: Agent thử\n---\nChỉ đọc.\n");
      const generated = syncAiConfig(tmpRoot);
      assert.deepEqual(generated.sort(), [".agents/rules/docs-sample.md", ".codex/agents/demo.toml"]);
      const toml = fs.readFileSync(path.join(tmpRoot, ".codex/agents/demo.toml"), "utf8");
      assert.ok(toml.includes('name = "demo"') && toml.includes('developer_instructions = "Chỉ đọc."'));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
