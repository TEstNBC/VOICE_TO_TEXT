// Kiểm thử tĩnh nội dung skill Claude nháp HSBA (T72), ví dụ lọc an toàn và script đóng gói .ps1.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MCP_TOOLS } from "../lib/mcp/tools/index.js";
import { filterSingleLine } from "../lib/claude-draft/draft-line-filter.js";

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

// Trích riêng một mục con "### <tiêu đề>" trong tệp skill
function extractSubSection(markdown, headingPrefix) {
  const escaped = headingPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`###\\s+${escaped}[^\\r\\n]*\\r?\\n([\\s\\S]*?)(?:\\r?\\n###\\s+|\\r?\\n##\\s+|$)`);
  const match = markdown.match(re);
  assert.ok(match, `Skill phải có mục '### ${headingPrefix}'`);
  return match[1].trim();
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
      "[Nguồn: chữ viết tay]",
      "[Nguồn: phiếu xét nghiệm]",
      "[Nguồn: ghi âm]",
    ]) {
      assert.ok(skillText.includes(tag), `Thiếu nhãn nguồn: ${tag}`);
    }
    assert.match(skillText, /không duyệt/i);
  });

  test("phần ví dụ đúng không chứa mg hay viên đi sau một số và khớp bộ lọc dòng máy chủ", () => {
    const goodSection = extractSubSection(skillText, "Ví dụ đúng");
    assert.ok(goodSection.length > 0);
    assert.doesNotMatch(goodSection, /\d[\s.,/]*(?:mg|viên)\b/iu);
    assert.doesNotMatch(goodSection, /\d\s*(?:mg|viên)/iu);

    // Mọi dòng ví dụ đúng phải qua được bộ lọc an toàn của máy chủ; mọi dòng ví dụ sai phải bị chặn
    const goodLines = [...goodSection.matchAll(/`(- [^`]+)`/g)].map((m) => m[1]);
    assert.ok(goodLines.length >= 3 && goodLines.length <= 4, "Phải có 3–4 dòng ví dụ đúng");
    for (const line of goodLines) {
      assert.notEqual(
        filterSingleLine(line),
        null,
        `Dòng ví dụ đúng lại bị bộ lọc máy chủ chặn: ${line}`
      );
    }

    const badSection = extractSubSection(skillText, "Ví dụ sai");
    const badLines = [...badSection.matchAll(/`(- [^`]+)`/g)].map((m) => m[1]);
    assert.equal(badLines.length, 3, "Phải có đúng 3 dòng ví dụ sai");
    for (const line of badLines) {
      assert.equal(
        filterSingleLine(line),
        null,
        `Dòng ví dụ sai lại lọt qua bộ lọc máy chủ: ${line}`
      );
    }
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
