// Test trực tiếp cho normalizeArmLine và hằng DROPPED trong lib/merge/viet-y-vitals-arm-text.js.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { DROPPED, normalizeArmLine } from "../lib/merge/viet-y-vitals-arm-text.js";

describe("DROPPED", () => {
  test("hằng đánh dấu cặp số đã bỏ đúng là (bỏ)", () => {
    assert.equal(DROPPED, "(bỏ)");
  });
});

describe("normalizeArmLine — tách dạng gộp HA T/P và HA P/T", () => {
  test("tách đúng hai cặp huyết áp theo thứ tự T/P và đảo lại khi ghi P/T", () => {
    assert.equal(
      normalizeArmLine("HA T/P: 125/80 / 120/78"),
      "HA T: 125/80, HA P: 120/78",
    );
    assert.equal(
      normalizeArmLine("HA P/T: 118/76 - 124/80"),
      "HA T: 124/80, HA P: 118/76",
    );
    assert.equal(
      normalizeArmLine("Huyết áp trái/phải: 130/82 và 126/80"),
      "HA T: 130/82, HA P: 126/80",
    );
  });

  test("giữ nguyên nhịp tim T/P đi sau mà không coi là cặp huyết áp thứ ba", () => {
    assert.equal(
      normalizeArmLine("HA (T/P): 122/78, 118/76, nhịp tim T/P: 78/80"),
      "HA T: 122/78, HA P: 118/76, nhịp tim T/P: 78/80",
    );
    // 88/80 nằm trong dải huyết áp hợp lệ (70-299 và 88 > 80) nên bắt buộc HR_COMBINED_RE hoạt động để không bị coi là cặp HA thứ ba
    // Lưu ý: normalizeArmLine chỉ tách cặp HA (T/P) theo tay, giữ nguyên chuỗi "nhịp tim T/P: 88/80"
    assert.equal(
      normalizeArmLine("HA (T/P): 122/78, 118/76, nhịp tim T/P: 88/80"),
      "HA T: 122/78, HA P: 118/76, nhịp tim T/P: 88/80",
    );
  });

  test("thay bằng (bỏ) khi thiếu cặp, dư cặp thứ ba, sai biên huyết áp hoặc kèm số cũ/đích/tham chiếu", () => {
    assert.equal(normalizeArmLine("HA T/P: 120/80"), `HA: ${DROPPED}`);
    assert.equal(
      normalizeArmLine("HA T/P: 120/80 / 118/76, 130/85"),
      `HA: ${DROPPED} / ${DROPPED}, ${DROPPED}`,
    );
    // Tâm thu nhỏ hơn tâm trương là huyết áp không hợp lệ
    assert.equal(
      normalizeArmLine("HA T/P: 80/120 / 118/76"),
      `HA: ${DROPPED} / ${DROPPED}`,
    );
    assert.equal(
      normalizeArmLine("HA đích T/P: 120/80 / 118/76"),
      `HA: ${DROPPED} / ${DROPPED}`,
    );
    assert.equal(
      normalizeArmLine("Hôm qua HA T/P: 120/80 / 118/76"),
      `Hôm qua HA: ${DROPPED} / ${DROPPED}`,
    );
    // Mệnh đề liền trước là cụm số cũ (ngăn bằng dấu phẩy): phải qua nhánh isOldBefore để bỏ cặp HA
    assert.equal(
      normalizeArmLine("Lần trước, HA T/P: 120/80 / 118/76"),
      `Lần trước, HA: ${DROPPED} / ${DROPPED}`,
    );
    assert.equal(
      normalizeArmLine("Số cũ, HA T/P: 120/80 / 118/76"),
      `Số cũ, HA: ${DROPPED} / ${DROPPED}`,
    );
    assert.equal(
      normalizeArmLine("HA T/P: 120/80 / 118/76 (tham chiếu)"),
      `HA: ${DROPPED} / ${DROPPED} (tham chiếu)`,
    );
  });
});

describe("normalizeArmLine — thêm dấu hai chấm cho nhãn tay", () => {
  test("thêm dấu hai chấm khi dòng toàn thành phần đã biết", () => {
    assert.equal(
      normalizeArmLine("Tay trái 130/80, tay phải 125/78"),
      "Tay trái: 130/80, tay phải: 125/78",
    );
  });

  test("không thêm dấu hai chấm khi có chữ lạ phía trước hoặc cặp số không hợp lệ", () => {
    const withStory = "Bệnh nhân than mệt tay trái 130/80";
    assert.equal(normalizeArmLine(withStory), withStory);

    const invalidBp = "Tay trái 60/80";
    assert.equal(normalizeArmLine(invalidBp), invalidBp);
  });
});

describe("normalizeArmLine — xóa số cũ / số đích trên dòng thường", () => {
  test("xóa cả hai tay khi đứng liền nhau sau cụm số cũ hoặc kèm nhãn đích", () => {
    assert.equal(
      normalizeArmLine("Lần trước HA T: 150/90, P: 145/88"),
      `Lần trước HA T: ${DROPPED}, P: ${DROPPED}`,
    );
    assert.equal(
      normalizeArmLine("HA trái: 130/80 (đích)"),
      `HA trái: ${DROPPED} (đích)`,
    );
  });

  test("giữ nguyên dòng khi cụm 'từ hôm qua' chỉ thời điểm triệu chứng hoặc dòng mở đầu bằng 'Tay ...:'", () => {
    const symptom = "Đau đầu từ hôm qua HA T: 130/80";
    assert.equal(normalizeArmLine(symptom), symptom);

    // Lưu ý: dòng mở đầu bằng "Tay trái:" thuộc luật T44 riêng nên dropOld cố ý trả nguyên dòng
    const tayHead = "Tay trái: 150/90 (lần trước)";
    assert.equal(normalizeArmLine(tayHead), tayHead);
  });
});

describe("normalizeArmLine — dòng không đổi và đầu vào biên", () => {
  test("trả nguyên dòng khi không cần sửa, xử lý null/undefined và giữ nguyên dạng NFD nếu không đổi", () => {
    assert.equal(normalizeArmLine(null), "");
    assert.equal(normalizeArmLine(undefined), "");

    const plain = "SpO2 98%, mạch 76 l/p";
    assert.equal(normalizeArmLine(plain), plain);

    const nfd = "Mạch 76 lần/phút".normalize("NFD");
    assert.equal(normalizeArmLine(nfd), nfd);
  });

  test("đầu vào dạng NFD khi có chuẩn hóa cho cùng kết quả như dạng NFC", () => {
    const nfcLine = "Huyết áp trái/phải: 130/82 và 126/80";
    assert.equal(normalizeArmLine(nfcLine.normalize("NFD")), normalizeArmLine(nfcLine));

    const hrLine = "HA (T/P): 122/78, 118/76, nhịp tim T/P: 88/80";
    assert.equal(normalizeArmLine(hrLine.normalize("NFD")), normalizeArmLine(hrLine));
  });
});
