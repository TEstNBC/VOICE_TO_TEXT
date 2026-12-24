// T47 — phạm vi của chữ số cũ / số đích: lời kể trước, sau không được làm mất số đo. Dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

// Thứ tự: [HA trái, HA phải, HA chung, nhịp tim trái, nhịp tim phải, nhịp tim chung]
const check = (text, ...expected) => {
  const bt = extractVietYClinicalData({ handwritingText: text }).boTuChuan;
  assert.deepEqual([bt.bpLeft, bt.bpRight, bt.bpGeneral, bt.hrLeft, bt.hrRight, bt.hrGeneral], expected, text);
};
const both = (text, left = "150/90", right = "145/85") => check(text, left, right, "", "", "", "");
const leftOnly = (text, left = "150/90") => check(text, left, "", "", "", "", "");
const none = (text) => check(text, "", "", "", "", "", "");

describe("T47 lời kể quanh số đo", () => {
  test("chữ số cũ/số đích ở mệnh đề khác không xóa số", () => {
    leftOnly("Tiền sử tăng HA, HA T: 150/90");
    [
      "Tiền sử tăng huyết áp. HA T: 150/90, P: 145/85", "Tiền sử tăng huyết áp, HA T: 150/90, P: 145/85",
      "Tiền sử THA 5 năm, HA tay trái: 150/90, tay phải: 145/85", "BN đau đầu, HA T: 150/90, P: 145/85",
      "BN đau đầu, HA T: 150/90, P: 145/85, tiền sử tiểu đường", "Hôm qua đau đầu, HA T: 150/90, P: 145/85",
      "Tuần trước chóng mặt, HA T: 150/90, P: 145/85", "Lần trước khám ở tuyến dưới, HA T: 150/90, P: 145/85",
      "Ở nhà hay quên thuốc, HA T: 150/90, P: 145/85", "Mong muốn được tư vấn, HA T: 150/90, P: 145/85",
      "HA T: 150/90, P: 145/85, hôm qua mất ngủ", "HA T: 150/90, P: 145/85. Đích điều trị sẽ bàn sau",
      "HA T: 150/90, P: 145/85; tiền sử gia đình có người đột quỵ", "HA T: 150/90, P: 145/85 | Tiền sử: hen phế quản",
      "Khám: HA T: 150/90, P: 145/85", "Đo sau nghỉ 5 phút, HA T: 150/90, P: 145/85",
      "Cần đạt giấc ngủ đủ, HA T: 150/90, P: 145/85", "HA T: 150/90, P: 145/85, chỉ tiêu giảm muối",
    ].forEach((text) => both(text));
    both("HA T: 130/80, P: 125/80, ở nhà mất ngủ", "130/80", "125/80");
    both("HA T: 130/80, P: 125/80. Mục tiêu giảm cân", "130/80", "125/80");
    both("Ở nhà đo 150/90, HA T: 130/80, P: 125/80", "130/80", "125/80");
  });

  test("dòng 'Tay ...' giữ luật T44: đuôi có chữ số cũ/số đích thì tay kia để trống", () => {
    for (const tail of ["đo lần trước", "Đây là số đo hôm qua", "kết quả lần trước", "BN tự đo ở nhà", "36.8°C, lần trước", "mạch 84, đo lần trước", "tiền sử tiểu đường"]) {
      const bt = extractVietYClinicalData({ handwritingText: `Tay trái: 130/80, tay phải: 170/100, ${tail}` }).boTuChuan;
      assert.deepEqual([bt.bpLeft, bt.bpRight, bt.bpGeneral], ["130/80", "", ""], tail);
    }
  });

  test("số đích, số cũ đứng kèm không thành HA chung và không làm mất số của tay", () => {
    leftOnly("HA T: 150/90 lần trước 170/100");
    check("HA P: 150/90 hôm qua 170/100", "", "150/90", "", "", "", "");
    for (const text of ["HA tay trái 150/90 cần đạt < 130/80", "HA tay trái 150/90 (lần trước 170/100)", "HA tay phải 145/85 đích 130/80"]) {
      const { bpGeneral } = extractVietYClinicalData({ handwritingText: text }).boTuChuan;
      assert.ok(!["130/80", "170/100"].includes(bpGeneral), `${text} => ${bpGeneral}`);
    }
    none("HA đích T/P: 130/80 / 130/80");
    for (const tail of ["đo lần trước", "theo sổ lần trước", "số đo ở nhà"]) none(`HA T/P: 130/80 / 170/100, ${tail}`);
    for (const tail of ["mục tiêu 130/80", "tiền sử THA 5 năm", "ở nhà uống thuốc đều", "hôm qua đau đầu"]) both(`HA T: 150/90, P: 145/85 ${tail}`);
    both("Tiền sử tăng huyết áp HA T: 150/90, P: 145/85");
    for (const lead of ["Tiền sử THA", "Lần trước đo được", "Lần trước (15/12)", "Hôm qua ở nhà đo được", "Ở nhà tự đo", "Số cũ trong sổ:", "Đích điều trị"]) {
      none(`${lead} HA T/P: 170/100 / 160/90`);
    }
    both("BN có tiền sử THA, khám: HA T/P: 150/90 / 145/85");
    both("Từ hôm qua, HA T: 150/90, P: 145/85");
  });

  test("chữ nằm cùng mệnh đề trước cặp số, hoặc cả mệnh đề trước chỉ là chữ đó", () => {
    for (const before of ["đích ", "lần trước HA ", "lần trước, HA ", "đích: ", "Hôm qua, "]) leftOnly(`HA T: 150/90, ${before}P: 170/100`);
    none("Tiền sử: HA T: 170/100");
    none("ở nhà HA T: 150/90");
    none("lần trước, HA P: 170/100");
  });

  test("chữ dẫn đầu cụm áp cho cả hai tay viết liền; 'HA' ghi lại thì là số đo mới", () => {
    for (const text of [
      "Lần trước HA T: 170/100, P: 160/90", "Tiền sử HA T: 170/100 mmHg, P: 160/90 mmHg", "Đích HA: T: 130/80, P: 130/80",
      "Ở nhà HA tay trái 150/90 và tay phải 145/85", "Hôm qua HA P: 170/100 / T: 160/90",
    ]) none(text);
    leftOnly("Đích HA tay phải: 120/80, HA tay trái: 150/90");
    both("Lần trước HA T: 170/100, P: 160/90. HA T: 150/90, P: 145/85");
  });

  test("chữ đứng ngay sau cặp số, hoặc mệnh đề sau chỉ gồm chữ đó", () => {
    for (const tail of [" lần trước", " (đích)", " là đích", ", lần trước", ". Đó là số đích", ", đó là số cũ", "; tuần rồi", ", mạch 84, lần trước"]) {
      const bt = extractVietYClinicalData({ handwritingText: `HA T: 150/90, P: 125/80${tail}` }).boTuChuan;
      assert.deepEqual([bt.bpLeft, bt.bpRight, bt.bpGeneral], ["150/90", "", ""], tail);
    }
  });
});
