// Kiểm thử tĩnh nội dung skill Claude nháp HSBA (T72), frontmatter và script đóng gói .ps1.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MCP_TOOLS } from "../lib/mcp/tools/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_PATH = path.join(ROOT, "docs", "05-mau", "skill-claude-hsba.md");
const SCRIPT_PATH = path.join(ROOT, "scripts", "dong-goi-skill-claude.ps1");

const skillText = readFileSync(SKILL_PATH, "utf8");
const scriptText = readFileSync(SCRIPT_PATH, "utf8");

// Tách khối frontmatter YAML ở đầu tệp skill để kiểm tra đúng 2 khoá name và description
function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  assert.ok(match, "Skill phải mở đầu bằng khối frontmatter YAML");
  const entries = [];
  for (const rawLine of match[1].split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const idx = rawLine.indexOf(":");
    assert.ok(idx > 0, `Dòng frontmatter không hợp lệ: ${rawLine}`);
    entries.push([rawLine.slice(0, idx).trim(), rawLine.slice(idx + 1).trim()]);
  }
  return entries;
}

describe("T72: skill Claude nháp HSBA Việt Y", () => {
  test("frontmatter đúng 2 khoá: name: hsba-viet-y và description không rỗng, dưới 600 ký tự", () => {
    const entries = parseFrontmatter(skillText);
    assert.deepEqual(
      entries.map(([key]) => key),
      ["name", "description"]
    );
    const map = Object.fromEntries(entries);
    assert.equal(map.name, "hsba-viet-y");
    assert.ok(map.description.length > 0, "description không được rỗng");
    assert.ok(map.description.length < 600, "description phải dưới 600 ký tự");
  });

  test("nhắc đủ 6 tên công cụ lấy động từ lib/mcp/tools/index.js", () => {
    assert.equal(MCP_TOOLS.length, 6);
    for (const tool of MCP_TOOLS) {
      assert.ok(
        skillText.includes(tool.name),
        `Thiếu tên công cụ MCP trong skill: ${tool.name}`
      );
    }
  });

  test("có đủ 3 nhãn nguồn chuẩn và câu khẳng định không duyệt", () => {
    for (const tag of [
      "[Nguồn: ghi chú]",
      "[Nguồn: lời thoại]",
      "[Nguồn: xét nghiệm]",
    ]) {
      assert.ok(skillText.includes(tag), `Thiếu nhãn nguồn: ${tag}`);
    }
    assert.match(skillText, /không duyệt/i);
  });

  test("tệp skill và script đều dưới 200 dòng; script .ps1 ghi mục zip 'hsba-viet-y/SKILL.md' (dấu /)", () => {
    assert.ok(skillText.split(/\r?\n/).length < 200, "Tệp skill phải dưới 200 dòng");
    assert.ok(scriptText.split(/\r?\n/).length < 200, "Script .ps1 phải dưới 200 dòng");
    assert.match(scriptText, /CreateEntryFromFile/);
    assert.ok(scriptText.includes("\"hsba-viet-y/SKILL.md\""), "Mục zip phải dùng dấu /");
    assert.match(scriptText, /-Force\b/);
    assert.ok(scriptText.includes("SKILL.md"));
    assert.ok(scriptText.includes("hsba-viet-y.zip"));
    assert.match(scriptText, /UTF8Encoding.*\$false/);
  });
});
