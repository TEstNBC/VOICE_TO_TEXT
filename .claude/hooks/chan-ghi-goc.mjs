// Hook PreToolUse chặn cứng (exit 2) khi AI định ghi hoặc tạo tệp lẻ ngay ở thư mục gốc dự án.
// Chỉ cho phép ghi ở gốc với danh sách ngoại lệ bắt buộc; mọi tệp khác phải vào đúng thư mục quy định.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ALLOWED_ROOT_FILES = new Set([
  "README.md",
  "AGENTS.md",
  "CLAUDE.md",
  "LICENSE",
  "package.json",
  "package-lock.json",
  "next.config.mjs",
  "next.config.js",
  "jsconfig.json",
  "tsconfig.json",
  "eslint.config.mjs",
  "proxy.js",
  "drizzle.config.js",
  "docker-compose.yml",
  "docker-compose.yaml",
  "Dockerfile",
  "Makefile",
  ".gitignore",
  ".env.example",
]);

// Kiểm tra đường dẫn tệp sắp ghi có vi phạm luật cấm xả tệp ở gốc dự án hay không
export function checkRootWritePlacement(rawFilePath, rootDir) {
  if (typeof rawFilePath !== "string" || !rawFilePath.trim()) {
    return { allowed: true };
  }
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, rawFilePath.trim());
  const rel = path.relative(resolvedRoot, resolvedTarget);

  // Bỏ qua nếu là chính thư mục gốc, đường dẫn ngoài repo hoặc đã nằm trong một thư mục con
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || rel.includes(path.sep)) {
    return { allowed: true };
  }

  if (ALLOWED_ROOT_FILES.has(rel)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    fileName: rel,
    message:
      `Chặn: không tạo "${rel}" ở gốc dự án.\n` +
      "Đặt vào docs/<nhóm>/ (01-tong-quan..99-ghi-chu), assets/, data/, scripts/, drizzle/ hoặc tmp/\n" +
      "theo .claude/rules/docs/docs-placement.md và .claude/rules/docs/asset-placement.md.",
  };
}

// Đọc JSON PreToolUse từ stdin khi chạy trực tiếp làm hook của Claude Code
function runCliHook() {
  let payload = {};
  try {
    const raw = fs.readFileSync(0, "utf8");
    if (raw.trim()) payload = JSON.parse(raw);
  } catch {
    process.exit(0);
  }

  const toolInput = payload?.tool_input ?? {};
  const targetPath = toolInput.file_path ?? toolInput.path ?? toolInput.notebook_path ?? "";
  const rootDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const verdict = checkRootWritePlacement(targetPath, rootDir);

  if (!verdict.allowed) {
    process.stderr.write(`${verdict.message}\n`);
    process.exit(2);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  runCliHook();
}
