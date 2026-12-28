// Kiểm tĩnh T91c: mọi nút bấm ở khối nháp và duyệt cao tối thiểu 44px (min-h-11).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TARGET_FILES = [
  "components/doctor/speech-export-tools.js",
  "components/doctor/doctor-note-source.js",
  "components/doctor/draft-mode-tabs.js",
  "components/doctor/draft-offer.js",
  "components/doctor/review-panel.js",
];

// Thay thế biến hằng chuỗi nội bộ (ví dụ ${buttonClass}) bằng giá trị khai báo trong cùng tệp
function resolveClassConstants(src, rawClass) {
  return rawClass.replace(/\$\{(\w+)\}/g, (full, ident) => {
    const constMatch = src.match(
      new RegExp(`\\bconst\\s+${ident}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\`([^\`]*)\`)`)
    );
    return constMatch ? constMatch[1] ?? constMatch[2] ?? constMatch[3] ?? full : full;
  })
    // Biểu thức khác (ví dụ ? :) bị bỏ: min-h-11 chỉ ở một nhánh không được tính
    .replace(/\$\{[\s\S]*?\}/g, "");
}

describe("T91c — Nút bấm cao tối thiểu 44px ở khối nháp và duyệt", () => {
  test("className template: min-h-11 chỉ trong nhánh ? : bị coi là thiếu", () => {
    const raw = 'px-3 ${off ? "min-h-11 opacity-50" : "opacity-100"}';
    assert.doesNotMatch(resolveClassConstants("", raw), /\bmin-h-11\b/);
    const src = 'const buttonClass = "min-h-11 px-3";';
    assert.match(resolveClassConstants(src, "${buttonClass} text-sm"), /\bmin-h-11\b/);
  });
  test("Mọi phần tử <button> và thẻ đóng vai nút bấm có min-h-11, không còn min-h-9/min-h-10", () => {
    for (const relPath of TARGET_FILES) {
      const src = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
      const lineCount = src.split(/\r?\n/).length;
      assert.ok(lineCount < 200, `${relPath} vượt quá 200 dòng (${lineCount})`);

      const buttonStarts = [...src.matchAll(/<button\b/g)];
      const buttonClasses = [
        ...src.matchAll(
          /<button\b(?:(?!<button\b)[\s\S])*?\bclassName=(?:"([^"]*)"|'([^']*)'|\{`([\s\S]*?)`\}|\{(\w+)\})/g
        ),
      ];

      assert.ok(buttonStarts.length > 0, `${relPath} phải có ít nhất 1 <button>`);
      assert.equal(
        buttonClasses.length,
        buttonStarts.length,
        `${relPath} có <button> thiếu hoặc không đọc được className`
      );

      for (const match of buttonClasses) {
        const raw = match[1] ?? match[2] ?? match[3] ?? `\${${match[4]}}`;
        const resolved = resolveClassConstants(src, raw);
        assert.match(resolved, /\bmin-h-11\b/, `${relPath}: <button> thiếu min-h-11 (${resolved})`);
        assert.doesNotMatch(
          resolved,
          /\bmin-h-(?:9|10)\b/,
          `${relPath}: <button> còn chứa min-h-9 hoặc min-h-10 (${resolved})`
        );
      }

      const interactiveTags = [
        ...src.matchAll(
          /<(label|a)\b(?:(?!<(?:label|a)\b)[\s\S])*?\bclassName=(?:"([^"]*)"|'([^']*)'|\{`([\s\S]*?)`\})/g
        ),
      ];
      for (const match of interactiveTags) {
        const tag = match[1];
        const raw = match[2] ?? match[3] ?? match[4] ?? "";
        const resolved = resolveClassConstants(src, raw);
        if (/\bcursor-pointer\b/.test(resolved) || /\brole="button"/.test(match[0])) {
          assert.match(resolved, /\bmin-h-11\b/, `${relPath}: <${tag}> dạng nút thiếu min-h-11`);
          assert.doesNotMatch(resolved, /\bmin-h-(?:9|10)\b/, `${relPath}: <${tag}> còn min-h-9/10`);
        }
      }
    }
  });
});
