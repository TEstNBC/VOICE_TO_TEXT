// Kiểm thử T98: header bảo mật trong next.config, nút tối thiểu 44px, màu dùng token @theme,
// comment không chứa từ khóa bị cấm và trang so sánh trước/sau có mặt trong docs.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nextConfig from "../next.config.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");

function listJs(dir) {
  return fs.readdirSync(path.join(ROOT_DIR, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return listJs(rel);
    return entry.name.endsWith(".js") ? [rel] : [];
  });
}

describe("T98-7: next.config header bảo mật", () => {
  test("tắt X-Powered-By và gắn đủ header cơ bản cho mọi đường dẫn", async () => {
    assert.equal(nextConfig.poweredByHeader, false);
    const oldEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "test";
      const devHeaders = await nextConfig.headers();
      assert.equal(devHeaders.length, 1);
      assert.equal(devHeaders[0].source, "/:path*");
      const map = Object.fromEntries(devHeaders[0].headers.map((h) => [h.key.toLowerCase(), h.value]));
      assert.equal(map["x-content-type-options"], "nosniff");
      assert.equal(map["x-frame-options"], "DENY");
      assert.equal(map["referrer-policy"], "strict-origin-when-cross-origin");
      assert.equal(map["permissions-policy"], "camera=(), microphone=(self), geolocation=()");
      assert.equal("strict-transport-security" in map, false);

      process.env.NODE_ENV = "production";
      const prodHeaders = await nextConfig.headers();
      const prodMap = Object.fromEntries(prodHeaders[0].headers.map((h) => [h.key.toLowerCase(), h.value]));
      assert.equal(prodMap["strict-transport-security"], "max-age=31536000; includeSubDomains");
    } finally {
      process.env.NODE_ENV = oldEnv;
    }
  });
});

describe("T98-8: giao diện bác sĩ đạt chuẩn 360px và token màu", () => {
  test("nút còn thiếu đã có min-h-11, không còn min-h-9/min-h-10 trong components/doctor và hooks", () => {
    const panel = read("components/doctor/merge-panel.js");
    assert.match(panel, /id="merged-draft"[\s\S]{0,120}aria-label="Văn bản bản nháp hồ sơ"/);
    assert.ok(panel.includes("min-h-11"));
    const toolbar = read("components/doctor/word-paper-toolbar.js");
    assert.match(toolbar, /const BUTTON_CLASS = "[^"]*\bmin-h-11\b/);
    const paper = read("components/doctor/word-paper.js");
    assert.match(paper, /const PAPER_BUTTON|id="word-paper-retry"[^>]*min-h-11/);
    for (const rel of [...listJs("components/doctor"), ...listJs("hooks")]) {
      assert.doesNotMatch(read(rel), /\bmin-h-(?:9|10)\b/, rel);
    }
  });

  test("không dùng màu mặc định Tailwind ngoài token @theme, comment sạch từ khóa bị cấm", () => {
    const css = read("app/globals.css");
    for (const token of ["warn-line", "warn-line-strong", "warn-soft", "warn-mark", "warn-ink", "frame", "sheet", "sheet-ink"]) {
      assert.ok(css.includes(`--color-${token}:`), token);
    }
    const rawColor = /\b(?:bg|text|border|ring|from|to|via|outline|mark)-(?:white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d+)?\b/;
    const bannedWords = new RegExp(["window", "confirm"].join("\\.") + "|localStorage|sessionStorage");
    for (const rel of [...listJs("components/doctor"), ...listJs("hooks")]) {
      const src = read(rel);
      assert.doesNotMatch(src, rawColor, `màu ngoài token ở ${rel}`);
      assert.doesNotMatch(src, bannedWords, `từ khóa bị cấm ở ${rel}`);
    }
  });

  test("trang so sánh trước/sau nằm trong docs/06-design và có trong index docs/README.md", () => {
    const html = read("docs/06-design/so-sanh-truoc-sau-t98.html");
    assert.ok(html.includes("Bản cũ") && html.includes("Bản mới"));
    assert.ok(html.includes('data-mode="old"') && html.includes('data-mode="new"') && html.includes('data-mode="split"'));
    assert.match(read("docs/README.md"), /^\| `06-design\/so-sanh-truoc-sau-t98\.html` \|/m);
  });
});
