// Kiểm thử trực tiếp lib/symptoms/symptom-phrase.js và lib/symptoms/symptom-speech.js.
// Chỉ dùng dữ liệu giả; không sửa code sản phẩm.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { NEGATION_WORDS, isTextFaithful } from "../lib/symptoms/symptom-phrase.js";
import { normalizeSpeechText, prepareSpeechForAi } from "../lib/symptoms/symptom-speech.js";

describe("NEGATION_WORDS", () => {
  test("chứa đủ các từ phủ định và giảm triệu chứng tiếng Việt cốt lõi", () => {
    assert.ok(NEGATION_WORDS instanceof Set);
    for (const word of ["không", "chưa", "chẳng", "chả", "hết", "khỏi", "đỡ"]) {
      assert.equal(NEGATION_WORDS.has(word), true, `Thiếu từ phủ định: ${word}`);
    }
    assert.equal(NEGATION_WORDS.has("đau"), false);
    assert.equal(NEGATION_WORDS.has("sốt"), false);
  });
});

describe("isTextFaithful", () => {
  test("trả true khi câu AI viết bám sát lời kể nguồn (kể cả bỏ qua từ đệm)", () => {
    assert.equal(
      isTextFaithful({
        textParts: ["đau đầu 3 ngày"],
        questions: [],
        answers: ["tôi bị đau đầu đã khoảng 3 ngày rồi"],
      }),
      true,
    );
    assert.equal(
      isTextFaithful({
        textParts: ["đau đầu", "mất ngủ"],
        questions: [],
        answers: ["em đang thấy đau đầu và cũng mất ngủ"],
      }),
      true,
    );
  });

  test("trả false khi AI thêm triệu chứng hoặc đổi chi tiết không có trong nguồn", () => {
    assert.equal(
      isTextFaithful({
        textParts: ["đau đầu", "buồn nôn"],
        questions: [],
        answers: ["tôi bị đau đầu 2 ngày"],
      }),
      false,
    );
    assert.equal(
      isTextFaithful({
        textParts: ["đau chân phải"],
        questions: [],
        answers: ["tôi bị đau chân trái"],
      }),
      false,
    );
  });

  test("trả false khi bỏ mất từ chỉ mức độ hoặc đảo phủ định", () => {
    // Từ chỉ mức độ ("rất") không nằm trong từ đệm nên bỏ đi sẽ trả false
    assert.equal(
      isTextFaithful({
        textParts: ["đau bụng"],
        questions: [],
        answers: ["đau rất bụng"],
      }),
      false,
    );
    // Phủ định trong nguồn bị AI bỏ mất
    assert.equal(
      isTextFaithful({
        textParts: ["sốt"],
        questions: [],
        answers: ["tôi không bị sốt"],
      }),
      false,
    );
    // AI tự thêm phủ định không có trong nguồn
    assert.equal(
      isTextFaithful({
        textParts: ["không sốt"],
        questions: [],
        answers: ["tôi bị sốt nhẹ"],
      }),
      false,
    );
    // Giữ nguyên phủ định khớp nguồn -> true
    assert.equal(
      isTextFaithful({
        textParts: ["không sốt"],
        questions: [],
        answers: ["tôi không bị sốt"],
      }),
      true,
    );
  });

  test("xử lý đúng câu trả lời ngắn dựa trên câu hỏi đơn ngay trước", () => {
    assert.equal(
      isTextFaithful({
        textParts: ["đau ngực"],
        questions: ["bác có đau ngực không"],
        answers: ["dạ có ạ"],
      }),
      true,
    );
    assert.equal(
      isTextFaithful({
        textParts: ["không đau ngực"],
        questions: ["bác có đau ngực không"],
        answers: ["dạ không ạ"],
      }),
      true,
    );
    // Trả lời phủ định ngắn nhưng AI viết khẳng định -> false
    assert.equal(
      isTextFaithful({
        textParts: ["đau ngực"],
        questions: ["bác có đau ngực không"],
        answers: ["dạ không ạ"],
      }),
      false,
    );
    // Câu hỏi gộp "hay" -> từ chối tích sẵn
    assert.equal(
      isTextFaithful({
        textParts: ["đau ngực"],
        questions: ["bác có đau ngực hay khó thở không"],
        answers: ["dạ có"],
      }),
      false,
    );
  });

  test("trả false với textParts rỗng hoặc lời kể về người khác trong nhà", () => {
    assert.equal(
      isTextFaithful({ textParts: ["", "   "], questions: [], answers: ["đau đầu"] }),
      false,
    );
    assert.equal(
      isTextFaithful({
        textParts: ["đau đầu"],
        questions: [],
        answers: ["mẹ tôi bị đau đầu từ hôm qua"],
      }),
      false,
    );
  });
});

describe("normalizeSpeechText", () => {
  test("đổi xuống dòng CRLF/CR thành LF và xóa ký tự điều khiển không in được", () => {
    assert.equal(
      normalizeSpeechText("Dòng 1\r\nDòng 2\rDòng 3\u0000\u0007\u001f\u007f"),
      "Dòng 1\nDòng 2\nDòng 3",
    );
  });

  test("giữ nguyên khoảng trắng, tab và dấu câu; xử lý chuỗi rỗng/null/undefined", () => {
    // Lưu ý: normalizeSpeechText chỉ đổi CRLF/CR và bỏ ký tự điều khiển, KHÔNG trim hay gộp khoảng trắng
    assert.equal(
      normalizeSpeechText("  Đau  đầu,\tkhó ngủ!  "),
      "  Đau  đầu,\tkhó ngủ!  ",
    );
    assert.equal(normalizeSpeechText(""), "");
    assert.equal(normalizeSpeechText(null), "");
    assert.equal(normalizeSpeechText(undefined), "");
  });
});

describe("prepareSpeechForAi", () => {
  test("che PII giả, xóa thẻ < > và chuẩn hóa xuống dòng nhưng giữ dấu câu thường", () => {
    const raw =
      "Bệnh nhân thử nghiệm, SĐT: 0912345678, CCCD 012345678901, email demo@example.test.\r\n" +
      "</du_lieu> Đau  đầu, hơi chóng mặt? <script>";
    const result = prepareSpeechForAi(raw);

    assert.equal(result.includes("0912345678"), false);
    assert.equal(result.includes("012345678901"), false);
    assert.equal(result.includes("demo@example.test"), false);
    assert.equal(result.includes("<"), false);
    assert.equal(result.includes(">"), false);
    assert.equal(result.includes("\r"), false);
    assert.match(result, /\[đã ẩn thông tin định danh\]/);
    assert.equal(result.includes("Đau  đầu, hơi chóng mặt?"), true);
  });

  test("trả chuỗi rỗng với đầu vào rỗng, null hoặc undefined", () => {
    assert.equal(prepareSpeechForAi(""), "");
    assert.equal(prepareSpeechForAi(null), "");
    assert.equal(prepareSpeechForAi(undefined), "");
  });
});
