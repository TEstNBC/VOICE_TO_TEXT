// Kiểm thử T126f: số nhiệt không vào sai vùng, sửa một ô không mất ô khác, câu kể của người nhà không bị bỏ nhầm.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { readMeasureCell, writeMeasureCell } from "../lib/word-preview/measure-cells.js";
import { listHiddenLines } from "../lib/word-preview/measure-rows.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", visitTime: "08:30" };
const BASE = composeVietYDraft({ caseRecord: CA });
const withTemp = (...lines) => writeDraftBlock(BASE, "sec4d", lines.map((l) => `  ${l}`).join("\n")).nextDraft;
const cellOf = (rowKey) => ({ blockKey: "sec4d", rowKey, field: "temp" });
const KEYS = ["head", "palm", "sole"];
const bare = (raw) => (raw === "[trống]" ? "" : raw.replace(/\s*°\s*C$/i, ""));
const temps = (line) => parseDraftForVietYTemplate(["4/ X", "(d) X", line]).tempRows.map((row) => bare(row.tempRaw));

async function exportText(mergedDraft) {
  const res = await exportApprovedCaseDocx({
    user: { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y" },
    getCaseFn: () => ({ status: 200, body: { case: CA } }),
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
}

describe("T126f: mỗi vùng nhiệt chỉ nhận đúng số của mình hoặc để trống", () => {
  // [dòng, số đúng của trán / tay / chân]; ô được phép trống nhưng không được khác số đúng
  const cases = [
    ["Tay: 36,2; Trán: 36,7", ["36,7", "36,2", ""]],
    ["Tay: 36,2; chân: 35,9", ["", "36,2", "35,9"]],
    ["Tay: 36,2, chân: 35,9", ["", "36,2", "35,9"]],
    ["Trán, lòng bàn tay, lòng bàn chân: 36,7, 36,2, 35,9", ["", "", ""]],
    ["Trán, bàn tay: 36,5", ["", "", ""]],
    ["Trán: 36,7, tay: 36,2, chân: 35,9", ["36,7", "36,2", "35,9"]],
    ["Bàn tay: 36,2; Đầu: 36,7", ["36,7", "36,2", ""]],
    ["Tay trái: 36,0; Tay phải: 36,2", ["", "36,2", ""]],
  ];
  for (const [line, right] of cases) {
    test(line, () => temps(line).forEach((value, i) => assert.ok(value === "" || value === right[i], `${KEYS[i]}: "${value}"`)));
  }

  test("dạng đủ nhãn ngăn bằng ; , | vẫn đọc đủ ba số", () => {
    for (const sep of ["; ", ", ", " | "]) {
      assert.deepEqual(temps(["Trán: 36,7", "Lòng bàn tay: 36,2", "Lòng bàn chân: 35,9"].join(sep)), ["36,7", "36,2", "35,9"], sep);
    }
  });

  test("nhãn một vùng, ngoặc nhắc vùng khác mà không kèm số: vẫn nhận số", () => {
    assert.ok(temps("Trán: 36,7 (chân lạnh)")[0].startsWith("36,7"));
    assert.equal(temps("Trán: 36,7 (chân lạnh)")[2], "");
    assert.ok(temps("Lòng bàn chân: 35,9 (lạnh hơn bàn tay)")[2].startsWith("35,9"));
  });
});

describe("T126f: sửa một ô trên dòng gộp không làm mất ô khác", () => {
  const nums = ["36,7", "36,2", "35,9"];
  for (const sep of ["; ", ", ", " | "]) {
    const draft = withTemp(["Trán: 36,7", "Lòng bàn tay: 36,2", "Lòng bàn chân: 35,9"].join(sep));
    KEYS.forEach((key, i) => {
      for (const typed of ["36,1", ""]) {
        test(`ngăn bằng "${sep}", ô ${key} thành "${typed}"`, () => {
          const next = writeMeasureCell(draft, cellOf(key), typed);
          assert.deepEqual(KEYS.map((k) => readMeasureCell(next, cellOf(k))), nums.map((n, j) => (j === i ? typed : n)), next);
        });
      }
    });
  }

  test("ba số đã hiện đủ thì không báo dòng bị ẩn", () => {
    assert.deepEqual(listHiddenLines(withTemp("Trán: 36,7; Lòng bàn tay: 36,2; Lòng bàn chân: 35,9"), "sec4d"), []);
  });
});

describe("T126f: Mục 1, câu kể được in, tên người thì không", () => {
  test("xuất Word", async () => {
    const kept = ["kể bệnh nhân ngủ ít", "mẹ tăng huyết áp", "báo ăn kém", "không có ai đi cùng"];
    const hidden = ["Nguyễn Văn Giả", "Lê Thị Giả", "Trần Văn Mẫu", "Phạm Thị Mẫu"];
    const text = await exportText(
      ["1/ THÔNG TIN CÁ NHÂN", `  Người nhà: ${kept[0]}`, `  Thân nhân: ${kept[1]}`, `  Người nhà bệnh nhân: ${kept[2]}`, `  Người nhà: ${kept[3]}`,
        `  Họ tên ${hidden[0]}`, `  Người nhà: ${hidden[1]}`, `  Người nhà ${hidden[2]}`, `  Người nhà (con gái): ${hidden[3]}`, "2/ HIỆN TRẠNG", "- Ho"].join("\n")
    );
    for (const line of kept) assert.ok(text.includes(line), line);
    for (const name of hidden) assert.equal(text.includes(name), false, name);
  });
});

describe("T126f: chữ trong ngoặc ở 4(e) và dòng rất dài", () => {
  for (const line of ["Bảng PI (phổi 2,1 yếu)", "(e) Lưu lượng thẩm thấu (tay phải yếu)", "(e) Chuẩn IV – yếu hai bên"]) {
    test(line, () => assert.ok(parseDraftForVietYTemplate(["4/ X", line]).sec4eLines.includes(line)));
  }

  test("60.000 dấu cách không làm treo bộ đọc", () => {
    const start = performance.now();
    toWordSafeDraft(withTemp(`Trán: 36,7${" ".repeat(60000)}Lòng bàn tay: 36,2`));
    assert.ok(performance.now() - start < 2000);
  });
});
