// T106: cờ FPT_OCR_ENABLED chỉ mở riêng mục 2 (đọc chữ viết tay) và mục 3 (đọc phiếu xét nghiệm) khi dùng fpt-llm;
// gộp hồ sơ, lọc triệu chứng và chuỗi agent vẫn theo AI_API_ENABLED (không gọi API trả phí).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkAiApiMode } from "../lib/ai/ai-api-mode.js";
import { isFptOcrOnlyEnabled } from "../lib/ai/fpt-ocr-mode.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
const FPT_ENV = { FPT_OCR_ENABLED: "true", OCR_PROVIDER: "fpt-llm" };

describe("T106 — bật riêng mục 2, 3 bằng FPT", () => {
  test("FPT_OCR_ENABLED=true và OCR_PROVIDER=fpt-llm: mở mục 2 và mục 3 (LAB_PROVIDER trống)", () => {
    assert.equal(checkAiApiMode(FPT_ENV, { fptOcr: "ocr" }), null);
    assert.equal(checkAiApiMode(FPT_ENV, { fptOcr: "lab" }), null);
  });

  test("gộp hồ sơ, lọc triệu chứng, chuỗi agent vẫn bị chặn 403", () => {
    assert.equal(checkAiApiMode(FPT_ENV).status, 403);
    assert.equal(checkAiApiMode(FPT_ENV, { allowAgentMock: true }).status, 403);
  });

  test("mục nào không dùng fpt-llm thì không được mở (cờ không bao giờ gọi Claude/Gemini)", () => {
    for (const env of [
      { FPT_OCR_ENABLED: "true" },
      { FPT_OCR_ENABLED: "true", OCR_PROVIDER: "claude" },
      { FPT_OCR_ENABLED: "true", OCR_PROVIDER: "gemini" },
      { FPT_OCR_ENABLED: "true", OCR_PROVIDER: "fpt" },
    ]) {
      assert.equal(checkAiApiMode(env, { fptOcr: "ocr" }).status, 403, JSON.stringify(env));
      assert.equal(checkAiApiMode(env, { fptOcr: "lab" }).status, 403, JSON.stringify(env));
    }
    const mixed = { ...FPT_ENV, LAB_PROVIDER: "gemini" };
    assert.equal(checkAiApiMode(mixed, { fptOcr: "ocr" }), null);
    assert.equal(checkAiApiMode(mixed, { fptOcr: "lab" }).status, 403);
    // Giá trị viết hoa, có khoảng trắng vẫn được chuẩn hoá như lúc đọc thật
    assert.equal(checkAiApiMode({ FPT_OCR_ENABLED: " TRUE ", OCR_PROVIDER: " FPT-LLM " }, { fptOcr: "ocr" }), null);
    assert.equal(checkAiApiMode({ ...FPT_ENV, LAB_PROVIDER: "Gemini " }, { fptOcr: "lab" }).status, 403);
    const labOnly = { FPT_OCR_ENABLED: "true", OCR_PROVIDER: "claude", LAB_PROVIDER: "fpt-llm" };
    assert.equal(checkAiApiMode(labOnly, { fptOcr: "ocr" }).status, 403);
    assert.equal(checkAiApiMode(labOnly, { fptOcr: "lab" }), null);
  });

  test("cờ vắng, sai chính tả hoặc loại mục lạ đều bị chặn", () => {
    for (const flag of [undefined, "", "false", "treu", "1"]) {
      assert.equal(isFptOcrOnlyEnabled({ OCR_PROVIDER: "fpt-llm", FPT_OCR_ENABLED: flag }, "ocr"), false);
    }
    assert.equal(isFptOcrOnlyEnabled(FPT_ENV, "merge"), false);
    assert.equal(checkAiApiMode(FPT_ENV, { fptOcr: "merge" }).status, 403);
  });

  test("chỉ route mục 2/3 xin mở bằng FPT; route gộp, triệu chứng, agent thì không", () => {
    assert.match(read("app/api/doc-chu/route.js"), /checkAiApiMode\(process\.env, \{ fptOcr: "ocr" \}\)/);
    assert.match(read("app/api/doc-phieu-xn/route.js"), /checkAiApiMode\(process\.env, \{ fptOcr: "lab" \}\)/);
    for (const name of ["gop-ho-so", "loc-trieu-chung", "agent-runs"]) {
      assert.doesNotMatch(read(`app/api/${name}/route.js`), /fptOcr|isFptOcrOnlyEnabled|fpt-ocr-mode/, name);
    }
  });

  test("giao diện: mục 2 dùng ocrAiEnabled, mục 3 dùng labAiEnabled, triệu chứng vẫn dùng aiApiEnabled", () => {
    const grid = read("components/doctor/sources-grid.js");
    const tagProps = (tag) => grid.slice(grid.indexOf(`<${tag}`), grid.indexOf(">", grid.indexOf(`<${tag}`)));
    assert.match(tagProps("HandwritingSource"), /aiApiEnabled=\{ocrAiEnabled\}/);
    assert.match(tagProps("LabSource"), /aiApiEnabled=\{labAiEnabled\}/);
    assert.match(tagProps("SymptomPicker"), /aiApiEnabled=\{aiApiEnabled\}/);
    const page = read("app/page.js");
    assert.match(page, /ocrAiEnabled=\{isAiApiEnabled\(process\.env\) \|\| isFptOcrOnlyEnabled\(process\.env, "ocr"\)\}/);
    assert.match(page, /labAiEnabled=\{isAiApiEnabled\(process\.env\) \|\| isFptOcrOnlyEnabled\(process\.env, "lab"\)\}/);
  });
});
