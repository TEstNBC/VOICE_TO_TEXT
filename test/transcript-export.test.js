// Kiểm thử T28: đếm người nói, tóm tắt theo người nói và tên tệp .txt của lời trao đổi.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildTranscriptFileName,
  countSpeakers,
  summarizeSpeakers,
} from "../lib/soniox/transcript-export.js";

describe("T28 — sao chép / tải .txt và tóm tắt người nói", () => {
  test("countSpeakers: không nhãn → 0, hai người → 2, nhãn lặp không đếm thêm, rỗng/null không lỗi", () => {
    assert.equal(countSpeakers("Ho khan 3 ngày."), 0);
    assert.equal(countSpeakers("[Người nói 1]: Chào bác sĩ.\n[Người nói 2]: Dạ chào."), 2);
    assert.equal(countSpeakers("[Người nói 1]: a\n[Người nói 2]: b\n[Người nói 1]: c"), 2);
    assert.equal(countSpeakers(""), 0);
    assert.equal(countSpeakers(null), 0);
  });

  test("summarizeSpeakers: đếm đúng lượt và số từ theo thứ tự xuất hiện", () => {
    const text = "[Người nói 1]: Tôi bị ho khan.\n[Người nói 2]: Ho từ bao giờ?\n[Người nói 1]: Ba ngày nay.";
    assert.deepEqual(summarizeSpeakers(text), [
      { label: "1", turns: 2, words: 7 },
      { label: "2", turns: 1, words: 4 },
    ]);
  });

  test("summarizeSpeakers: văn bản không nhãn → mảng rỗng", () => {
    assert.deepEqual(summarizeSpeakers("Ho khan 3 ngày, không sốt."), []);
  });

  test("buildTranscriptFileName: đúng mẫu loi-trao-doi-YYYYMMDD-HHMM.txt với ngày cố định", () => {
    const date = new Date(2026, 11, 21, 9, 5);
    assert.equal(buildTranscriptFileName(date), "loi-trao-doi-20261221-0905.txt");
  });
});
