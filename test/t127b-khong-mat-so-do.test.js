// Kiểm thử T127 vòng sửa: khối "Số đo" không làm mất số. Chỉ dùng dữ liệu giả.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { applyAutoDraft } from "../lib/auto-draft/draft-sync.js";
import { planClaudeDraft } from "../lib/claude-draft/accept-plan.js";
import { findMeasureConflicts } from "../lib/measures/conflicts.js";
import { createEmptyMeasures, makeMeasure, setMeasure } from "../lib/measures/measures-state.js";
import { parseMeasureInput } from "../lib/measures/ranges.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft } from "../lib/merge/viet-y-editor-sync.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const CASE = { id: "CA-001", gender: "Nam", age: 40 };
const BROKEN_DRAFT = "Ghi chú tự do đã mất tiêu đề mục";
const put = (m, path, v) => setMeasure(m, path, makeMeasure(v));
const bpLeft = (sys, dia) => put(put(createEmptyMeasures(), ["bp", "left", "sys"], sys), ["bp", "left", "dia"], dia);
const blocksOf = (draft) => extractEditableBlocksFromDraft(draft).blocks;
const parse = (draft) => parseDraftForVietYTemplate(draft.split("\n"));
const skeleton = () => composeVietYDraft({ caseRecord: CASE });

describe("T127 vòng sửa: không mất số đo", () => {
  test("1. Lỗi 1: nháp tự do + nhận Claude không làm mất số 4a, tạo đề xuất sec4a, lấy 2a từ Claude", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({
      caseRecord: CASE,
      speechText: "Đau đầu nhẹ buổi sáng.",
      handwritingText: "Huyết áp 130/85. SpO2 97%",
      bulletDraft: "- Đau đầu nhẹ buổi sáng [Nguồn: ghi âm]",
    });
    const res = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh, skeleton: skeleton(), claudeText, allowReplace: true, measures: m });
    assert.equal(res.result, "applied");
    const blocks = blocksOf(res.next.draft);
    assert.match(blocks.sec4a, /128\/82/);
    assert.doesNotMatch(blocks.sec4a, /130\/85/);
    assert.equal(res.next.sync.offers.sec4a?.from, "claude");
    assert.match(res.next.sync.offers.sec4a.text, /130\/85/);
    assert.match(res.next.sync.offers.sec4a.text, /97%/);
    assert.match(blocks.sec2a, /Đau đầu nhẹ buổi sáng/);
  });

  test("2. Lỗi 1: chỉ nhập huyết áp, Claude có nhiệt độ thì 4d lấy bản Claude và không tạo đề xuất sec4d", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({ caseRecord: CASE, handwritingText: "Huyết áp 130/85. SpO2 97%. Trán 37,2" });
    const res = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh, skeleton: skeleton(), claudeText, allowReplace: true, measures: m });
    assert.equal(res.result, "applied");
    assert.match(blocksOf(res.next.draft).sec4d, /37,2°C/);
    assert.equal(res.next.sync.offers.sec4d, undefined);
  });

  test("3. Lỗi 1: Claude không có số ở 4a thì giữ 128/82 và không tạo đề xuất sec4a", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({ caseRecord: CASE, speechText: "Mệt nhẹ.", bulletDraft: "- Mệt nhẹ [Nguồn: ghi âm]" });
    const res = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh, skeleton: skeleton(), claudeText, allowReplace: true, measures: m });
    assert.equal(res.result, "applied");
    assert.match(blocksOf(res.next.draft).sec4a, /128\/82/);
    assert.equal(res.next.sync.offers.sec4a, undefined);
  });

  test("4. Lỗi 1: không truyền measures trả kết quả giống hệt null và 4a là bản Claude", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({ caseRecord: CASE, handwritingText: "Huyết áp 130/85. SpO2 97%" });
    const withoutArg = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh, skeleton: skeleton(), claudeText, allowReplace: true });
    const withNull = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh, skeleton: skeleton(), claudeText, allowReplace: true, measures: null });
    assert.deepEqual(withoutArg, withNull);
    assert.match(blocksOf(withoutArg.next.draft).sec4a, /130\/85/);
    assert.match(blocksOf(withoutArg.next.draft).sec4a, /97%/);
  });

  test("5. Lỗi 1: sau ca 1 chạy applyAutoDraft giữ 128/82; đổi sang 130/80 thì nháp cập nhật theo", () => {
    const m1 = bpLeft(128, 82);
    const fresh1 = composeLocalDraft({ caseRecord: CASE, measures: m1 });
    const claudeText = composeVietYDraft({ caseRecord: CASE, handwritingText: "Huyết áp 130/85. SpO2 97%" });
    const planned = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh: fresh1, skeleton: skeleton(), claudeText, allowReplace: true, measures: m1 });
    const afterSame = applyAutoDraft({ draft: planned.next.draft, sync: planned.next.sync, fresh: fresh1 });
    assert.match(blocksOf(afterSame.draft).sec4a, /128\/82/);
    const fresh2 = composeLocalDraft({ caseRecord: CASE, measures: bpLeft(130, 80) });
    const afterEdit = applyAutoDraft({ draft: afterSame.draft, sync: afterSame.sync, fresh: fresh2 });
    assert.match(blocksOf(afterEdit.draft).sec4a, /130\/80/);
  });

  test("6. Lỗi 2: nhập một tay khác số chung -> giữ dòng ghi thêm và có hai cảnh báo", () => {
    const sources = { handwritingText: "Huyết áp 130/85. Nhịp tim 76" };
    const m = put(bpLeft(128, 82), ["bp", "left", "hr"], 90);
    const { draft } = composeLocalDraft({ caseRecord: CASE, ...sources, measures: m });
    assert.match(draft, /T: 128\/82 \/ P: \[chưa có\]/);
    assert.ok(draft.includes("  Ghi chú ghi thêm: huyết áp 130/85 mmHg, nhịp tim 76 l/p (không ghi tay nào)"));
    const conflicts = findMeasureConflicts(sources, m);
    assert.equal(conflicts.length, 2);
    assert.ok(conflicts.includes("Huyết áp: ghi chú ghi 130/85 (không rõ tay), khác số vừa nhập"));
    assert.ok(conflicts.includes("Nhịp tim: ghi chú ghi 76 (không rõ tay), khác số vừa nhập"));
  });

  test("7. Lỗi 2: nhập đủ hai tay khác số chung chỉ cảnh báo; trùng một tay không thêm dòng, không cảnh báo", () => {
    const sources = { handwritingText: "Huyết áp 130/85. Nhịp tim 76" };
    let bothDiff = put(bpLeft(128, 82), ["bp", "left", "hr"], 90);
    bothDiff = put(put(put(bothDiff, ["bp", "right", "sys"], 120), ["bp", "right", "dia"], 80), ["bp", "right", "hr"], 84);
    assert.doesNotMatch(composeLocalDraft({ caseRecord: CASE, ...sources, measures: bothDiff }).draft, /Ghi chú ghi thêm/);
    assert.equal(findMeasureConflicts(sources, bothDiff).length, 2);

    // Số chung trùng một tay (1 tay và 2 tay): coi cùng lần đo
    const oneMatch = put(bpLeft(130, 85), ["bp", "left", "hr"], 76);
    assert.doesNotMatch(composeLocalDraft({ caseRecord: CASE, ...sources, measures: oneMatch }).draft, /Ghi chú ghi thêm/);
    assert.deepEqual(findMeasureConflicts(sources, oneMatch), []);
    const twoMatch = put(put(put(put(bpLeft(128, 82), ["bp", "left", "hr"], 90), ["bp", "right", "sys"], 130), ["bp", "right", "dia"], 85), ["bp", "right", "hr"], 76);
    assert.doesNotMatch(composeLocalDraft({ caseRecord: CASE, ...sources, measures: twoMatch }).draft, /Ghi chú ghi thêm/);
    assert.deepEqual(findMeasureConflicts(sources, twoMatch), []);
  });

  test("8. Lỗi 2: chỉ huyết áp chung khác, không có nhịp tim -> dòng thêm chỉ có huyết áp", () => {
    const { draft } = composeLocalDraft({ caseRecord: CASE, handwritingText: "Huyết áp 130/85", measures: bpLeft(128, 82) });
    assert.ok(draft.includes("  Ghi chú ghi thêm: huyết áp 130/85 mmHg (không ghi tay nào)"));
    assert.doesNotMatch(draft, /Ghi chú ghi thêm:.*nhịp tim/);
  });

  test("9. Lỗi 2: parseDraftForVietYTemplate đặt cả dòng huyết áp và dòng thêm vào sec4a, không lệch mục", () => {
    const m = put(bpLeft(128, 82), ["bp", "left", "hr"], 90);
    const { draft } = composeLocalDraft({ caseRecord: CASE, handwritingText: "Huyết áp 130/85. Nhịp tim 76", measures: m });
    const parsed = parse(draft);
    assert.equal(parsed.sec4a.length, 2);
    assert.match(parsed.sec4a[0], /^Áp huyết: T: 128\/82 \/ P: \[chưa có\]/);
    assert.equal(parsed.sec4a[1], "Ghi chú ghi thêm: huyết áp 130/85 mmHg, nhịp tim 76 l/p (không ghi tay nào)");
    assert.match(parsed.sec4b[0], /^pH nước tiểu:/);
  });

  test("10. Lỗi nhẹ 3: cảnh báo khác số bảng PI (PI và PR), so bằng số", () => {
    const sources = { handwritingText: "Phổi | 5,2 | 5,4 | 72 | 74" };
    const diffPi = put(createEmptyMeasures(), ["pi", "phoi", "left", "pi"], 7.7);
    assert.deepEqual(findMeasureConflicts(sources, diffPi), ["Phổi PI(T): ghi chú ghi 5,2, khác số vừa nhập 7,7"]);
    assert.deepEqual(findMeasureConflicts(sources, put(createEmptyMeasures(), ["pi", "phoi", "left", "pi"], 5.2)), []);
    const diffPr = put(createEmptyMeasures(), ["pi", "phoi", "left", "pr"], 80);
    assert.deepEqual(findMeasureConflicts(sources, diffPr), ["Phổi PR(T): ghi chú ghi 72, khác số vừa nhập 80"]);
  });

  test("11. Lỗi nhẹ 4: tâm thu, tâm trương, nhịp tim, PR chặn số lẻ; SpO2 và nhiệt độ vẫn nhận", () => {
    for (const kind of ["sys", "dia", "hr", "pr"]) {
      assert.equal(parseMeasureInput(kind, "128,5").status, "error", `${kind} phải chặn 128,5`);
      assert.equal(parseMeasureInput(kind, "128.5").status, "error", `${kind} phải chặn 128.5`);
    }
    assert.deepEqual(parseMeasureInput("spo2", "97,5"), { status: "ok", value: 97.5 });
    assert.deepEqual(parseMeasureInput("temp", "36,5"), { status: "ok", value: 36.5 });
  });

  test("12. Lỗi nhẹ 5: SpO2 97,5 ở hai bên không cảnh báo; khác nhau hiện dấu phẩy", () => {
    const sources = { handwritingText: "SpO2 97,5%" };
    assert.deepEqual(findMeasureConflicts(sources, put(createEmptyMeasures(), ["spo2"], 97.5)), []);
    assert.deepEqual(findMeasureConflicts(sources, put(createEmptyMeasures(), ["spo2"], 98)), ["SpO2: ghi chú ghi 97,5, khác số vừa nhập 98"]);
  });

  test("13. Lỗi nhẹ 6: Sóng chứa '|' không tràn sang PR(T)", () => {
    const m = setMeasure(createEmptyMeasures(), ["pi", "phoi", "wave"], "đều | không");
    const { draft } = composeLocalDraft({ caseRecord: CASE, measures: m });
    const row = parse(draft).piRows.find((r) => r.key === "phoi");
    assert.equal(row?.wave, "đều không");
    assert.equal(row?.prLeft, "[trống]");
    assert.equal(row?.prRight, "[trống]");
  });
});
