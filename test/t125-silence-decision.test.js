import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_QUESTIONS } from "../lib/hoi-benh/question-bank.js";
import { decideOnSilence } from "../lib/hoi-benh/silence-decision.js";

const byId = (id) => SAMPLE_QUESTIONS.find((q) => q.id === id);
const NOTHING = { actions: [], navigate: false };

describe("T125 decideOnSilence", () => {
  test("chon_mot khớp đúng một đáp án: select và sang câu kế", () => {
    const r = decideOnSilence({ question: byId("di-ung-thuoc"), text: "không a", currentSpeech: "" });
    assert.deepEqual(r, { actions: [{ type: "select", optionId: "khong" }], navigate: true });
  });

  test("chon_mot khớp kể cả có nhãn người nói và dấu câu", () => {
    const r = decideOnSilence({ question: byId("hut-thuoc"), text: "[Người nói 1]: Đã bỏ.", currentSpeech: "" });
    assert.deepEqual(r.actions, [{ type: "select", optionId: "da-bo" }]);
    assert.equal(r.navigate, true);
  });

  test("chon_mot không khớp: nối ghi chú, không sang câu", () => {
    const r = decideOnSilence({ question: byId("di-ung-thuoc"), text: "để tôi nhớ lại đã", currentSpeech: "ừm" });
    assert.deepEqual(r, { actions: [{ type: "speech", text: "ừm để tôi nhớ lại đã" }], navigate: false });
  });

  test("chon_mot nhập nhằng (khớp 2 đáp án) coi như không khớp", () => {
    const q = {
      id: "x", kind: "chon_mot", text: "?",
      options: [{ id: "a", label: "A", keywords: ["vang"] }, { id: "b", label: "B", keywords: ["vang"] }],
    };
    const r = decideOnSilence({ question: q, text: "vâng", currentSpeech: "" });
    assert.deepEqual(r, { actions: [{ type: "speech", text: "vâng" }], navigate: false });
  });

  test("chon_nhieu: luôn nối ghi chú, không sang câu, kể cả khi nói tên một đáp án", () => {
    const q = byId("trieu-chung");
    assert.deepEqual(decideOnSilence({ question: q, text: "đau đầu", currentSpeech: "" }), {
      actions: [{ type: "speech", text: "đau đầu" }], navigate: false,
    });
    assert.deepEqual(decideOnSilence({ question: q, text: "và sốt", currentSpeech: "đau đầu" }), {
      actions: [{ type: "speech", text: "đau đầu và sốt" }], navigate: false,
    });
  });

  test("noi_tu_do: nối vào lời cũ và sang câu kế", () => {
    const r = decideOnSilence({ question: byId("ly-do-kham"), text: "khám định kỳ", currentSpeech: "tôi bị mệt" });
    assert.deepEqual(r, { actions: [{ type: "speech", text: "tôi bị mệt khám định kỳ" }], navigate: true });
  });

  test("so: nối vào lời cũ và sang câu kế", () => {
    const r = decideOnSilence({ question: byId("so-ngay"), text: "ba ngày", currentSpeech: "" });
    assert.deepEqual(r, { actions: [{ type: "speech", text: "ba ngày" }], navigate: true });
    const r2 = decideOnSilence({ question: byId("so-ngay"), text: "ba", currentSpeech: "hai" });
    assert.equal(r2.actions[0].text, "hai ba");
  });

  test("text rỗng hoặc chỉ khoảng trắng, question null: không làm gì", () => {
    assert.deepEqual(decideOnSilence({ question: byId("so-ngay"), text: "", currentSpeech: "a" }), NOTHING);
    assert.deepEqual(decideOnSilence({ question: byId("so-ngay"), text: "   ", currentSpeech: "a" }), NOTHING);
    assert.deepEqual(decideOnSilence({ question: null, text: "xin chào", currentSpeech: "" }), NOTHING);
    assert.deepEqual(decideOnSilence({}), NOTHING);
  });

  test("lời nói được cắt khoảng trắng đầu/cuối trước khi nối", () => {
    const r = decideOnSilence({ question: byId("ly-do-kham"), text: "  đau lưng  ", currentSpeech: "" });
    assert.equal(r.actions[0].text, "đau lưng");
  });
});
