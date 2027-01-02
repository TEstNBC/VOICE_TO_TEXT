// Kiểm thử T126e: dòng "5/12 tái khám" không bị hiểu thành tiêu đề mục 5 làm mất số đo. Chỉ dùng dữ liệu giả CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", visitTime: "08:30" };
const base = composeVietYDraft({ caseRecord: CA, handwritingText: "HA T: 118/76, P: 120/78. Trán 36,7. Lòng bàn tay 36,2. Lòng bàn chân 35,9. Glucose 6,4 mmol/l. pH nước tiểu 6,2." });
const noPulse = writeDraftBlock(base, "sec5", "").nextDraft;
const parse = (draft) => parseDraftForVietYTemplate(toWordSafeDraft(draft).split("\n"));

describe("T126e: ngày tháng đầu dòng không đổi mục khi mục 5 trống", () => {
  for (const key of ["sec2a", "sec4a", "sec4d", "sec4fg", "sec6"]) {
    for (const date of ["5/12 tái khám", "2/1 đau lại", "6/1 hẹn khám"]) {
      test(`${key}: "${date}"`, () => {
        const before = parse(noPulse);
        const after = parse(writeDraftBlock(noPulse, key, `  Đau vai\n  ${date}\n  Mệt nhẹ`).nextDraft);
        assert.deepEqual(after.sec5, [], "Mục 5 phải vẫn trống");
        assert.ok(JSON.stringify(after).includes(date), "Dòng ngày tháng bị mất");
        assert.ok(JSON.stringify(after).includes("Mệt nhẹ"));
        if (key !== "sec4d") assert.deepEqual(after.tempRows, before.tempRows);
        if (key !== "sec4a") assert.deepEqual(after.metrics, before.metrics);
      });
    }
  }

  test("tiêu đề mục 5 thật vẫn được nhận", () => {
    const after = parse(writeDraftBlock(base, "sec5", "  Mạch trầm huyền").nextDraft);
    assert.ok(after.sec5.join(" ").includes("Mạch trầm huyền"));
  });
});
