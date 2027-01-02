// Kiểm thử T127 vòng 2: đơn vị PR, số chưa chắc [..?], đề xuất trống do dấu cách, và nháp khung trống. Chỉ dùng dữ liệu giả.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { planClaudeDraft } from "../lib/claude-draft/accept-plan.js";
import { findMeasureConflicts } from "../lib/measures/conflicts.js";
import { createEmptyMeasures, makeMeasure, setMeasure } from "../lib/measures/measures-state.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";

const CASE = { id: "CA-002", gender: "Nữ", age: 35 };
const BROKEN_DRAFT = "Ghi chú tự do đã mất tiêu đề mục";
const put = (m, path, v) => setMeasure(m, path, makeMeasure(v));
const bpLeft = (sys, dia) => put(put(createEmptyMeasures(), ["bp", "left", "sys"], sys), ["bp", "left", "dia"], dia);
const blocksOf = (draft) => extractEditableBlocksFromDraft(draft).blocks;
const skeleton = () => composeVietYDraft({ caseRecord: CASE });

describe("T127 vòng 2: số đo biên và nháp khung trống", () => {
  test("1. PR ghi kèm đơn vị (l/p, bpm, lần/phút, nhịp/phút) vẫn so và báo đúng số", () => {
    const srcLp = { handwritingText: "Phổi | 5,2 | 5,4 | 72 | 74 l/p | đều" };
    assert.deepEqual(findMeasureConflicts(srcLp, put(createEmptyMeasures(), ["pi", "phoi", "right", "pr"], 90)), ["Phổi PR(P): ghi chú ghi 74, khác số vừa nhập 90"]);
    assert.deepEqual(findMeasureConflicts(srcLp, put(createEmptyMeasures(), ["pi", "phoi", "right", "pr"], 74)), []);

    for (const unit of ["bpm", "lần/phút", "nhịp/phút"]) {
      const src = { handwritingText: `Phổi | 5,2 | 5,4 | 72 ${unit} | 74 | đều` };
      assert.deepEqual(findMeasureConflicts(src, put(createEmptyMeasures(), ["pi", "phoi", "left", "pr"], 85)), ["Phổi PR(T): ghi chú ghi 72, khác số vừa nhập 85"], `phải đọc được PR kèm đơn vị ${unit}`);
      assert.deepEqual(findMeasureConflicts(src, put(createEmptyMeasures(), ["pi", "phoi", "left", "pr"], 72)), []);
    }
  });

  test("2a. Số chưa chắc [..?] ở nhiệt độ và bảng PI: trùng không báo, khác báo kèm (chưa chắc)", () => {
    const tempSrc = { handwritingText: "Trán [37,2?]" };
    assert.deepEqual(findMeasureConflicts(tempSrc, put(createEmptyMeasures(), ["thermals", "forehead"], 37.2)), []);
    assert.deepEqual(findMeasureConflicts(tempSrc, put(createEmptyMeasures(), ["thermals", "forehead"], 36.5)), ["Trán: ghi chú ghi 37,2 (chưa chắc), khác số vừa nhập 36,5"]);

    const piSrc = { handwritingText: "Phổi | [5,2?] | 5,4 | [72?] | [74?] l/p | đều" };
    let samePi = put(createEmptyMeasures(), ["pi", "phoi", "left", "pi"], 5.2);
    samePi = put(put(samePi, ["pi", "phoi", "left", "pr"], 72), ["pi", "phoi", "right", "pr"], 74);
    assert.deepEqual(findMeasureConflicts(piSrc, samePi), []);

    let diffPi = put(createEmptyMeasures(), ["pi", "phoi", "left", "pi"], 7.7);
    diffPi = put(put(diffPi, ["pi", "phoi", "left", "pr"], 80), ["pi", "phoi", "right", "pr"], 90);
    assert.deepEqual(findMeasureConflicts(piSrc, diffPi), [
      "Phổi PI(T): ghi chú ghi 5,2 (chưa chắc), khác số vừa nhập 7,7",
      "Phổi PR(T): ghi chú ghi 72 (chưa chắc), khác số vừa nhập 80",
      "Phổi PR(P): ghi chú ghi 74 (chưa chắc), khác số vừa nhập 90",
    ]);
  });

  test("2b. Số chưa chắc [..?] ở huyết áp và nhịp tim (có tay và không rõ tay)", () => {
    const sidedSrc = { handwritingText: "Huyết áp Trái: 130/[85?]. Nhịp tim Trái: [76?]" };
    assert.deepEqual(findMeasureConflicts(sidedSrc, put(bpLeft(130, 85), ["bp", "left", "hr"], 76)), []);
    assert.deepEqual(findMeasureConflicts(sidedSrc, put(bpLeft(128, 82), ["bp", "left", "hr"], 90)), [
      "Huyết áp Trái: ghi chú ghi 130/85 (chưa chắc), khác số vừa nhập 128/82",
      "Nhịp tim Trái: ghi chú ghi 76 (chưa chắc), khác số vừa nhập 90",
    ]);

    const generalSrc = { handwritingText: "Huyết áp 130/[85?]. Nhịp tim [76?]" };
    // Trùng số bên trong [..?]: không cảnh báo, không thêm dòng ghi thêm
    const matchOne = put(bpLeft(130, 85), ["bp", "left", "hr"], 76);
    assert.deepEqual(findMeasureConflicts(generalSrc, matchOne), []);
    assert.doesNotMatch(composeLocalDraft({ caseRecord: CASE, ...generalSrc, measures: matchOne }).draft, /Ghi chú ghi thêm/);

    // Khác số khi mới nhập một tay: giữ nguyên dạng 130/[85?] ở dòng thêm và cảnh báo kèm (chưa chắc)
    const diffOne = put(bpLeft(128, 82), ["bp", "left", "hr"], 90);
    const { draft: oneArmDraft } = composeLocalDraft({ caseRecord: CASE, ...generalSrc, measures: diffOne });
    assert.ok(oneArmDraft.includes("  Ghi chú ghi thêm: huyết áp 130/[85?] mmHg, nhịp tim [76?] l/p (không ghi tay nào)"));
    assert.deepEqual(findMeasureConflicts(generalSrc, diffOne), [
      "Huyết áp: ghi chú ghi 130/85 (chưa chắc, không rõ tay), khác số vừa nhập",
      "Nhịp tim: ghi chú ghi 76 (chưa chắc, không rõ tay), khác số vừa nhập",
    ]);

    // Nhập đủ hai tay khác số chung chưa chắc: chỉ cảnh báo, không thêm dòng
    let diffTwo = put(put(put(diffOne, ["bp", "right", "sys"], 120), ["bp", "right", "dia"], 80), ["bp", "right", "hr"], 84);
    assert.doesNotMatch(composeLocalDraft({ caseRecord: CASE, ...generalSrc, measures: diffTwo }).draft, /Ghi chú ghi thêm/);
    assert.equal(findMeasureConflicts(generalSrc, diffTwo).length, 2);
  });

  test("3. Đề xuất trống: bản Claude ở 4a chỉ khác khung mẫu ở khoảng trắng cuối dòng thì không tạo đề xuất", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const baseClaude = composeVietYDraft({ caseRecord: CASE, speechText: "Mệt nhẹ.", bulletDraft: "- Mệt nhẹ [Nguồn: ghi âm]" });
    const padded4a = blocksOf(baseClaude).sec4a.split("\n").map((line) => `${line}   `).join("\n");
    const claudeWithSpaces = replaceEditableBlockInDraft(baseClaude, "sec4a", padded4a);

    const onBroken = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh, skeleton: skeleton(), claudeText: claudeWithSpaces, allowReplace: true, measures: m });
    assert.equal(onBroken.result, "applied");
    assert.match(blocksOf(onBroken.next.draft).sec4a, /128\/82/);
    assert.equal(onBroken.next.sync.offers.sec4a, undefined);

    // Nháp bình thường đang có 128/82 cũng không tạo đề xuất trống khi Claude chỉ khác dấu cách cuối dòng
    const onNormal = planClaudeDraft({ draft: fresh.draft, sync: null, fresh, skeleton: skeleton(), claudeText: claudeWithSpaces, allowReplace: false, measures: m });
    assert.equal(onNormal.result, "applied");
    assert.match(blocksOf(onNormal.next.draft).sec4a, /128\/82/);
    assert.equal(onNormal.next.sync.offers.sec4a, undefined);
  });

  test("4a. Nháp là khung trống do bác sĩ dán (sync = null): giữ số nhập ở 4a, bản Claude thành đề xuất", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({
      caseRecord: CASE,
      speechText: "Chóng mặt nhẹ.",
      handwritingText: "Huyết áp 130/85. SpO2 97%",
      bulletDraft: "- Chóng mặt nhẹ [Nguồn: ghi âm]",
    });
    const res = planClaudeDraft({ draft: skeleton(), sync: null, fresh, skeleton: skeleton(), claudeText, measures: m });
    assert.equal(res.result, "applied");
    const blocks = blocksOf(res.next.draft);
    assert.match(blocks.sec4a, /128\/82/);
    assert.doesNotMatch(blocks.sec4a, /130\/85/);
    assert.equal(res.next.sync.offers.sec4a?.from, "claude");
    assert.match(res.next.sync.offers.sec4a.text, /130\/85/);
    assert.match(res.next.sync.offers.sec4a.text, /97%/);
    assert.match(blocks.sec2a, /Chóng mặt nhẹ/);
  });

  test("4b. Mục bác sĩ đã tự sửa chữ trong 4a vẫn giữ luật cũ, không bị thay bằng fresh", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const customDraft = replaceEditableBlockInDraft(skeleton(), "sec4a", "  Áp huyết: bác sĩ tự ghi 140/90\n  YBS kết luận: theo dõi");
    const claudeText = composeVietYDraft({ caseRecord: CASE, handwritingText: "Huyết áp 130/85" });
    const res = planClaudeDraft({ draft: customDraft, sync: null, fresh, skeleton: skeleton(), claudeText, measures: m });
    assert.equal(res.result, "applied");
    assert.match(blocksOf(res.next.draft).sec4a, /bác sĩ tự ghi 140\/90/);
    assert.equal(res.next.sync.offers.sec4a?.from, "claude");
    assert.match(res.next.sync.offers.sec4a.text, /130\/85/);
  });

  test("4c. Không truyền measures với nháp khung trống trả kết quả giống hệt vòng 1 (4a lấy bản Claude)", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({ caseRecord: CASE, handwritingText: "Huyết áp 130/85. SpO2 97%" });
    const withoutArg = planClaudeDraft({ draft: skeleton(), sync: null, fresh, skeleton: skeleton(), claudeText });
    const withNull = planClaudeDraft({ draft: skeleton(), sync: null, fresh, skeleton: skeleton(), claudeText, measures: null });
    assert.deepEqual(withoutArg, withNull);
    assert.match(blocksOf(withoutArg.next.draft).sec4a, /130\/85/);
    assert.equal(withoutArg.next.sync.offers.sec4a, undefined);
  });

  test("5. Nhận nháp Claude khi nháp mất cấu trúc với số nhập ở 4d (nhiệt độ) và 4e (PI)", () => {
    let m = put(createEmptyMeasures(), ["thermals", "forehead"], 36.6);
    m = put(m, ["pi", "phoi", "left", "pi"], 5.5);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({ caseRecord: CASE, handwritingText: "Trán 37,4\nPhổi | 4,1 | 5,0 | 70 | 72" });
    const res = planClaudeDraft({ draft: BROKEN_DRAFT, sync: null, fresh, skeleton: skeleton(), claudeText, allowReplace: true, measures: m });
    assert.equal(res.result, "applied");
    const blocks = blocksOf(res.next.draft);
    assert.match(blocks.sec4d, /36,6°C/);
    assert.equal(res.next.sync.offers.sec4d?.from, "claude");
    assert.match(res.next.sync.offers.sec4d.text, /37,4°C/);
    assert.match(blocks.sec4e, /PI\(T\): 5,5/);
    assert.equal(res.next.sync.offers.sec4e?.from, "claude");
    assert.match(res.next.sync.offers.sec4e.text, /PI\(T\): 4,1/);
  });

  test("6. Vòng 3: nhịp tim ghi chữ lạ không đọc được thành số vẫn báo nguyên văn (có tay và không rõ tay)", () => {
    const twoHr = put(put(createEmptyMeasures(), ["bp", "left", "hr"], 90), ["bp", "right", "hr"], 84);
    for (const raw of ["[7x?]", "[76 hoặc 78?]", "[khoảng 76?]"]) {
      assert.deepEqual(
        findMeasureConflicts({ handwritingText: `Nhịp tim ${raw}` }, twoHr),
        [`Nhịp tim: ghi chú ghi ${raw} (không rõ tay), khác số vừa nhập`],
      );
    }
    assert.deepEqual(
      findMeasureConflicts({ handwritingText: "Nhịp tim Trái: [7x?]" }, twoHr),
      ["Nhịp tim Trái: ghi chú ghi [7x?], khác số vừa nhập 90"],
    );
  });

  test("7. Vòng 3: khung trống dán vào có dấu cách cuối dòng vẫn giữ 128/82, tạo đề xuất và không đụng ô bác sĩ sửa", () => {
    const m = bpLeft(128, 82);
    const fresh = composeLocalDraft({ caseRecord: CASE, measures: m });
    const claudeText = composeVietYDraft({ caseRecord: CASE, speechText: "Chóng mặt nhẹ.", handwritingText: "Huyết áp 130/85", bulletDraft: "- Chóng mặt nhẹ [Nguồn: ghi âm]" });
    const padded = skeleton().split("\n").map((line) => `${line} `).join("\n");
    const res = planClaudeDraft({ draft: padded, sync: null, fresh, skeleton: skeleton(), claudeText, measures: m });
    assert.equal(res.result, "applied");
    assert.match(blocksOf(res.next.draft).sec4a, /128\/82/);
    assert.doesNotMatch(blocksOf(res.next.draft).sec4a, /130\/85/);
    assert.equal(res.next.sync.offers.sec4a?.from, "claude");
    assert.match(res.next.sync.offers.sec4a.text, /130\/85/);
    assert.match(blocksOf(res.next.draft).sec2a, /Chóng mặt nhẹ/);
    assert.equal(res.next.sync.offers.sec2a, undefined);
    const custom = replaceEditableBlockInDraft(padded, "sec4a", "  Áp huyết: bác sĩ tự ghi 140/90 ");
    const resCustom = planClaudeDraft({ draft: custom, sync: null, fresh, skeleton: skeleton(), claudeText, measures: m });
    assert.equal(blocksOf(resCustom.next.draft).sec4a, "  Áp huyết: bác sĩ tự ghi 140/90 ");
    assert.equal(resCustom.next.sync.offers.sec4a?.from, "claude");
  });
});
