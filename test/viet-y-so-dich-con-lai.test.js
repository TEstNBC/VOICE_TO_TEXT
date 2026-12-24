// T50b: số đích, số cũ và nhãn tham khảo không ngoặc kèm nhóm tuổi không được thành số đo. Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText });
const bps = (text) => {
  const { bpLeft, bpRight, bpGeneral } = read(text).boTuChuan;
  return [bpLeft, bpRight, bpGeneral];
};
const refs = (text) => read(text).references.map((r) => `${r.kind}${r.side} ${r.value}`);

describe("T50b — từ kết thúc bằng t/p trước dấu ':' không bị hiểu là tay T/P", () => {
  test("HA cần đạt: 130/80 và các dạng số đích kết thúc bằng t/p để trống cả ba ô", () => {
    for (const text of [
      "HA cần đạt: 130/80",
      "HA cần đạt = 130/80",
      "HA mục tiêu cần đạt: 130/80",
      "HA cần đạt đích: 130/80",
      "HA cần đạt: 130/80".normalize("NFD"),
      "Huyết áp cần đạt: 130/80",
    ]) {
      assert.deepEqual(bps(text), ["", "", ""], text);
    }
  });

  test("từ lâm sàng khác kết thúc bằng t/p trước ':' vẫn vào HA/nhịp chung, không nhảy sang tay T/P", () => {
    for (const [text, expected] of [
      ["HA thấp: 90/60", "90/60"],
      ["HA tụt: 85/55", "85/55"],
      ["HA tốt: 120/80", "120/80"],
      ["HA cao nhất: 170/100", "170/100"],
      ["HA tăng đột ngột: 180/100", "180/100"],
      ["HA kiểm soát: 120/80", "120/80"],
      ["HA lúc nhập: 160/95", "160/95"],
      ["HA đo lại, huyết áp: 150/90", "150/90"],
      ["HA: 150/90, HA cần đạt: 130/80", "150/90"],
      ["HA thấp: 90/60".normalize("NFD"), "90/60"],
    ]) {
      assert.deepEqual(bps(text), ["", "", expected], text);
    }
    const hrLow = read("Nhịp tim thấp: 55").boTuChuan;
    assert.deepEqual([hrLow.hrLeft, hrLow.hrRight], ["", ""]);
    const hrGood = read("Nhịp tim tốt: 72").boTuChuan;
    assert.deepEqual([hrGood.hrLeft, hrGood.hrRight], ["", ""]);
    const hrBoth = read("Nhịp tim T: 72, P: 75").boTuChuan;
    assert.deepEqual([hrBoth.hrLeft, hrBoth.hrRight], ["72", "75"]);
  });
});

describe("T50b — số cũ sau uống thuốc lần trước phải trống", () => {
  test("Sau uống thuốc lần trước HA 170/100 và các biến thể để trống", () => {
    for (const text of [
      "Sau uống thuốc lần trước HA 170/100",
      "Sau uống thuốc lần trước HA: 170/100",
      "Sau khi uống thuốc lần trước HA 170/100",
      "Sau dùng thuốc lần trước HA 170/100",
      "Sau uống thuốc hạ áp lần trước HA 170/100",
      "Sau uống thuốc lần trước, HA 170/100",
      "HA sau uống thuốc lần trước: 170/100",
      "Lần trước sau uống thuốc HA 170/100",
      "HA: 170/100 (sau uống thuốc lần trước)",
      "Sau uống thuốc hôm qua HA 170/100",
      "Sau uống thuốc ở nhà HA 160/95",
      "Sau uống thuốc lần trước HA T: 170/100, P: 160/90",
      "Sau uống thuốc lần trước HA T/P: 170/100 / 160/90",
    ]) {
      assert.deepEqual(bps(text), ["", "", ""], text);
    }
  });

  test("lời kể quên thuốc hoặc uống thuốc ở mệnh đề khác vẫn giữ số đo", () => {
    for (const text of [
      "Quên uống thuốc hôm qua HA: 150/90",
      "Không uống thuốc hôm qua HA: 150/90",
      "Bỏ uống thuốc tuần trước HA: 150/90",
      "Ở nhà uống thuốc, HA: 150/90",
      "Sau uống thuốc HA: 150/90",
    ]) {
      assert.deepEqual(bps(text), ["", "", "150/90"], text);
    }
  });
});

describe("T50b — HA T/P kèm nhãn tham khảo/tham chiếu không ngoặc + nhóm tuổi", () => {
  test("trống cả hai tay và đưa cả hai số vào references", () => {
    for (const text of [
      "HA T/P: 150/90 / 145/85 tham khảo người lớn",
      "HA T/P: 150/90 / 145/85 tham chiếu người lớn",
      "HA T/P: 150/90 / 145/85, tham khảo người lớn.",
      "HA T/P: 150/90 / 145/85 mmHg tham khảo cho người lớn",
      "HA T/P: 150/90 / 145/85 tham khảo người cao tuổi",
      "HA T/P: 150/90 / 145/85 tham khảo người già",
      "HA T/P: 150/90 / 145/85 tham khảo trẻ em",
      "HA T/P: 150/90 / 145/85 tham khảo nam",
      "HA T/P: 150/90 / 145/85 tham khảo nữ",
      "HA T/P (tham khảo người lớn): 150/90 / 145/85",
      "HA T/P tham khảo người lớn: 150/90 / 145/85",
    ]) {
      assert.deepEqual(bps(text), ["", "", ""], text);
      assert.deepEqual(refs(text), ["bpT 150/90", "bpP 145/85"], text);
    }

    const swapped = "HA P/T: 145/85 / 150/90 tham khảo người lớn";
    assert.deepEqual(bps(swapped), ["", "", ""], swapped);
    assert.deepEqual(refs(swapped), ["bpP 145/85", "bpT 150/90"], swapped);

    const withMeasured = "HA T/P: 150/90 / 145/85 tham khảo người lớn\nHA T/P: 130/80 / 125/80";
    assert.deepEqual(bps(withMeasured), ["130/80", "125/80", ""], withMeasured);
    assert.deepEqual(refs(withMeasured), ["bpT 150/90", "bpP 145/85"], withMeasured);
  });

  test("nhãn tham khảo người lớn có số riêng phía sau không làm mất hai tay đang đo", () => {
    const text = "HA T/P: 150/90 / 145/85, tham khảo người lớn 120/80";
    assert.deepEqual(bps(text), ["150/90", "145/85", ""], text);
    assert.ok(!refs(text).some((r) => r.includes("150/90") || r.includes("145/85")), text);
  });
});

describe("T50b — câu đang đọc đúng phải giữ nguyên và không chậm bậc hai", () => {
  test("mọi câu hồi quy bắt buộc trong brief", () => {
    assert.deepEqual(bps("Đau đầu từ hôm qua HA: 150/90"), ["", "", "150/90"]);
    assert.deepEqual(bps("HA chưa đạt đích: 150/90"), ["", "", "150/90"]);
    assert.deepEqual(bps("HA đạt đích 125/75"), ["", "", "125/75"]);
    assert.deepEqual(bps("Tiền sử tăng huyết áp, HA: 150/90"), ["", "", "150/90"]);
    const twoArms = "HA T/P: 150/90 / 145/85. Tham chiếu HA: 120/80";
    assert.deepEqual(bps(twoArms), ["150/90", "145/85", ""]);
    assert.deepEqual(refs(twoArms), ["bp 120/80"]);
  });

  test("dòng dài lặp từ và khoảng trắng không gây backtracking chậm", () => {
    const start = Date.now();
    const noisy = [
      `HA T/P: 150/90 / 145/85 ${"tham khảo ".repeat(40)}người lớn`,
      `${"sau uống thuốc ".repeat(40)}lần trước HA 170/100`,
      `HA ${"cần đạt ".repeat(40)}: 130/80`,
    ].join("\n");
    extractVietYClinicalData({ handwritingText: noisy });
    assert.ok(Date.now() - start < 200, "xử lý dòng dài bị chậm bất thường");
  });
});
