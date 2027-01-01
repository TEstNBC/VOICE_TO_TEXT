// T128: kiểm tra từ vựng y khoa gợi ý cho Soniox (context.terms)
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildSonioxStartConfig } from "../lib/soniox/constants.js";
import { MEDICAL_TERMS } from "../lib/soniox/medical-terms.js";

describe("T128 từ vựng y khoa Soniox", () => {
  test("cấu hình có context.terms, các trường cũ không đổi", () => {
    const { context, ...rest } = buildSonioxStartConfig();
    assert.deepEqual(rest, {
      model: "stt-rt-v6",
      audio_format: "auto",
      language_hints: ["vi", "en"],
      enable_speaker_diarization: true,
    });
    assert.deepEqual(context.terms, MEDICAL_TERMS);
    assert.deepEqual(context.general.map((item) => item.key), ["domain", "topic"]);
  });

  test("từ không trùng (không phân biệt hoa thường), không rỗng, dưới 60 ký tự", () => {
    const keys = MEDICAL_TERMS.map((t) => t.normalize("NFC").trim().toLowerCase());
    assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
    for (const term of MEDICAL_TERMS) {
      assert.ok(term.trim().length > 0, "có từ rỗng");
      assert.ok(term.length < 60, `từ quá dài: ${term}`);
    }
  });

  test("JSON.stringify(context) dưới 8.000 ký tự", () => {
    assert.ok(JSON.stringify(buildSonioxStartConfig().context).length < 8000);
  });

  test("không từ nào có dạng số điện thoại hoặc liều thuốc", () => {
    const phone = /(?:\d[\s.-]?){8,}\d/;
    const dose = /\d\s*(?:mg|mcg|µg|g|ml|iu|ui|viên|gói|ống|giọt)(?![\p{L}])/iu;
    for (const term of MEDICAL_TERMS) {
      assert.doesNotMatch(term, phone);
      assert.doesNotMatch(term, dose);
    }
  });
});
