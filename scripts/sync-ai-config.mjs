// Sinh cấu hình cho Antigravity (.agents/) và Codex (.codex/) từ nguồn duy nhất .claude/
// Ánh xạ chuẩn:
//   .claude/skills/*           -> .agents/skills/*
//   .claude/commands/**/*.md   -> .agents/skills/<name>/SKILL.md
//   .claude/rules/<g>/<r>.md   -> .agents/rules/<g>-<r>.md
//   .claude/agents/*.md        -> .codex/agents/*.toml

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GENERATED_MARKER = "AUTO-GENERATED từ .claude/ bởi scripts/sync-ai-config.mjs — KHÔNG SỬA TAY";

// Đọc tệp Markdown có YAML frontmatter đơn giản (--- ... ---) thành { meta, body }
export function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { meta: {}, body: normalized.trim(), raw: normalized };
  }
  const endIdx = normalized.indexOf("\n---\n", 4);
  if (endIdx === -1) {
    return { meta: {}, body: normalized.trim(), raw: normalized };
  }
  const yamlBlock = normalized.slice(4, endIdx);
  const meta = {};
  for (const line of yamlBlock.split("\n")) {
    const sep = line.indexOf(":");
    if (sep > 0) {
      const key = line.slice(0, sep).trim();
      const val = line.slice(sep + 1).trim().replace(/^["']|["']$/g, "");
      meta[key] = val;
    }
  }
  return { meta, body: normalized.slice(endIdx + 5).trim(), raw: normalized };
}

// Chèn nhãn AUTO-GENERATED vào tệp Markdown mà không làm hỏng YAML frontmatter đầu tệp
function stampMarkdown(raw, sourceRel) {
  const banner = `<!-- ${GENERATED_MARKER} (nguồn: ${sourceRel}) -->`;
  const normalized = raw.replace(/\r\n/g, "\n");
  if (normalized.startsWith("---\n")) {
    const endIdx = normalized.indexOf("\n---\n", 4);
    if (endIdx !== -1) {
      const head = normalized.slice(0, endIdx + 5);
      const rest = normalized.slice(endIdx + 5).replace(/^\n+/, "");
      return `${head}\n${banner}\n\n${rest}`;
    }
  }
  return `${banner}\n\n${normalized}`;
}

// Duyệt đệ quy tất cả tệp trong một thư mục (trả về đường dẫn tương đối dùng dấu /)
function listRelativeFiles(baseDir, currentDir = baseDir, acc = []) {
  if (!fs.existsSync(currentDir)) return acc;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      listRelativeFiles(baseDir, full, acc);
    } else {
      acc.push(path.relative(baseDir, full).split(path.sep).join("/"));
    }
  }
  return acc;
}

// Xóa các tệp cũ do chính script này sinh ra trước khi đồng bộ lượt mới
function cleanGeneratedFiles(targetDir) {
  if (!fs.existsSync(targetDir)) return;
  for (const rel of listRelativeFiles(targetDir)) {
    const full = path.join(targetDir, rel);
    const content = fs.readFileSync(full, "utf8");
    if (content.includes(GENERATED_MARKER)) {
      fs.unlinkSync(full);
    }
  }
}

// Đồng bộ toàn bộ rules, skills, commands và agents từ .claude/ sang .agents/ & .codex/
export function syncAiConfig(rootDir) {
  const claudeDir = path.join(rootDir, ".claude");
  const agentsDir = path.join(rootDir, ".agents");
  const codexAgentsDir = path.join(rootDir, ".codex", "agents");
  const written = [];

  // 1. Rules: .claude/rules/<g>/<r>.md -> .agents/rules/<g>-<r>.md
  const rulesSrcDir = path.join(claudeDir, "rules");
  const rulesOutDir = path.join(agentsDir, "rules");
  cleanGeneratedFiles(rulesOutDir);
  for (const rel of listRelativeFiles(rulesSrcDir)) {
    if (!rel.endsWith(".md")) continue;
    const flatName = rel.replace(/\//g, "-");
    const outPath = path.join(rulesOutDir, flatName);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const raw = fs.readFileSync(path.join(rulesSrcDir, rel), "utf8");
    fs.writeFileSync(outPath, stampMarkdown(raw, `.claude/rules/${rel}`), "utf8");
    written.push(path.relative(rootDir, outPath).split(path.sep).join("/"));
  }

  // 2. Skills: .claude/skills/* -> .agents/skills/*
  const skillsSrcDir = path.join(claudeDir, "skills");
  const skillsOutDir = path.join(agentsDir, "skills");
  cleanGeneratedFiles(skillsOutDir);
  for (const rel of listRelativeFiles(skillsSrcDir)) {
    const outPath = path.join(skillsOutDir, rel);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const raw = fs.readFileSync(path.join(skillsSrcDir, rel), "utf8");
    const outContent = rel.endsWith(".md") ? stampMarkdown(raw, `.claude/skills/${rel}`) : raw;
    fs.writeFileSync(outPath, outContent, "utf8");
    written.push(path.relative(rootDir, outPath).split(path.sep).join("/"));
  }

  // 3. Commands (nếu có): .claude/commands/**/*.md -> .agents/skills/<name>/SKILL.md
  const commandsSrcDir = path.join(claudeDir, "commands");
  for (const rel of listRelativeFiles(commandsSrcDir)) {
    if (!rel.endsWith(".md")) continue;
    const cmdName = rel.replace(/\.md$/, "").replace(/\//g, "-");
    const outPath = path.join(skillsOutDir, cmdName, "SKILL.md");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const raw = fs.readFileSync(path.join(commandsSrcDir, rel), "utf8");
    const { meta, body } = parseFrontmatter(raw);
    const front = `---\nname: ${meta.name || cmdName}\ndescription: ${meta.description || `Lệnh ${cmdName}`}\n---\n`;
    fs.writeFileSync(outPath, stampMarkdown(`${front}\n${body}\n`, `.claude/commands/${rel}`), "utf8");
    written.push(path.relative(rootDir, outPath).split(path.sep).join("/"));
  }

  // 4. Agents: .claude/agents/*.md -> .codex/agents/*.toml
  const agentsSrcDir = path.join(claudeDir, "agents");
  cleanGeneratedFiles(codexAgentsDir);
  for (const rel of listRelativeFiles(agentsSrcDir)) {
    if (!rel.endsWith(".md") || rel.includes("/")) continue;
    const baseName = path.basename(rel, ".md");
    const raw = fs.readFileSync(path.join(agentsSrcDir, rel), "utf8");
    const { meta, body } = parseFrontmatter(raw);
    const tomlLines = [
      `# ${GENERATED_MARKER} (nguồn: .claude/agents/${rel})`,
      `name = ${JSON.stringify(meta.name || baseName)}`,
      `description = ${JSON.stringify(meta.description || "")}`,
      `developer_instructions = ${JSON.stringify(body)}`,
      "",
    ];
    fs.mkdirSync(codexAgentsDir, { recursive: true });
    const outPath = path.join(codexAgentsDir, `${baseName}.toml`);
    fs.writeFileSync(outPath, tomlLines.join("\n"), "utf8");
    written.push(path.relative(rootDir, outPath).split(path.sep).join("/"));
  }

  return written;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const files = syncAiConfig(rootDir);
  process.stdout.write(`Đã đồng bộ ${files.length} tệp từ .claude/:\n- ${files.join("\n- ")}\n`);
}
