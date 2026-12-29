// T115: che PII bị cài dấu kết hợp (U+0300–U+036F) vào giữa chữ số/chữ cái, giữ nguyên chữ Việt hợp lệ.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { maskResidualPii, MASKED_PII_TOKEN } from "../lib/merge/pii-and-rx-guard.js";
import { filterSingleLine } from "../lib/claude-draft/draft-line-filter.js";
import { prepareTranscriptForStore } from "../lib/temp-sources/transcript-text.js";

const ACUTE = "\u0301";

describe("T115 - PII cài dấu kết hợp", () => {
  test("1. SĐT/CCCD/họ tên cài dấu kết hợp giữa chữ số hoặc chữ cái đều bị che", () => {
    const cases = [
      [`Liên hệ 09${ACUTE}12 34 56 78 nhé`, `09${ACUTE}12 34 56 78`],
      [`Gọi 0912${ACUTE}345${ACUTE}678`, `0912${ACUTE}345${ACUTE}678`],
      [`CCCD 0012${ACUTE}0300${ACUTE}4567`, `0012${ACUTE}0300${ACUTE}4567`],
      [`Họ${ACUTE} tên: Nguyễn Văn An`, "Nguyễn Văn An"],
    ];
    for (const [input, secret] of cases) {
      const out = maskResidualPii(input);
      assert.equal(out.includes(secret), false, `chưa che: ${JSON.stringify(input)}`);
      assert.equal(out.includes(MASKED_PII_TOKEN), true);
      assert.equal(maskResidualPii(out), out);
    }
  });

  test("2. Email cài dấu kết hợp cũng bị che", () => {
    const input = `Mail bac${ACUTE}si @ gmail.com nhé`;
    const out = maskResidualPii(input);
    assert.equal(out.includes("gmail.com"), false);
    assert.equal(out.includes(MASKED_PII_TOKEN), true);
  });

  test("3. Lọc dòng nháp Claude che SĐT cài dấu kết hợp thay vì giữ lọt", () => {
    const out = filterSingleLine(`Bác sĩ gọi 09${ACUTE}12 34 56 78 tái khám`);
    assert.ok(out);
    assert.equal(out.includes("12 34 56 78"), false);
    assert.equal(out.includes(MASKED_PII_TOKEN), true);
  });

  test("4. Lời thoại lưu kho tạm che SĐT cài dấu kết hợp", () => {
    const out = prepareTranscriptForStore(`Gọi số 09${ACUTE}12 34 56 78 đặt lịch`);
    assert.equal(out.includes("12 34 56 78"), false);
    assert.equal(out.includes(MASKED_PII_TOKEN), true);
  });

  test("5. Chữ Việt dạng NFD (tổ hợp) sau chuẩn hóa vẫn nguyên vẹn, không mất dấu", () => {
    const vietnamese =
      "ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặẸẹẺẻẼẽẾếỀềỂểỄễỆệỈỉỊịỌọỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợỤụỦủỨứỪừỬửỮữỰựỲỳỴỵỶỷỸỹ";
    const sentence = "Bệnh nhân ho khan, huyết áp tăng nhẹ, khám lại sau 3 ngày.";
    assert.equal(maskResidualPii(vietnamese.normalize("NFD")), vietnamese);
    assert.equal(maskResidualPii(sentence.normalize("NFD")), sentence);
  });

  test("6. Dữ liệu lâm sàng có ký hiệu/dấu kết hợp hợp lệ vẫn giữ nguyên", () => {
    const clinical = [
      "HA 120/80 mmHg, SpO₂ 98%, nhiệt độ 37,5°C.",
      "WBC 12,4 × 10⁹/L, Hb 13,5 g/dL, glucose 7,2 mmol/L, 1,8 m².",
      "Khám ngày 08-12-2026 09:30, µmol/L và vitamin D 25-OH.",
    ];
    for (const line of clinical) assert.equal(maskResidualPii(line), line);
  });
});
