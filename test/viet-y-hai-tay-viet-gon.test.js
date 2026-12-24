// T47 (phần A) — huyết áp hai tay viết gọn, chặn số đích/số cũ, nhãn tay không có ":". Dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

// Thứ tự: [HA trái, HA phải, HA chung, nhịp tim trái, nhịp tim phải, nhịp tim chung]
const check = (text, ...expected) => {
  const bt = extractVietYClinicalData({ handwritingText: text }).boTuChuan;
  assert.deepEqual([bt.bpLeft, bt.bpRight, bt.bpGeneral, bt.hrLeft, bt.hrRight, bt.hrGeneral], expected, text);
};
const arms = (text, left, right) => check(text, left, right, "", "", "", "");
const none = (text) => arms(text, "", "");

describe("T47 cặp T/P viết gọn", () => {
  test("đúng hai cặp: trái trước, phải sau; P/T thì đảo", () => {
    for (const text of [
      "HA T/P: 130/80 / 125/80", "Huyết áp T/P: 130/80 - 125/80", "HA (T/P): 130/80, 125/80", "HA trái/phải: 130/80 / 125/80",
      "HA T/P 130/80 / 125/80", "HA T/P: 130/80 / 125/80 (tham chiếu 120/80)", "HA T/P: 130/80 / 125/80 (tham khảo)",
      "HA T/P: 130/80 / 125/80, Nhịp tim T/P: 80/82",
    ]) arms(text, "130/80", "125/80");
    arms("HA P/T: 130/80 / 125/80", "125/80", "130/80");
    check("- HA T/P: 130/80 mmHg / 125/80 mmHg | Nhịp tim: 80", "130/80", "125/80", "", "", "", "80");
  });

  test("một cặp, ba cặp, số đích hoặc số cũ: trống cả hai tay và HA chung", () => {
    [
      "HA T/P: 130/80", "HA T/P: (trống) / 125/80", "HA T/P: 130/80 / 125/80 / 120/70", "HA T/P: 130/80 / 125/80, 120/70",
      "đích HA T/P: 130/80 / 125/80", "Tiền sử HA T/P: 170/100 / 160/90", "HA T/P: 130/80 / 125/80 lần trước",
      "HA T/P: 130/80 / 125/80, hôm qua", "HA T/P: 130/80 / 125/80 (đích)",
    ].forEach(none);
  });
});

describe("T47 chặn số đích/số cũ của tay kia", () => {
  test("chữ đích/số cũ đứng trước nhãn tay thì tay đó trống", () => {
    for (const word of ["đích", "mục tiêu", "chỉ tiêu", "mong muốn", "lần trước", "hôm qua", "tiền sử", "ở nhà"]) {
      arms(`HA T: 150/90, ${word} P: 120/80`, "150/90", "");
      arms(`HA P: 150/90, ${word} T: 120/80`, "", "150/90");
    }
    arms("HA tay trái: 150/90, đích HA tay phải: 120/80", "150/90", "");
    none("HA đích tay phải: 120/80");
    none("HA tay phải đích: 120/80");
  });

  test("hai số đo thật vẫn đọc đủ", () => {
    arms("HA T: 115/74, P: 112/72", "115/74", "112/72");
    arms("HA T: 115/74 / P: 112/72", "115/74", "112/72");
    arms("Đau đầu, HA T: 115/74, P: 112/72", "115/74", "112/72");
    arms("HA T: 115/74 (tham khảo), P: 112/72", "115/74", "112/72");
    arms("HA T: 115/74 (tham chiếu 120/80), P: 112/72", "115/74", "112/72");
    check("HA T: 115/74, Nhịp tim T: 82, HA P: 112/72", "115/74", "112/72", "", "82", "", "");
  });
});

describe("T47 nhãn tay không có dấu hai chấm", () => {
  test("ngay sau là cặp huyết áp hợp lệ thì đọc", () => {
    arms("Tay trái 130/80, tay phải 125/80", "130/80", "125/80");
    arms("HA tay trái 130/80, HA tay phải 125/80", "130/80", "125/80");
    arms("huyết áp tay trái 115/74, tay phải 112/72", "115/74", "112/72");
    arms("Tay trái 130/80\nTay phải 125/80", "130/80", "125/80");
    check("- Tay trái (viết tay) 130/80 | Nhịp tim: 80", "130/80", "", "", "80", "", "");
  });

  test("lời kể, số đích, số không hợp lệ: để trống", () => {
    [
      "đau tay phải 120/80", "tiền sử tay phải 170/100", "tay trái 10/12", "bàn tay phải 120/80", "Tay trái 130/80 hôm qua",
      "Tay trái 130/80, đích tay phải 120/80", "đau tay trái 130/80, tay phải 125/80", "Tay trái 130/80/90",
    ].forEach(none);
  });
});
