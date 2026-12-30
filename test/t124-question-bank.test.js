import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_QUESTIONS } from "../lib/hoi-benh/question-bank.js";

const KINDS = ["chon_mot", "chon_nhieu", "noi_tu_do", "so"];

describe("T124 ngân hàng câu hỏi mẫu", () => {
  test("có 8 câu và id duy nhất", () => {
    assert.equal(SAMPLE_QUESTIONS.length, 8);
    const ids = SAMPLE_QUESTIONS.map((q) => q.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  test("mỗi câu có group, text, kind hợp lệ", () => {
    for (const q of SAMPLE_QUESTIONS) {
      assert.ok(q.group && q.text, q.id);
      assert.ok(KINDS.includes(q.kind), q.id);
    }
  });

  test("câu chọn có ít nhất 2 đáp án, id đáp án duy nhất; keywords không dấu viết thường", () => {
    for (const q of SAMPLE_QUESTIONS.filter((x) => x.kind.startsWith("chon"))) {
      assert.ok(q.options.length >= 2, q.id);
      const ids = q.options.map((o) => o.id);
      assert.equal(new Set(ids).size, ids.length);
      for (const o of q.options)
        for (const k of o.keywords ?? []) assert.match(k, /^[a-z0-9 ]+$/, `${q.id}/${k}`);
    }
  });

  test("showIf trỏ tới câu đứng trước và đáp án có thật", () => {
    SAMPLE_QUESTIONS.forEach((q, i) => {
      if (!q.showIf) return;
      const refIndex = SAMPLE_QUESTIONS.findIndex((x) => x.id === q.showIf.questionId);
      assert.ok(refIndex >= 0 && refIndex < i, q.id);
      const ref = SAMPLE_QUESTIONS[refIndex];
      for (const optId of q.showIf.anyOf) assert.ok(ref.options.some((o) => o.id === optId));
    });
    assert.ok(SAMPLE_QUESTIONS.some((q) => q.showIf));
  });

  test("không chứa tên người hay số điện thoại thật", () => {
    const all = JSON.stringify(SAMPLE_QUESTIONS);
    assert.doesNotMatch(all, /\b0\d{9,10}\b/);
    assert.doesNotMatch(all, /\+84/);
    assert.doesNotMatch(all, /(Nguyễn|Trần|Lê Văn|Phạm)\s/);
  });
});
