// Kiểm thử T126g: số nhiệt bác sĩ vừa sửa trên màn hình phải đúng là số in ra Word; câu kể có tên riêng không bị bỏ.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { readMeasureCell, writeMeasureCell } from "../lib/word-preview/measure-cells.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", visitTime: "08:30" };
const BASE = composeVietYDraft({ caseRecord: CA });
const cell = (rowKey) => ({ blockKey: "sec4d", rowKey, field: "temp" });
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

const HEAD_LINES = [
  ["Trán: 36,7 | lòng bàn chân lạnh", "lòng bàn chân lạnh"],
  ["Trán: 36,7 | tay lạnh hơn chân", "tay lạnh hơn chân"],
  ["Trán: 36,7; chân lạnh", "chân lạnh"],
  ["Trán: 36,7, tay hơi lạnh", "tay hơi lạnh"],
  ["Trán (36,50–36,90°C): 36,7 °C | trong chuẩn; chân lạnh", "chân lạnh"],
];

describe("T126g: ghi chú nhắc vùng khác, không kèm số, không làm trống ô", () => {
  for (const [line, note] of HEAD_LINES) {
    const draft = writeDraftBlock(BASE, "sec4d", `  ${line}\n  Lòng bàn tay: 36,2\n  Lòng bàn chân: 35,9`).nextDraft;

    test(`đọc: ${line}`, () => {
      const rows = parseDraftForVietYTemplate(["4/ X", "(d) X", line]).tempRows;
      assert.match(rows[0].tempRaw, /^36,7/);
      assert.equal(rows[1].tempRaw, "[trống]");
      assert.equal(rows[2].tempRaw, "[trống]");
    });

    test(`sửa ô Trán thành 38,5, Word in đúng 38,5: ${line}`, async () => {
      const next = writeMeasureCell(draft, cell("head"), "38,5");
      assert.deepEqual(["head", "palm", "sole"].map((k) => readMeasureCell(next, cell(k))), ["38,5", "36,2", "35,9"], next);
      const text = await exportText(next);
      assert.match(text, /trán 38,5°C/i);
      assert.doesNotMatch(text, /trán 36,7°C/i);
      assert.ok(text.includes(note), "mất ghi chú");
    });
  }

  test("dòng khó tách đứng trước: sửa ô xong Word vẫn in số mới", async () => {
    const draft = writeDraftBlock(BASE, "sec4d", "  Trán, lòng bàn tay, lòng bàn chân: 36,7, 36,2, 35,9").nextDraft;
    const next = writeMeasureCell(draft, cell("head"), "38,5");
    assert.equal(readMeasureCell(next, cell("head")), "38,5");
    assert.match(await exportText(next), /trán 38,5°C/i);
  });
});

describe("T126g: Mục 1, chỉ bỏ khi tên người đứng ngay sau nhãn người nhà", () => {
  const sec1 = (line) => exportText(`1/ THÔNG TIN CÁ NHÂN\n  ${line}\n2/ HIỆN TRẠNG\n- Ho`);
  const kept = [
    "Người nhà kể bệnh nhân từng mổ ở Việt Đức năm 2022", "Người nhà đưa đến Việt Y khám vì đau ngực",
    "Người nhà: kể BN dùng Vitamin C", "Người nhà kể uống Panadol Extra", "Người nhà: Mẹ Tăng huyết áp",
  ];
  for (const line of kept) {
    const body = line.replace(/^Người nhà:?\s*/, "");
    test(`giữ: ${line}`, async () => assert.ok((await sec1(line)).includes(body)));
  }
  for (const line of ["Người nhà: Lê Thị Giả", "Người nhà: LÊ THỊ GIẢ", "Người nhà: chị Lê Thị Giả", "Người nhà (con gái): Lê Thị Giả", "Thân nhân: mẹ Lê Thị Giả"]) {
    test(`bỏ: ${line}`, async () => assert.doesNotMatch(await sec1(line), /Lê Thị Giả/i));
  }
});
