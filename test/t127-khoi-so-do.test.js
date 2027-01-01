// Kiểm thử T127: khối "Số đo" nhập tay. Chỉ dùng dữ liệu giả.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { applyAiDraft, applyAutoDraft } from "../lib/auto-draft/draft-sync.js";
import { findMeasureConflicts } from "../lib/measures/conflicts.js";
import { overlayMeasureBlocks } from "../lib/measures/overlay.js";
import { createEmptyMeasures, hasAnyMeasure, makeMeasure, setMeasure } from "../lib/measures/measures-state.js";
import { parseMeasureInput } from "../lib/measures/ranges.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { createEmptyCaseDraft } from "../lib/doctor-workspace-helpers.js";
import { isCaseLockedForEditing } from "../lib/review/case-workflow.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const CASE = { id: "CA-001", gender: "Nam", age: 40 };
const put = (m, path, v) => setMeasure(m, path, makeMeasure(v));
const parse = (draft) => parseDraftForVietYTemplate(draft.split("\n"));
const fullMeasures = () => {
  let m = createEmptyMeasures();
  for (const [p, v] of [[["bp", "left", "sys"], 128], [["bp", "left", "dia"], 82], [["bp", "left", "hr"], 70], [["bp", "right", "sys"], 120], [["bp", "right", "dia"], 80], [["bp", "right", "hr"], 72], [["spo2"], 98],
    [["thermals", "forehead"], 36.5], [["thermals", "palm"], 36.2], [["thermals", "sole"], 35.8],
    [["pi", "phoi", "left", "pi"], 5.2], [["pi", "phoi", "right", "pi"], 5.4], [["pi", "phoi", "left", "pr"], 71], [["pi", "phoi", "right", "pr"], 73]]) m = put(m, p, v);
  return setMeasure(m, ["pi", "phoi", "wave"], "đều");
};

describe("T127 khối Số đo", () => {
  test("1. Không có measures: nháp giống hệt", () => {
    const sources = { caseRecord: CASE, handwritingText: "Huyết áp T: 130/85 P: 125/80. Trán 36,6" };
    const base = composeVietYDraft(sources);
    assert.equal(composeVietYDraft({ ...sources, measures: null }), base);
    assert.equal(composeVietYDraft({ ...sources, measures: createEmptyMeasures() }), base);
  });

  test("2. Nhập đủ: 4a, 4d, 4e đúng và Trái/Phải không đổi chỗ", () => {
    const { draft } = composeLocalDraft({ caseRecord: CASE, measures: fullMeasures() });
    const parsed = parse(draft);
    assert.match(parsed.sec4a[0], /Áp huyết: T: 128\/82 \/ P: 120\/80 mmHg \| Nhịp tim: T: 70 \/ P: 72 l\/p \| SpO2: 98%/);
    assert.match(parsed.sec4dLines[0], /^Trán .*: 36,5°C \| trong chuẩn/);
    assert.match(parsed.sec4dLines[1], /: 36,2°C/);
    assert.match(parsed.sec4dLines[2], /: 35,8°C/);
    const row = parsed.piRows.find((r) => r.key === "phoi");
    assert.ok(row, "có dòng Phổi");
    assert.match(JSON.stringify(row), /5,2/);
    assert.ok(JSON.stringify(row).indexOf("5,2") < JSON.stringify(row).indexOf("5,4"), "PI(T) đứng trước PI(P)");
    assert.match(parsed.sec4eLines[0], /PI\(T\): 5,2 \| PI\(P\): 5,4 \| PR\(T\): 71 \| PR\(P\): 73 \| Sóng: đều/);
  });

  test("3. Chỉ nhập tay Trái: tay Phải vẫn trống", () => {
    let m = createEmptyMeasures();
    m = put(put(m, ["bp", "left", "sys"], 128), ["bp", "left", "dia"], 82);
    const { draft } = composeLocalDraft({ caseRecord: CASE, measures: m });
    assert.match(parse(draft).sec4a[0], /T: 128\/82 \/ P: \[chưa có\]/);
  });

  test("3b. Huyết áp thiếu tâm trương hoặc tâm thu <= tâm trương thì chưa vào nháp", () => {
    let m = put(createEmptyMeasures(), ["bp", "left", "sys"], 128);
    assert.match(parse(composeLocalDraft({ caseRecord: CASE, measures: m }).draft).sec4a[0], /Áp huyết: \[chưa có trong nguồn\]/);
    m = put(m, ["bp", "left", "dia"], 130);
    assert.match(parse(composeLocalDraft({ caseRecord: CASE, measures: m }).draft).sec4a[0], /Áp huyết: \[chưa có trong nguồn\]/);
  });

  test("4. Ghi chú 130/85, nhập 128/82: nháp dùng số nhập và có cảnh báo", () => {
    const sources = { handwritingText: "Huyết áp T: 130/85 P: 125/80" };
    let m = put(put(createEmptyMeasures(), ["bp", "left", "sys"], 128), ["bp", "left", "dia"], 82);
    const { draft } = composeLocalDraft({ caseRecord: CASE, ...sources, measures: m });
    assert.match(parse(draft).sec4a[0], /T: 128\/82 \/ P: 125\/80/);
    const conflicts = findMeasureConflicts(sources, m);
    assert.equal(conflicts.length, 1);
    assert.match(conflicts[0], /130\/85.*khác số vừa nhập 128\/82/);
    assert.deepEqual(findMeasureConflicts(sources, createEmptyMeasures()), []);
  });

  test("5. 36,5 và 36.5 như nhau; 365 bị chặn", () => {
    assert.deepEqual(parseMeasureInput("temp", "36,5"), parseMeasureInput("temp", "36.5"));
    assert.equal(parseMeasureInput("temp", "36,5").value, 36.5);
    assert.equal(parseMeasureInput("temp", "365").status, "error");
    assert.equal(parseMeasureInput("temp", "abc").status, "error");
    assert.equal(parseMeasureInput("temp", "").status, "empty");
    assert.equal(parseMeasureInput("pi", "0").status, "error");
    assert.equal(parseMeasureInput("spo2", "101").status, "error");
  });

  test("6. Gộp AI xong số đo còn nguyên", () => {
    const m = fullMeasures();
    const src = { caseRecord: CASE, speechText: "Đau đầu hai ngày.", measures: m };
    const local = composeLocalDraft(src);
    const synced = applyAutoDraft({ draft: "", sync: null, fresh: local });
    // Bản AI gộp từ server không có số đo
    const aiDraft = composeVietYDraft({ caseRecord: CASE, speechText: src.speechText });
    const keptAi = overlayMeasureBlocks(aiDraft, local.draft, m);
    const merged = applyAiDraft({ draft: synced.draft, sync: synced.sync, aiDraft: keptAi, fresh: local });
    const after = applyAutoDraft({ ...merged, fresh: composeLocalDraft(src) });
    const parsed = parse(after.draft);
    assert.match(parsed.sec4a[0], /T: 128\/82 \/ P: 120\/80/);
    assert.match(parsed.sec4eLines[0], /PI\(T\): 5,2/);
    assert.equal(Object.keys(after.sync.offers).length, 0);
    assert.equal(overlayMeasureBlocks(aiDraft, local.draft, null), aiDraft);
  });

  test("7. Ca khóa không đổi được; số của từng ca tách riêng", () => {
    assert.equal(isCaseLockedForEditing("pending_review"), true);
    assert.equal(createEmptyCaseDraft().measures ?? null, null);
    assert.equal(hasAnyMeasure(createEmptyMeasures()), false);
    const a = put(createEmptyMeasures(), ["spo2"], 97);
    const b = createEmptyMeasures();
    assert.equal(hasAnyMeasure(a), true);
    assert.equal(hasAnyMeasure(b), false);
    assert.equal(createEmptyMeasures().spo2, null, "setMeasure không sửa bản cũ");
  });
});
