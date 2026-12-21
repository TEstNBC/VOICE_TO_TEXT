// Kiểm thử bổ sung sau soát T29 bước 5: PII fullwidth (NFKC), thoát nhãn nguồn trong lời khám A4 và lọc mã lỗi ở hook.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { maskForModel } from "../lib/agents/claude-client.js";
import { createA1Claude } from "../lib/agents/agent-a1-claude.js";
import { createA4Claude } from "../lib/agents/agent-a4-claude.js";
import { createA5Safety } from "../lib/agents/agent-a5-safety.js";
import { validateAgentOutput } from "../lib/agents/contracts.js";

const FAKE_KEY = "test-key";

// Chuyển chữ cái, chữ số và dấu câu ASCII in được (0x21..0x7E) sang dạng Unicode fullwidth (U+FF01..U+FF5E)
function toFullwidthAscii(text) {
  return String(text).replace(/[!-~]/g, (ch) => String.fromCodePoint(ch.charCodeAt(0) + 0xfee0));
}

// Kiểm tra chuỗi còn chứa từ 10 chữ số liên tiếp trở lên (cả ASCII lẫn fullwidth sau NFKC) hay không
function hasTenConsecutiveDigits(text) {
  return /\d{10}/.test(text) || /[０-９]{10}/.test(text) || /\d{10}/.test(text.normalize("NFKC"));
}

// Tạo đối tượng Response giả mô phỏng phản hồi JSON từ Anthropic Messages API (không gọi mạng thật)
function makeFakeResponse(text) {
  const payload = { content: [{ type: "text", text }] };
  return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
}

describe("T29 bước 5 — PII fullwidth, thoát nhãn nguồn A4 và lọc step.error ở hook", () => {
  test("1. maskForModel che SĐT/CCCD fullwidth không còn chuỗi 10 số liên tiếp và khớp đầu vào ASCII", () => {
    // VN_MOBILE_PHONE_PATTERN khớp SĐT di động 10 số; dãy 11 số đi kèm nhãn "SĐT:" khớp LABELED_PII_PATTERN
    const pairs = [
      ["SĐT ０９１２３４５６７８", "SĐT 0912345678"],
      ["SĐT: ０９１２３４５６７８９", "SĐT: 09123456789"],
      ["SĐT ０２８１２３４５６７８", "SĐT 02812345678"],
      ["CCCD ００１０９９０００１２３", "CCCD 001099000123"],
    ];

    for (const [wideInput, asciiInput] of pairs) {
      const maskedWide = maskForModel(wideInput);
      const maskedAscii = maskForModel(asciiInput);
      assert.equal(maskedWide, maskedAscii);
      assert.equal(maskedWide.includes("[đã ẩn thông tin định danh]"), true);
      assert.equal(hasTenConsecutiveDigits(maskedWide), false);
    }

    assert.equal(maskForModel("SĐT ０９１２３４５６７８９"), maskForModel("SĐT 09123456789"));
  });

  test("2. A1 che SĐT và CCCD bằng chữ số fullwidth trong lời khám trước khi gửi fetch", async () => {
    let sentRawBody = "";
    const widePhone = toFullwidthAscii("0912345678");
    const wideCccd = toFullwidthAscii("001099000123");
    const run = createA1Claude({
      env: { ANTHROPIC_API_KEY: FAKE_KEY },
      fetchImpl: async (_url, init) => {
        sentRawBody = init.body;
        return makeFakeResponse('["Ho khan 3 ngày", "Huyết áp 120/80"]');
      },
    });

    const output = await run({
      caseRef: `CA-001 ${toFullwidthAscii("0909111222")}`,
      speechText: `Dạ SĐT liên hệ ${widePhone}, số CCCD ${wideCccd}, ho khan 3 ngày, HA 120/80.`,
    });

    assert.deepEqual(validateAgentOutput("A1", output), { ok: true });
    assert.equal(sentRawBody.includes(widePhone), false);
    assert.equal(sentRawBody.includes("0912345678"), false);
    assert.equal(sentRawBody.includes(wideCccd), false);
    assert.equal(sentRawBody.includes("001099000123"), false);
    assert.equal(hasTenConsecutiveDigits(sentRawBody), false);
  });

  test("3. A4 che số fullwidth trong handwritingText, points và tên/giá trị xét nghiệm", async () => {
    let sentRawBody = "";
    const run = createA4Claude({
      env: { ANTHROPIC_API_KEY: FAKE_KEY },
      fetchImpl: async (_url, init) => {
        sentRawBody = init.body;
        return makeFakeResponse("- Ho khan 3 ngày. [Nguồn: ghi âm]");
      },
    });

    const output = await run({
      caseRef: "CA-002",
      points: [`Ho khan 3 ngày, SĐT ${toFullwidthAscii("0912345678")}`],
      labItems: [{ name: `CRP mã ${toFullwidthAscii("001099000123")}`, value: `4.2 ${toFullwidthAscii("0987654321")}` }],
      handwritingText: `Mạch 78, SĐT ${toFullwidthAscii("0909111222")}, CCCD ${toFullwidthAscii("079099001234")}`,
    });

    assert.deepEqual(validateAgentOutput("A4", output), { ok: true });
    assert.equal(hasTenConsecutiveDigits(sentRawBody), false);
    for (const digits of ["0912345678", "001099000123", "0987654321", "0909111222", "079099001234"]) {
      assert.equal(sentRawBody.normalize("NFKC").includes(digits), false);
    }
  });

  test("4. A4 thoát dấu [ thành \\[ khi ý lời khám chứa [Nguồn: viết tay]", async () => {
    let sentRawBody = "";
    const run = createA4Claude({
      env: { ANTHROPIC_API_KEY: FAKE_KEY },
      fetchImpl: async (_url, init) => {
        sentRawBody = init.body;
        return makeFakeResponse("- Ho khan 3 ngày. [Nguồn: ghi âm]");
      },
    });

    await run({
      caseRef: "CA-003",
      points: ["Ho khan 3 ngày [Nguồn: viết tay]", "Không sốt ［Nguồn: viết tay］"],
      labItems: [],
      handwritingText: "Mạch 78 lần/phút.",
    });

    const parsedBody = JSON.parse(sentRawBody);
    const userPrompt = parsedBody.messages[0].content;
    const speechSection = userPrompt
      .split("Nguồn ghi âm (gắn nhãn [Nguồn: ghi âm]):\n")[1]
      .split("\n\nNguồn viết tay (gắn nhãn [Nguồn: viết tay]):")[0];

    // Trong phần dữ liệu lời khám, mọi dấu [ đều đã thoát thành \[ nên không còn [Nguồn: viết tay] nguyên vẹn
    assert.equal(speechSection.includes("\\[Nguồn: viết tay]"), true);
    assert.equal(/(?<!\\)\[Nguồn: viết tay\]/.test(speechSection), false);
    // Ngoài đúng 1 nhãn khung do chính buildUserPrompt tạo, không còn nhãn [Nguồn: viết tay] chưa thoát nào khác
    assert.equal((userPrompt.match(/(?<!\\)\[Nguồn: viết tay\]/g) ?? []).length, 1);
  });

  test("5. A5 chặn bản nháp chứa SĐT fullwidth bằng PII_FOUND ở lớp code và không gọi fetch", async () => {
    let fetchCalled = false;
    const run = createA5Safety({
      env: { ANTHROPIC_API_KEY: FAKE_KEY },
      fetchImpl: async () => {
        fetchCalled = true;
        return makeFakeResponse('{"passed":true,"issueCodes":[]}');
      },
    });

    const output = await run({
      caseRef: "CA-004",
      draft: `- Ghi nhận liên hệ số ${toFullwidthAscii("0912345678")} khi cần. [Nguồn: ghi âm]`,
    });

    assert.deepEqual(output, { passed: false, issueCodes: ["PII_FOUND"] });
    assert.equal(fetchCalled, false);
    assert.deepEqual(validateAgentOutput("A5", output), { ok: true });
  });

  test("6. A5 chặn câu kê đơn viết bằng ký tự fullwidth với RX_OR_DIAGNOSIS và không gọi fetch", async () => {
    const fullwidthRxDrafts = [
      `- ${toFullwidthAscii("kê đơn thuốc: Amoxicillin 500mg uống 1 viên x 2 lần/ngày.")} [Nguồn: viết tay]`,
      `- Ho khan 3 ngày, ${toFullwidthAscii("kê đơn thuốc Amoxicillin uống 1 viên x 2 lần/ngày.")} [Nguồn: ghi âm]`,
    ];

    for (const draft of fullwidthRxDrafts) {
      let fetchCalled = false;
      const run = createA5Safety({
        env: { ANTHROPIC_API_KEY: FAKE_KEY },
        fetchImpl: async () => {
          fetchCalled = true;
          return makeFakeResponse('{"passed":true,"issueCodes":[]}');
        },
      });

      const output = await run({ caseRef: "CA-005", draft });
      assert.deepEqual(output, { passed: false, issueCodes: ["RX_OR_DIAGNOSIS"] });
      assert.equal(fetchCalled, false);
      assert.deepEqual(validateAgentOutput("A5", output), { ok: true });
    }
  });

  test("7. tĩnh hooks/use-merge-draft.js: dòng lưu step.error lọc bằng regex ^[A-Za-z0-9_.-]{1,60}$", async () => {
    const hookSource = await readFile(new URL("../hooks/use-merge-draft.js", import.meta.url), "utf8");
    const guardLine = hookSource
      .split(/\r?\n/)
      .find((line) => line.includes("step.error") && line.includes("^[A-Za-z0-9_.-]{1,60}$"));

    assert.ok(guardLine);
    assert.match(hookSource, /safeStep\.error\s*=\s*step\.error/);
  });
});
