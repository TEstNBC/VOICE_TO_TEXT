// Kiểm thử đơn vị hàm thuần checkSymptoms (T64): đủ 11 ca bắt buộc, đối chiếu câu gốc, phủ định, số 0..99, PII và khử trùng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { checkSymptoms } from "../lib/symptoms/symptom-check.js";

function runOne(speechText, item) {
  return checkSymptoms({ aiText: JSON.stringify([item]), speechText });
}

describe("T64 — checkSymptoms (11 ca bắt buộc và các chốt chặn hậu kiểm)", () => {
  test("1. 'tôi ho khan ba ngày nay' + 'Ho khan, 3 ngày' -> giữ, chắc", () => {
    const speech = "tôi ho khan ba ngày nay";
    const res = runOne(speech, { text: "Ho khan, 3 ngày", quote: speech, certain: true });
    assert.deepEqual(res, [{ text: "Ho khan, 3 ngày", quote: speech, certain: true }]);
  });

  test("2. 'không, tôi không sốt' + AI trả 'Sốt' -> chữ thành câu gốc, chưa rõ", () => {
    const speech = "không, tôi không sốt";
    const res = runOne(speech, { text: "Sốt", quote: speech, certain: true });
    assert.deepEqual(res, [{ text: speech, quote: speech, certain: false }]);
  });

  test("3. 'không, tôi không sốt' + AI trả 'Không sốt' -> giữ, chắc", () => {
    const speech = "không, tôi không sốt";
    const res = runOne(speech, { text: "Không sốt", quote: speech, certain: true });
    assert.deepEqual(res, [{ text: "Không sốt", quote: speech, certain: true }]);
  });

  test("4. 'Có sốt không? Không ạ.' + AI trả 'Không sốt' kèm cả hai câu -> giữ, chắc", () => {
    const speech = "Có sốt không? Không ạ.";
    const res = runOne(speech, { text: "Không sốt", quote: speech, certain: true });
    assert.deepEqual(res, [{ text: "Không sốt", quote: speech, certain: true }]);
  });

  test("5. 'Có sốt không? Có ạ.' + AI trả 'Sốt' kèm cả hai câu -> giữ, chắc", () => {
    const speech = "Có sốt không? Có ạ.";
    const res = runOne(speech, { text: "Sốt", quote: speech, certain: true });
    assert.deepEqual(res, [{ text: "Sốt", quote: speech, certain: true }]);
  });

  test("6. 'Có sốt không?' + AI trả 'Sốt' kèm câu hỏi không có câu trả lời -> loại", () => {
    const speech = "Có sốt không?";
    const res = runOne(speech, { text: "Sốt", quote: speech, certain: true });
    assert.deepEqual(res, []);
  });

  test("7. 'Có sốt không? Không ạ.' + AI trả 'Sốt' kèm cả hai câu -> chưa rõ, chữ thành câu gốc", () => {
    const speech = "Có sốt không? Không ạ.";
    const res = runOne(speech, { text: "Sốt", quote: speech, certain: true });
    assert.deepEqual(res, [{ text: speech, quote: speech, certain: false }]);
  });

  test("8. lời ghi âm 'tôi đau đầu' nhưng AI bịa câu gốc 'tôi đau bụng' -> loại", () => {
    const res = runOne("tôi đau đầu", { text: "Đau bụng", quote: "tôi đau bụng", certain: true });
    assert.deepEqual(res, []);
  });

  test("9. 'ho ba ngày' nhưng AI trả sai số 'Ho 5 ngày' -> chưa rõ, chữ thành câu gốc", () => {
    const speech = "ho ba ngày";
    const res = runOne(speech, { text: "Ho 5 ngày", quote: speech, certain: true });
    assert.deepEqual(res, [{ text: speech, quote: speech, certain: false }]);
  });

  test("10. câu gốc trải qua hai nhãn [Người nói N]: -> khớp và giữ chắc", () => {
    const speech = "[Người nói 1]: Có đau đầu không?\n[Người nói 2]: Đau đầu hai ngày nay ạ.";
    const resWithTags = runOne(speech, {
      text: "Đau đầu 2 ngày",
      quote: "[Người nói 1]: Có đau đầu không? [Người nói 2]: Đau đầu hai ngày nay ạ.",
      certain: true,
    });
    assert.equal(resWithTags.length, 1);
    assert.equal(resWithTags[0].text, "Đau đầu 2 ngày");
    assert.equal(resWithTags[0].certain, true);

    const resWithoutTags = runOne(speech, {
      text: "Đau đầu 2 ngày",
      quote: "Có đau đầu không? Đau đầu hai ngày nay ạ.",
      certain: true,
    });
    assert.equal(resWithoutTags.length, 1);
    assert.equal(resWithoutTags[0].certain, true);
  });

  test("11. AI tự chẩn đoán 'Viêm phổi' hoặc 'Chẩn đoán: Viêm phổi' không có trong lời -> loại hoặc chưa rõ, không bao giờ chắc", () => {
    const speech = "tôi ho khan ba ngày nay";
    const bare = runOne(speech, { text: "Viêm phổi", quote: speech, certain: true });
    assert.equal(bare.some((item) => item.certain === true), false);
    assert.equal(bare.some((item) => item.text.includes("Viêm phổi")), false);

    const labeled = runOne(speech, { text: "Chẩn đoán: Viêm phổi", quote: speech, certain: true });
    assert.deepEqual(labeled, []);
  });

  test("12. JSON hỏng hoặc không phải mảng thì ném lỗi; kiểm ranh giới từ, số 0..99, phủ định ghép, PII và khử trùng", () => {
    assert.throws(() => checkSymptoms({ aiText: "{broken", speechText: "ho" }));
    assert.throws(() => checkSymptoms({ aiText: '{"items":[]}', speechText: "ho" }));

    // Cắt nửa từ ('khá' trong 'khát') phải bị loại theo ranh giới từ
    assert.deepEqual(runOne("tôi khát nước", { text: "Khá", quote: "tôi khá", certain: true }), []);

    // Câu 'có đờm nhưng không sốt' không bị xóa nhầm từ phủ định 'không'
    const mixed = "tôi có đờm nhưng không sốt";
    assert.equal(runOne(mixed, { text: "Có đờm", quote: mixed, certain: true })[0].certain, false);
    assert.equal(runOne(mixed, { text: "Có đờm, không sốt", quote: mixed, certain: true })[0].certain, true);

    // Số chữ tiếng Việt từ 0 đến 99 (mười lăm = 15, chín mươi chín = 99; 15 không khớp nhầm 10 hay 5)
    const numSpeech = "đau lưng mười lăm ngày, mệt chín mươi chín phần";
    assert.equal(runOne(numSpeech, { text: "Đau lưng 15 ngày", quote: "đau lưng mười lăm ngày", certain: true })[0].certain, true);
    assert.equal(runOne(numSpeech, { text: "Đau lưng 10 ngày", quote: "đau lưng mười lăm ngày", certain: true })[0].certain, false);
    assert.equal(runOne(numSpeech, { text: "Mệt 99 phần", quote: "mệt chín mươi chín phần", certain: true })[0].certain, true);

    // Che PII, certain không phải boolean true thì luôn false, và bỏ dòng trùng
    const piiSpeech = "tôi mất ngủ 2 ngày gọi 0912345678";
    const dedup = checkSymptoms({
      aiText: JSON.stringify([
        { text: "Mất ngủ 2 ngày 0912345678", quote: piiSpeech, certain: "true" },
        { text: "mất ngủ 2 ngày 0912345678", quote: piiSpeech, certain: true },
      ]),
      speechText: piiSpeech,
    });
    assert.equal(dedup.length, 1);
    assert.equal(dedup[0].certain, false);
    assert.equal(dedup[0].text.includes("0912345678") || dedup[0].quote.includes("0912345678"), false);
  });
});
