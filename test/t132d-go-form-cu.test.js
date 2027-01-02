// Kiểm thử T132d: form cũ đã gỡ hẳn, cả web chỉ còn một form BADT. Chỉ đọc mã nguồn, không dùng dữ liệu bệnh nhân.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

const GONE = [
  "assets/templates/viet-y-benh-an-mau.docx",
  "lib/word-export/docx-builder.js", "lib/word-export/viet-y-template-fill.js", "lib/word-export/viet-y-tables-fill.js",
  "lib/word-preview/measure-cell-map.js", "lib/word-preview/measure-cells.js", "lib/word-preview/measure-line.js",
  "lib/word-preview/measure-rows.js", "lib/word-preview/cell-typing.js", "components/doctor/word-paper-cell.js",
];
const SOURCES = ["app", "components", "hooks", "lib", "scripts"]
  .flatMap((dir) => fs.readdirSync(dir, { recursive: true }).map((name) => path.join(dir, name)))
  .filter((file) => /\.m?js$/.test(file));
const codeOf = (file) => fs.readFileSync(file, "utf8");

describe("T132d: gỡ form cũ", () => {
  test("tệp mẫu và code của form cũ không còn; chỉ còn một mẫu Word", () => {
    assert.deepEqual(GONE.filter((file) => fs.existsSync(file)), []);
    assert.deepEqual(fs.readdirSync("assets/templates"), ["viet-y-badt-chuan.docx"]);
  });

  test("không chỗ nào trong code còn nhắc form cũ", () => {
    const old = /viet-y-benh-an-mau|fillVietYTemplateXml|buildMedicalRecordDocxBuffer|getTemplateParts|attachEditRegions|MEASURE_CELLS|fillVietYInline|form cũ|giữ mẫu cũ/;
    for (const file of [...SOURCES, "next.config.mjs"]) assert.doesNotMatch(codeOf(file), old, file);
  });

  test("mọi import tương đối và @/ đều trỏ tới tệp có thật", () => {
    for (const file of SOURCES) {
      for (const [, target] of codeOf(file).matchAll(/(?:from|import)\s*\(?\s*["']((?:\.{1,2}|@)\/[^"']+)["']/g)) {
        const base = target.startsWith("@/") ? target.slice(2) : path.join(path.dirname(file), target);
        assert.ok([base, `${base}.js`, `${base}.mjs`, path.join(base, "index.js")].some((p) => fs.existsSync(p)), `${file} -> ${target}`);
      }
    }
  });

  test("hàm export trong lib/word-export, lib/word-preview đều còn nơi dùng", () => {
    // Chỉ tính nơi dùng trong code sản phẩm: hàm chỉ còn test gọi là code chết
    const all = SOURCES.map((file) => [file, codeOf(file)]);
    // Hằng chỉ test đọc, giữ lại: đường dẫn mẫu; TEMP_MATCHERS có từ trước, tệp đó nhánh t126-loi-cu-file-word đang sửa
    const KEEP = ["BADT_TEMPLATE_RELATIVE_PATH", "TEMP_MATCHERS"];
    const unused = [];
    for (const file of SOURCES.filter((name) => /lib[\\/]word-(?:export|preview)[\\/]/.test(name))) {
      for (const [, name] of codeOf(file).matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)) {
        const word = new RegExp(`\\b${name}\\b`, "g");
        const inside = (codeOf(file).match(word) ?? []).length;
        if (!KEEP.includes(name) && inside < 2 && !all.some(([other, code]) => other !== file && code.match(word))) unused.push(`${file}: ${name}`);
      }
    }
    assert.deepEqual(unused, []);
  });
});
