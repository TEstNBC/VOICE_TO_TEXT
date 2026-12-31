import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_QUESTIONS } from "../lib/hoi-benh/question-bank.js";
import { buildAnswerList, createInitialState, getCurrentQuestion, reduce } from "../lib/hoi-benh/session-state.js";
import { createSpeechSegmenter } from "../lib/hoi-benh/speech-utils.js";

const run = (state, ...actions) => actions.reduce(reduce, state);
const fresh = () => createInitialState(SAMPLE_QUESTIONS);
const next = { type: "next" };

describe("T125 reducer ca biên", () => {
  test("next khi đã finished ở câu cuối không tăng index", () => {
    let s = fresh();
    for (let i = 0; i < 7; i += 1) s = run(s, next);
    const last = s.index;
    assert.equal(s.finished, true);
    s = run(s, next, next);
    assert.equal(s.finished, true);
    assert.equal(s.index, last);
  });

  test("next ở câu cuối đánh dấu finished và index không vượt giới hạn", () => {
    let s = fresh();
    for (let i = 0; i < 20; i += 1) s = run(s, next);
    assert.equal(s.finished, true);
    assert.equal(s.index, buildAnswerList(s).length - 1);
  });

  test("prev xoá finished", () => {
    const s = run(fresh(), { type: "finish" }, { type: "prev" });
    assert.equal(s.finished, false);
  });

  test("edit làm câu phụ thuộc bị ẩn: biến khỏi buildAnswerList, index vẫn hợp lệ", () => {
    // Chọn "Có" ở câu dị ứng thì câu "di-ung-thuoc-gi" hiện; đi tới câu đó (index 4)
    let s = run(fresh(), next, next, next, { type: "select", optionId: "co" }, next);
    assert.equal(getCurrentQuestion(s).id, "di-ung-thuoc-gi");
    assert.ok(buildAnswerList(s).some((a) => a.questionId === "di-ung-thuoc-gi"));
    s = run(s, { type: "edit", questionId: "di-ung-thuoc", patch: { choiceIds: ["khong"] } });
    const ids = buildAnswerList(s).map((a) => a.questionId);
    assert.ok(!ids.includes("di-ung-thuoc-gi"));
    assert.ok(s.index >= 0 && s.index < ids.length);
    assert.ok(getCurrentQuestion(s));
  });
});

describe("T125 segmenter ca biên", () => {
  test("nhãn [Người nói 1]: nằm đúng tại mốc thì bị bỏ khỏi chữ câu mới", () => {
    const seg = createSpeechSegmenter();
    seg.update("tôi bị đau đầu");
    seg.markBoundary();
    const r = seg.update("tôi bị đau đầu [Người nói 1]: ba ngày");
    assert.equal(r.text, "ba ngày");
  });

  test("nhãn nằm ngay đầu chuỗi vẫn được bỏ", () => {
    const seg = createSpeechSegmenter();
    assert.equal(seg.update("[Người nói 1]: xin chào").text, "xin chào");
  });

  test("markBoundary rồi chuỗi dài ra tiếp: chỉ lấy phần sau mốc", () => {
    const seg = createSpeechSegmenter();
    seg.update("câu một");
    seg.markBoundary();
    assert.deepEqual(seg.update("câu một"), { text: "", changed: false });
    assert.deepEqual(seg.update("câu một câu hai"), { text: "câu hai", changed: true });
    assert.deepEqual(seg.update("câu một câu hai nữa"), { text: "câu hai nữa", changed: true });
  });
});
