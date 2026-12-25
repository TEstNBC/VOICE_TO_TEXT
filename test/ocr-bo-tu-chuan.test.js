// Kiểm thử T25: prompt đọc phiếu 2 trang Bộ tứ chuẩn KCB Việt Y, cờ truncated của Gemini và bóc tách thẻ chữ chưa chắc.
// Chạy độc lập bằng node --test với fetch giả, không gọi mạng thật và không chạm cơ sở dữ liệu.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HANDWRITING_OCR_PROMPT as PROMPT_DIRECT } from "../lib/ocr/ocr-prompt.js";
import {
  GEMINI_THINKING_HEADROOM,
  HANDWRITING_OCR_PROMPT,
  OCR_MAX_TOKENS,
} from "../lib/ocr/constants.js";
import { recognizeWithGemini } from "../lib/ocr/providers/gemini.js";
import { recognizeHandwriting } from "../lib/ocr/ocr-service.js";
import { summarizeOcrResults } from "../lib/ocr/read-files-client.js";
import { extractUncertainOcrItems } from "../lib/ocr/uncertain-markers.js";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

describe("prompt đọc phiếu Bộ tứ chuẩn KCB Việt Y", () => {
  test("re-export khớp nguồn và đủ quy tắc tách trang, ô (trống), khoảng chuẩn, dấu ? gốc, thẻ chữ mờ", () => {
    assert.equal(HANDWRITING_OCR_PROMPT, PROMPT_DIRECT);
    assert.match(HANDWRITING_OCR_PROMPT, /--- TRANG 1 ---/);
    assert.match(HANDWRITING_OCR_PROMPT, /--- TRANG 2 ---/);
    assert.match(HANDWRITING_OCR_PROMPT, /\(trống\)/);
    assert.match(HANDWRITING_OCR_PROMPT, /pH nước tiểu\/nước bọt/);
    assert.match(HANDWRITING_OCR_PROMPT, /PI\.T<\s*\|\s*PI\.P<\s*\|\s*PR\(T\)\s*\|\s*PR\(P\)\s*\|\s*Sóng không đều/);
    assert.match(HANDWRITING_OCR_PROMPT, /số đo thực tế/);
    assert.match(HANDWRITING_OCR_PROMPT, /126±5/);
    assert.match(HANDWRITING_OCR_PROMPT, /giữ nguyên dấu \? hoặc \?\?/);
    assert.match(HANDWRITING_OCR_PROMPT, /Bụng nóng \?\?/);
    assert.match(HANDWRITING_OCR_PROMPT, /biểu đồ bộ mạch Trái\/Phải/);
    assert.match(HANDWRITING_OCR_PROMPT, /Q\?, QT, đoản/);
    assert.match(HANDWRITING_OCR_PROMPT, /\[<chữ đọc tạm>\?\]/);
    assert.match(HANDWRITING_OCR_PROMPT, /\[không rõ\]/);
  });
});

describe("Gemini OCR maxOutputTokens và cờ truncated", () => {
  test("recognizeWithGemini mặc định gửi maxOutputTokens cộng GEMINI_THINKING_HEADROOM và trả đúng cờ truncated", async () => {
    assert.equal(OCR_MAX_TOKENS, 8192);
    for (const [finishReason, expectedTruncated] of [["MAX_TOKENS", true], ["STOP", false]]) {
      let sentBody = null;
      const result = await recognizeWithGemini({
        bytes: PNG_BYTES,
        mimeType: "image/png",
        env: { GEMINI_API_KEY: "khoa-gia" },
        fetchImpl: async (_url, init) => {
          sentBody = JSON.parse(init.body);
          return {
            ok: true,
            json: async () => ({
              candidates: [{ content: { parts: [{ text: "HA Tay T: 139/85" }] }, finishReason }],
            }),
          };
        },
      });
      assert.equal(sentBody.generationConfig.maxOutputTokens, OCR_MAX_TOKENS + GEMINI_THINKING_HEADROOM);
      assert.equal(result.ok, true);
      assert.equal(result.truncated, expectedTruncated);
    }

    const emptyCut = await recognizeWithGemini({
      bytes: PNG_BYTES,
      mimeType: "image/png",
      env: { GEMINI_API_KEY: "khoa-gia" },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [] }, finishReason: "MAX_TOKENS" }],
        }),
      }),
    });
    assert.equal(emptyCut.ok, false);
    assert.equal(emptyCut.status, 502);
    assert.match(emptyCut.error, /tách nhỏ từng trang/);
  });

  test("recognizeHandwriting với OCR_PROVIDER=gemini truyền truncated và sinh cảnh báo bị cắt", async () => {
    const pngBlob = new Blob([PNG_BYTES], { type: "image/png" });
    for (const [finishReason, expectedTruncated] of [["MAX_TOKENS", true], ["STOP", false]]) {
      const res = await recognizeHandwriting({
        user: { id: "user_bacsi1_demo", role: "doctor" },
        caseId: "CA-001",
        file: pngBlob,
        redactedConfirmed: "true",
        env: { DEMO_MODE: "false", OCR_PROVIDER: "gemini", GEMINI_API_KEY: "khoa-gia" },
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "Mạch 78" }] }, finishReason }],
          }),
        }),
      });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.provider, "gemini");
      assert.equal(res.body.truncated, expectedTruncated);
      const summary = summarizeOcrResults([{ ok: true, ...res.body }]);
      assert.equal(summary.warnings.some((w) => /bị cắt/.test(w)), expectedTruncated);
    }
  });
});

describe("extractUncertainOcrItems trên phiếu mẫu Bộ tứ chuẩn", () => {
  const SAMPLE_PHIEU = [
    "--- TRANG 1 ---",
    "[Nguồn: viết tay] [Người nói 1] Họ tên: [đã ẩn thông tin định danh]",
    "CHUẨN I - Huyết áp 2 tay",
    "HA Tay T: (viết tay) 139/[113?] mmHg (chuẩn 126±5), nhịp [không rõ: có thể là 90]",
    "Triệu chứng kèm: (viết tay) Bụng nóng ??",
    "CHUẨN IV - Bảng PI",
    "Tâm | 4.2 | (trống) | 78 | [?] | (trống)",
    "--- TRANG 2 ---",
    "Biểu đồ bộ mạch Trái: (viết tay) Q?, QT, [đoản?]",
    "1/ Tóm lược bệnh chứng: hồi hộp [không thường xuyên?], ghi chú lề [không rõ]",
  ].join("\n");

  test("bắt đúng các thẻ chưa chắc, bỏ qua dấu ? trần của bác sĩ và thẻ hệ thống", () => {
    const items = extractUncertainOcrItems(SAMPLE_PHIEU);
    assert.deepEqual(
      items.map((item) => item.marker),
      ["[113?]", "[không rõ: có thể là 90]", "[?]", "[đoản?]", "[không thường xuyên?]", "[không rõ]"]
    );
    assert.deepEqual(items.map((item) => item.lineNumber), [4, 4, 7, 9, 10, 10]);
    for (const item of items) {
      assert.equal(SAMPLE_PHIEU.slice(item.startIndex, item.endIndex), item.marker);
      assert.ok(item.contextLabel.length > 0 && item.contextLabel.length <= 42, item.contextLabel);
    }
    assert.match(items[0].contextLabel, /Chuẩn I/);
    assert.match(items[2].contextLabel, /Chuẩn IV/);
    assert.match(items[3].contextLabel, /Trang 2/);
  });

  test("giới hạn nhãn ngữ cảnh <= 42 ký tự, giữ đúng vị trí với CRLF và an toàn với đầu vào rỗng", () => {
    const crlfText = "--- TRANG 1 ---\r\nCHUẨN III\r\nLòng bàn tay trái - bàn chân T/P: [không rõ]\r\n";
    const [first] = extractUncertainOcrItems(crlfText);
    assert.equal(crlfText.slice(first.startIndex, first.endIndex), "[không rõ]");
    assert.ok(Array.from(first.contextLabel).length <= 42);
    assert.deepEqual(extractUncertainOcrItems(""), []);
    assert.deepEqual(extractUncertainOcrItems(null), []);
    assert.deepEqual(extractUncertainOcrItems(undefined), []);
  });

  test("ca biên: dấu : trong ngoặc, biến thể [chữ không rõ], che PII và không cắt vỡ emoji surrogate", () => {
    const colonInside = extractUncertainOcrItems("Mạch [không rõ: có thể là 90]\nGhi chú: [chữ không rõ]");
    assert.deepEqual(colonInside.map((i) => i.marker), ["[không rõ: có thể là 90]", "[chữ không rõ]"]);
    assert.ok(!colonInside[0].contextLabel.includes("[không rõ"), colonInside[0].contextLabel);

    const piiItems = extractUncertainOcrItems("Bệnh nhân Nguyễn Văn An: [không rõ]\nSĐT 0912345678 | [113?]");
    assert.equal(piiItems.length, 2);
    for (const item of piiItems) {
      assert.ok(!item.contextLabel.includes("Nguyễn Văn An"), item.contextLabel);
      assert.ok(!item.contextLabel.includes("0912345678"), item.contextLabel);
      assert.ok(!item.contextLabel.includes("[đã ẩn thông tin định danh]"), item.contextLabel);
    }

    const loneSurrogateRe = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    const emojiText = [`${"😀".repeat(45)}: [113?]`, "--- TRANG 1 ---", "CHUẨN IV", `${"😀".repeat(15)}: [113?]`].join("\n");
    const emojiItems = extractUncertainOcrItems(emojiText);
    assert.equal(emojiItems.length, 2);
    for (const item of emojiItems) {
      assert.equal(loneSurrogateRe.test(item.contextLabel), false, item.contextLabel);
      assert.ok(Array.from(item.contextLabel).length <= 42, item.contextLabel);
    }
  });
});

describe("quét tĩnh giới hạn < 200 dòng cho 8 tệp T25", () => {
  const T25_FILES = [
    "lib/ocr/ocr-prompt.js",
    "lib/ocr/constants.js",
    "lib/ocr/providers/gemini.js",
    "lib/ocr/ocr-service.js",
    "lib/ocr/uncertain-markers.js",
    "components/doctor/handwriting-review-hint.js",
    "components/doctor/handwriting-source.js",
    "test/ocr-bo-tu-chuan.test.js",
  ];

  test("tất cả 8 tệp tạo/sửa của T25 đều dưới 200 dòng", () => {
    for (const relPath of T25_FILES) {
      const content = readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
      const lineCount = content.split(/\r?\n/).length;
      assert.ok(lineCount < 200, `${relPath} có ${lineCount} dòng (vượt ngưỡng 200)`);
    }
  });
});
