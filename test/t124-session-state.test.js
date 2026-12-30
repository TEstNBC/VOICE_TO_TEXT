import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_QUESTIONS } from "../lib/hoi-benh/question-bank.js";
import {
  buildAnswerList,
  createInitialState,
  getCurrentQuestion,
  getProgress,
  getVisibleQuestions,
  reduce,
} from "../lib/hoi-benh/session-state.js";

const run = (state, ...actions) => actions.reduce(reduce, state);
const fresh = () => createInitialState(SAMPLE_QUESTIONS);
// Đưa tới câu "di-ung-thuoc" (index 3)
const atAllergy = () => run(fresh(), { type: "next" }, { type: "next" }, { type: "next" });

describe("T124 session-state", () => {
  test("trạng thái đầu", () => {
    const s = fresh();
    assert.equal(s.index, 0);
    assert.equal(s.finished, false);
    assert.deepEqual(s.answers["ly-do-kham"], { choiceIds: [], speech: "", typed: "", skipped: false, edited: false });
    assert.equal(getVisibleQuestions(s.questions, s.answers).length, 7);
    assert.deepEqual(getProgress(s), { current: 1, total: 7 });
  });

  test("chọn một thay thế, chọn nhiều bật/tắt, đáp án lạ bị bỏ qua", () => {
    let s = atAllergy();
    s = run(s, { type: "select", optionId: "co" }, { type: "select", optionId: "khong" });
    assert.deepEqual(s.answers["di-ung-thuoc"].choiceIds, ["khong"]);
    assert.equal(reduce(s, { type: "select", optionId: "xyz" }), s);
    let m = run(fresh(), { type: "next" });
    m = run(m, { type: "select", optionId: "ho" }, { type: "select", optionId: "sot" });
    assert.deepEqual(m.answers["trieu-chung"].choiceIds, ["ho", "sot"]);
    m = run(m, { type: "select", optionId: "ho" });
    assert.deepEqual(m.answers["trieu-chung"].choiceIds, ["sot"]);
  });

  test("showIf: chọn Có thì hiện câu dị ứng gì, đổi sang Không thì ẩn và không tính", () => {
    let s = run(atAllergy(), { type: "select", optionId: "co" });
    assert.equal(getVisibleQuestions(s.questions, s.answers).length, 8);
    s = run(s, { type: "next" }, { type: "typed", text: "kháng sinh X" });
    assert.equal(getCurrentQuestion(s).id, "di-ung-thuoc-gi");
    s = run(s, { type: "prev" }, { type: "select", optionId: "khong" });
    const list = buildAnswerList(s);
    assert.equal(list.length, 7);
    assert.ok(!list.some((a) => a.questionId === "di-ung-thuoc-gi"));
    assert.equal(getCurrentQuestion(s).id, "di-ung-thuoc");
  });

  test("next/prev giữ index trong biên; next ở câu cuối đặt finished", () => {
    let s = run(fresh(), { type: "prev" });
    assert.equal(s.index, 0);
    for (let i = 0; i < 6; i++) s = run(s, { type: "next" });
    assert.equal(s.index, 6);
    assert.equal(s.finished, false);
    s = run(s, { type: "next" });
    assert.equal(s.finished, true);
    assert.equal(s.index, 6);
    assert.deepEqual(getProgress(s), { current: 7, total: 7 });
  });

  test("skip xoá trả lời, trả lời lại thì bỏ cờ skipped; finish; reset", () => {
    let s = run(fresh(), { type: "typed", text: "đau bụng" }, { type: "skip" });
    assert.equal(s.answers["ly-do-kham"].typed, "");
    assert.equal(s.answers["ly-do-kham"].skipped, true);
    assert.equal(s.index, 0);
    s = run(s, { type: "speech", text: "đau lưng" });
    assert.equal(s.answers["ly-do-kham"].skipped, false);
    s = run(s, { type: "finish" });
    assert.equal(s.finished, true);
    s = run(s, { type: "reset" });
    assert.deepEqual(s, fresh());
  });

  test("edit đặt edited:true, lọc đáp án không có thật, ảnh hưởng showIf", () => {
    let s = run(fresh(), { type: "edit", questionId: "di-ung-thuoc", patch: { choiceIds: ["co", "bay"] } });
    assert.deepEqual(s.answers["di-ung-thuoc"].choiceIds, ["co"]);
    assert.equal(s.answers["di-ung-thuoc"].edited, true);
    assert.equal(getVisibleQuestions(s.questions, s.answers).length, 8);
    s = run(s, { type: "edit", questionId: "ly-do-kham", patch: { typed: "ho 3 ngày" } });
    assert.equal(s.answers["ly-do-kham"].typed, "ho 3 ngày");
    assert.equal(reduce(s, { type: "edit", questionId: "khong-co", patch: {} }), s);
  });

  test("buildAnswerList đủ 5 giá trị way", () => {
    let s = fresh();
    s = run(s, { type: "typed", text: "đau đầu" }, { type: "next" }); // go
    s = run(s, { type: "select", optionId: "ho" }, { type: "next" }); // chon
    s = run(s, { type: "speech", text: "hai ngày" }, { type: "next" }); // noi
    s = run(s, { type: "skip" }, { type: "next" }); // bo-qua (di-ung-thuoc), câu kế thuoc-dang-dung chưa trả lời
    const list = buildAnswerList(s);
    assert.deepEqual(
      list.map((a) => a.way),
      ["go", "chon", "noi", "bo-qua", "chua-tra-loi", "chua-tra-loi", "chua-tra-loi"],
    );
    assert.deepEqual(list[1].choiceLabels, ["Ho"]);
    assert.equal(list[0].kind, "noi_tu_do");
    assert.equal(list[2].speech, "hai ngày");
  });

  test("action lạ giữ nguyên state", () => {
    const s = fresh();
    assert.equal(reduce(s, { type: "khong-biet" }), s);
  });
});
