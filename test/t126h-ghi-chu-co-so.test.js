// Kiểm thử T126h: ghi chú có chữ số không làm trống ô nhiệt, màn hình luôn khớp Word; chữ viết tắt y khoa không bị coi là tên.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", visitTime: "08:30" };
const KEYS = ["head", "palm", "sole"];
const LABELS = { head: "trán", palm: "lòng bàn tay", sole: "lòng bàn chân" };
const tempOf = (draft, key) => parseDraftForVietYTemplate(draft.split("\n")).tempRows[KEYS.indexOf(key)].tempRaw;
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

async function exportText(mergedDraft) {
  const res = await exportApprovedCaseDocx({
    user: { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y" },
    getCaseFn: () => ({ status: 200, body: { case: CA } }),
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
  return unesc([...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
}

const fromHand = (handwritingText) => composeVietYDraft({ caseRecord: CA, handwritingText });
const typed = (line) => writeDraftBlock(fromHand(""), "sec4d", `  ${line}`).nextDraft;

describe("T126h: ghi chú có chữ số, Word khớp nháp khi đọc và sửa", () => {
  // [tên ca, nháp, ô, số đang có]
  const cases = [
    ["trán, tay run 2 bên", fromHand("Trán 36,7 (tay run 2 bên). Lòng bàn tay 36,2"), "head", "36,7"],
    ["trán, chân 34 độ", fromHand("Trán 36,7 (chân 34 độ). Lòng bàn tay 36,2"), "head", "36,7"],
    ["tay, chân 34 độ", fromHand("Trán 36,7. Lòng bàn tay 36,2 (chân 34 độ)"), "palm", "36,2"],
    ["chân, tay run 2 bên", fromHand("Trán 36,7. Lòng bàn chân 35,9 (tay run 2 bên)"), "sole", "35,9"],
    ["gõ tay, sau dấu |", typed("Trán: 36,7 | tay run nhẹ 2 bên"), "head", "36,7"],
    ["tay trái không phải ô lòng bàn tay", typed("Tay trái: 36,0"), "palm", ""],
  ];
  for (const [name, draft, key, now] of cases) {
    const inWord = (text, value) => new RegExp(`${LABELS[key]} ${value}°C`, "i").test(text);

    test(`${name}: số đang có`, async () => {
      if (!now) return void assert.equal(tempOf(draft, key), "[trống]");
      assert.ok(tempOf(draft, key).startsWith(now));
      assert.ok(inWord(await exportText(draft), now));
    });
    if (now) {
      test(`${name}: sửa thành 38,5 thì Word in số mới, vùng khác giữ nguyên`, async () => {
        const next = draft.split("\n").map((l) => (l.includes(now) && new RegExp(`^\\s*${LABELS[key]}`, "i").test(l) ? l.replace(now, "38,5") : l)).join("\n");
        assert.notEqual(next, draft);
        for (const other of KEYS.filter((k) => k !== key)) assert.equal(tempOf(next, other), tempOf(draft, other));
        const text = await exportText(next);
        assert.ok(inWord(text, "38,5"));
        assert.equal(inWord(text, now), false);
      });
    }
  }
});

describe("T126h: Mục 1, chữ viết tắt y khoa được in, tên người thì không", () => {
  const sec1 = (line) => exportText(`1/ THÔNG TIN CÁ NHÂN\n  ${line}\n2/ HIỆN TRẠNG\n- Ho`);
  for (const line of ["Người nhà: BN THA 10 năm", "Người nhà: mẹ THA ĐTĐ", "Người nhà: BN COPD, ho", "Thân nhân: BN ĐTĐ đang dùng insulin", "Người nhà: KỂ BỆNH NHÂN NGỦ ÍT"]) {
    test(`giữ: ${line}`, async () => assert.ok((await sec1(line)).includes(line.split(": ")[1])));
  }
  for (const line of ["Người nhà: LÊ THỊ GIẢ", "Người nhà: cháu Lê Thị Giả", "Người nhà: con dâu Lê Thị Giả", "Người nhà - Lê Thị Giả", "Người nhà của BN: Lê Thị Giả"]) {
    test(`bỏ: ${line}`, async () => assert.doesNotMatch(await sec1(line), /Lê Thị Giả/i));
  }
});
