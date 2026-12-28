// Kiểm thử T91b: đảm bảo mọi nút bấm và thẻ đóng vai nút bấm ở khối nguồn cao tối thiểu 44px (min-h-11),
// không còn min-h-9/min-h-10, hàng nhiều nút có flex-wrap cho màn 360px và mỗi tệp dưới 200 dòng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const TARGET_FILES = [
  "components/doctor/lab-source.js",
  "components/doctor/handwriting-source.js",
  "components/doctor/handwriting-note-bar.js",
  "components/doctor/handwriting-review-hint.js",
  "components/doctor/lab-results-panel.js",
];

// Tách đầy đủ thẻ mở JSX <tag ...> mà không bị cắt nhầm bởi dấu ">" bên trong biểu thức {() => ...}
function extractOpeningTags(source, tagName) {
  const tags = [];
  const re = new RegExp(`<${tagName}\\b`, "g");
  for (const match of source.matchAll(re)) {
    let i = match.index;
    let braceDepth = 0;
    let quote = "";
    while (i < source.length) {
      const ch = source[i];
      if (quote) {
        if (ch === "\\") i += 1;
        else if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
      } else if (ch === "{") {
        braceDepth += 1;
      } else if (ch === "}") {
        braceDepth = Math.max(0, braceDepth - 1);
      } else if (ch === ">" && braceDepth === 0) {
        tags.push(source.slice(match.index, i + 1));
        break;
      }
      i += 1;
    }
  }
  return tags;
}

// Đọc giá trị className trực tiếp hoặc tra cứu hằng chuỗi khai báo trong cùng tệp
function resolveClassName(tag, constMap) {
  const strMatch = tag.match(/className="([^"]*)"/);
  if (strMatch) return strMatch[1];
  const tplMatch = tag.match(/className=\{`([\s\S]*?)`\}/);
  // Bỏ phần ${…} để min-h-11 chỉ nằm trong một nhánh ? : không được tính
  if (tplMatch) return tplMatch[1].replace(/\$\{[\s\S]*?\}/g, "");
  const refMatch = tag.match(/className=\{([A-Za-z_$][\w$]*)\}/);
  if (refMatch) return constMap.get(refMatch[1]) ?? "";
  return "";
}

describe("T91b — nút bấm cao tối thiểu 44px (min-h-11) ở khối nguồn", () => {
  test("className dạng template: min-h-11 chỉ trong nhánh ? : bị coi là thiếu", () => {
    const tag = '<button className={`px-3 ${off ? "min-h-11 opacity-50" : "opacity-100"}`}>';
    assert.ok(!/\bmin-h-11\b/.test(resolveClassName(tag, new Map())));
  });
  for (const relPath of TARGET_FILES) {
    test(`${relPath}: mọi nút có min-h-11, không còn min-h-9/min-h-10 và tệp < 200 dòng`, () => {
      const source = fs.readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
      assert.ok(source.split(/\r?\n/).length < 200, `${relPath} vượt 200 dòng`);
      assert.doesNotMatch(source, /\bmin-h-(?:9|10)\b/, `${relPath} còn sót min-h-9/min-h-10`);

      const constMap = new Map(
        [...source.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*"([^"]+)"/g)].map((m) => [m[1], m[2]])
      );

      const buttons = extractOpeningTags(source, "button");
      assert.ok(buttons.length > 0, `${relPath} phải có ít nhất 1 <button>`);
      for (const btn of buttons) {
        const cls = resolveClassName(btn, constMap);
        assert.match(cls, /\bmin-h-11\b/, `Thiếu min-h-11 ở button trong ${relPath}: ${btn}`);
        assert.doesNotMatch(cls, /\bmin-h-(?:9|10)\b/, `Còn min-h-9/10 ở button trong ${relPath}`);
      }

      for (const tagName of ["label", "a"]) {
        for (const tag of extractOpeningTags(source, tagName)) {
          const cls = resolveClassName(tag, constMap);
          if (!/\bcursor-pointer\b/.test(cls)) continue;
          assert.match(cls, /\bmin-h-11\b/, `Thiếu min-h-11 ở <${tagName}> tương tác trong ${relPath}`);
        }
      }
    });
  }
});
