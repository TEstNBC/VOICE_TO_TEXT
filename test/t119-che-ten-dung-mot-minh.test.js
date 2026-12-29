// T119: dòng chỉ có họ tên người không kèm nhãn bị che PII; vẫn giữ gạch đầu dòng, dấu câu, thẻ nguồn.
// Toàn bộ là dữ liệu giả theo mã ca CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { maskResidualPii, MASKED_PII_TOKEN } from "../lib/merge/pii-and-rx-guard.js";
import { sanitizeAndValidateMergedBullets } from "../lib/merge/bullet-sanitizer.js";
import { filterSingleLine, isJoinedPairBlocked } from "../lib/claude-draft/draft-line-filter.js";

const TOKEN = MASKED_PII_TOKEN;

describe("T119 - che dòng chỉ có họ tên người", () => {
  test("che họ tên đứng một mình (có dấu, không dấu, IN HOA, 2-5 từ)", () => {
    for (const name of [
      "Nguyễn Văn An",
      "Trần Thị Mai",
      "Lê Quang Huy",
      "Nguyễn Văn A",
      "Nguyễn An",
      "Nguyen Van An",
      "NGUYỄN VĂN AN",
      "TRẦN THỊ MAI",
    ]) {
      assert.equal(maskResidualPii(name), TOKEN, name);
    }
  });

  test("giữ nguyên gạch đầu dòng, dấu câu và thẻ nguồn", () => {
    assert.equal(maskResidualPii("- Nguyễn Văn An"), `- ${TOKEN}`);
    assert.equal(maskResidualPii("Nguyễn Văn An."), `${TOKEN}.`);
    assert.equal(
      maskResidualPii("- Nguyễn Văn An [Nguồn: ghi âm]"),
      `- ${TOKEN} [Nguồn: ghi âm]`,
    );
    assert.equal(
      maskResidualPii("Trần Thị Mai. [Nguồn: bác sĩ, Claude đọc]"),
      `${TOKEN}. [Nguồn: bác sĩ, Claude đọc]`,
    );
  });

  test("văn bản nhiều dòng chỉ che đúng dòng là tên người, giữ CRLF", () => {
    const input = "Nguyễn Văn An\r\nHo khan 3 ngày\r\nTrần Thị Mai";
    assert.equal(maskResidualPii(input), `${TOKEN}\r\nHo khan 3 ngày\r\n${TOKEN}`);
  });

  test("không che nhầm câu lâm sàng, tiêu đề mục, tên bệnh và chữ viết hoa chữ đầu", () => {
    for (const keep of [
      "Bệnh nhân nam 45 tuổi sốt",
      "Tăng huyết áp",
      "Tăng Huyết Áp",
      "Cao Huyết Áp",
      "Viêm Phổi",
      "Khám lâm sàng",
      "HỒ SƠ BỆNH ÁN",
      "Hồ sơ",
      "KẾT QUẢ XÉT NGHIỆM ĐỐI CHIẾU",
      "Hội chứng Cushing",
      "Ho khan 3 ngày",
      "Sốt xuất huyết Dengue",
      "Thành phố Hồ Chí Minh",
      "Việt Y",
    ]) {
      assert.equal(maskResidualPii(keep), keep, keep);
    }
  });

  test("che idempotent: gọi lại lần nữa không đổi kết quả", () => {
    const once = maskResidualPii("- Nguyễn Văn An [Nguồn: ghi âm]");
    assert.equal(maskResidualPii(once), once);
  });
});

describe("T119 - tích hợp bộ gộp hồ sơ và bộ lọc nháp Claude", () => {
  test("bộ gộp hồ sơ che tên trong dòng gạch đầu dòng", () => {
    const res = sanitizeAndValidateMergedBullets({
      aiText: "- Nguyễn Văn An [Nguồn: ghi âm]",
      activeSources: new Set(["ghi âm"]),
      rawCombinedInput: "Nguyễn Văn An.",
    });
    assert.equal(res.bulletCount, 1);
    assert.equal(res.draft, `- ${TOKEN} [Nguồn: ghi âm]`);
    assert.equal(res.draft.includes("Nguyễn Văn An"), false);
  });

  test("bộ lọc một dòng trả về bản đã che, không còn họ tên", () => {
    assert.equal(
      filterSingleLine("- Nguyễn Văn An [Nguồn: ghi âm]"),
      `- ${TOKEN} [Nguồn: ghi âm]`,
    );
    assert.equal(filterSingleLine("Trần Thị Mai"), TOKEN);
  });

  test("họ tên bị tách qua hai dòng vẫn bị chặn", () => {
    assert.equal(
      isJoinedPairBlocked("- Nguyễn Văn [Nguồn: ghi âm]", "- An [Nguồn: ghi âm]"),
      true,
    );
  });
});
