import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_QUESTIONS } from "../lib/hoi-benh/question-bank.js";
import {
  SILENCE_MS_DEFAULT,
  createSpeechSegmenter,
  isSilenceElapsed,
  matchSpokenOption,
  stripSpeakerLabels,
} from "../lib/hoi-benh/speech-utils.js";

const allergy = SAMPLE_QUESTIONS.find((q) => q.id === "di-ung-thuoc");
const smoking = SAMPLE_QUESTIONS.find((q) => q.id === "hut-thuoc");
const symptoms = SAMPLE_QUESTIONS.find((q) => q.id === "trieu-chung");

describe("T124 stripSpeakerLabels & silence", () => {
  test("bỏ nhãn người nói và gom khoảng trắng", () => {
    assert.equal(stripSpeakerLabels("[Người nói 1]: tôi  bị ho\n[Người nói 2]: dạ"), "tôi bị ho dạ");
    assert.equal(stripSpeakerLabels(null), "");
  });

  test("isSilenceElapsed", () => {
    assert.equal(SILENCE_MS_DEFAULT, 1200);
    assert.equal(isSilenceElapsed({ lastChangeAt: null, now: 9999, silenceMs: 1200 }), false);
    assert.equal(isSilenceElapsed({ lastChangeAt: 1000, now: 2199, silenceMs: 1200 }), false);
    assert.equal(isSilenceElapsed({ lastChangeAt: 1000, now: 2200, silenceMs: 1200 }), true);
  });
});

describe("T124 matchSpokenOption", () => {
  test("khớp nguyên câu, bỏ dấu, dấu câu, hoa thường", () => {
    assert.equal(matchSpokenOption(allergy, "Có."), "co");
    assert.equal(matchSpokenOption(allergy, "  Không, ạ! "), "khong"); // "khong a" khớp sau bỏ dấu câu
  });

  test('"không" không khớp nhầm "có", nhãn người nói được bỏ', () => {
    assert.equal(matchSpokenOption(allergy, "Không"), "khong");
    assert.equal(matchSpokenOption(allergy, "[Người nói 1]: Có"), "co");
    assert.equal(matchSpokenOption(smoking, "đã bỏ rồi"), "da-bo");
  });

  test("câu dài, rỗng, nhập nhằng, sai loại câu đều trả null", () => {
    assert.equal(matchSpokenOption(allergy, "Có nhưng không nhớ tên thuốc"), null);
    assert.equal(matchSpokenOption(allergy, ""), null);
    assert.equal(matchSpokenOption(symptoms, "ho"), null);
    const ambiguous = { kind: "chon_mot", options: [{ id: "a", keywords: ["vang"] }, { id: "b", keywords: ["vang"] }] };
    assert.equal(matchSpokenOption(ambiguous, "vâng"), null);
    assert.equal(matchSpokenOption(null, "co"), null);
  });
});

describe("T124 createSpeechSegmenter", () => {
  test("cắt theo mốc và báo changed", () => {
    const seg = createSpeechSegmenter();
    assert.deepEqual(seg.update("tôi bị ho"), { text: "tôi bị ho", changed: true });
    assert.deepEqual(seg.update("tôi bị ho"), { text: "tôi bị ho", changed: false });
    seg.markBoundary();
    assert.deepEqual(seg.update("tôi bị ho hai ngày"), { text: "hai ngày", changed: true });
  });

  test("discard dời mốc tới cuối và trả rỗng", () => {
    const seg = createSpeechSegmenter();
    seg.update("loa đang đọc");
    assert.deepEqual(seg.update("loa đang đọc câu hỏi", { discard: true }), { text: "", changed: false });
    assert.deepEqual(seg.update("loa đang đọc câu hỏi có"), { text: "có", changed: true });
  });

  test("chuỗi ngắn lại thì kéo mốc, không lỗi; resetSession về 0", () => {
    const seg = createSpeechSegmenter();
    seg.update("một hai ba bốn");
    seg.markBoundary();
    assert.deepEqual(seg.update("một hai"), { text: "", changed: false });
    assert.deepEqual(seg.update("một hai ba"), { text: "ba", changed: true });
    seg.resetSession();
    assert.deepEqual(seg.update("phiên mới"), { text: "phiên mới", changed: true });
  });

  test("bỏ nhãn người nói trong chữ trả về", () => {
    const seg = createSpeechSegmenter();
    assert.equal(seg.update("[Người nói 1]: xin chào").text, "xin chào");
  });
});
