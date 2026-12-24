// T50c: kiểm thử bổ sung 2 chiều cho T50b (câu thường phải còn đúng số đo; số đích, tham khảo, số cũ phải trống). Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText });
const bps = (text) => {
  const { bpLeft, bpRight, bpGeneral } = read(text).boTuChuan;
  return [bpLeft, bpRight, bpGeneral];
};
const hrs = (text) => {
  const { hrLeft, hrRight, hrGeneral } = read(text).boTuChuan;
  return [hrLeft, hrRight, hrGeneral];
};
const refs = (text) => read(text).references.map((r) => `${r.kind}${r.side} ${r.value}`);

describe("T50c — chiều 1: câu thường của bác sĩ phải còn đúng số đo", () => {
  test("30+ câu thường có từ kết thúc t/p, lời kể thuốc, chưa đạt đích, hai tay và tham chiếu riêng", () => {
    const bpGeneralCases = [
      ["HA thấp: 95/60", "95/60"],
      ["HA tụt: 88/54", "88/54"],
      ["HA tốt: 118/76", "118/76"],
      ["HA cao nhất: 168/96", "168/96"],
      ["HA tăng đột ngột: 185/105", "185/105"],
      ["HA lúc nhập: 162/94", "162/94"],
      ["HA kiểm soát: 124/78", "124/78"],
      ["HA đạt: 126/78", "126/78"],
      ["HA sau mệt: 138/84", "138/84"],
      ["HA liên tiếp: 142/86", "142/86"],
      ["HA rất tốt: 115/75", "115/75"],
      ["HA cấp: 175/100", "175/100"],
      ["HA thấp: 95/60".normalize("NFD"), "95/60"],
      ["HA kiểm soát: 124/78".normalize("NFD"), "124/78"],
      ["HA chưa đạt đích: 150/90", "150/90"],
      ["HA không đạt đích: 156/92", "156/92"],
      ["HA vượt đích: 164/96", "164/96"],
      ["HA trên mức đích: 152/90", "152/90"],
      ["HA cao hơn đích: 158/94", "158/94"],
      ["HA đã đạt đích 125/75", "125/75"],
      ["HA đang đạt đích 122/78", "122/78"],
      ["Hiện tại HA đã đạt đích 120/76", "120/76"],
      ["Đau đầu từ hôm qua HA: 150/90", "150/90"],
      ["Chóng mặt từ tối hôm qua HA: 144/88", "144/88"],
      ["Mất ngủ từ tuần trước HA: 148/86", "148/86"],
      ["Tiền sử tăng huyết áp, HA: 150/90", "150/90"],
      ["Quên uống thuốc hôm qua HA: 150/90", "150/90"],
      ["Không uống thuốc hạ áp lần trước HA: 150/90", "150/90"],
      ["Bỏ uống thuốc huyết áp tuần trước HA: 150/90", "150/90"],
      ["Ngưng uống thuốc từ hôm qua HA: 154/90", "154/90"],
      ["Chưa dùng thuốc lần trước HA: 146/86", "146/86"],
      ["Ngừng dùng thuốc huyết áp hôm qua HA: 152/90", "152/90"],
      ["Sau uống thuốc HA: 142/84", "142/84"],
      ["Sau khi uống thuốc HA: 138/82", "138/82"],
      ["Trước uống thuốc HA: 160/96", "160/96"],
      ["Ở nhà uống thuốc, HA: 145/85", "145/85"],
      ["Quên uống thuốc HA hôm qua HA: 150/90", "150/90"],
      ["HA: 150/90, HA cần đạt: 130/80", "150/90"],
      ["HA: 150/90, mạch 78", "150/90"],
    ];
    const twoArmCases = [
      ["HA T/P: 150/90 / 145/85. Tham chiếu HA: 120/80", ["150/90", "145/85", ""]],
      ["HA T/P: 150/90 / 145/85, tham khảo người lớn 120/80", ["150/90", "145/85", ""]],
      ["HA T/P: 150/90 / 145/85, tham khảo người lớn: 120/80", ["150/90", "145/85", ""]],
      ["HA T/P: 150/90 / 145/85, tham khảo trẻ em <110/70", ["150/90", "145/85", ""]],
      ["HA T/P: 150/90 / 145/85, tham khảo phụ nữ 120/80", ["150/90", "145/85", ""]],
      ["HA T/P: 150/90 / 145/85, tham khảo trẻ nhỏ 110/70", ["150/90", "145/85", ""]],
      ["HA T: 140/85, P: 138/82", ["140/85", "138/82", ""]],
      ["HA T: 140/85, P: 138/82".normalize("NFD"), ["140/85", "138/82", ""]],
      ["Huyết áp tay trái 132/82, tay phải 130/80", ["132/82", "130/80", ""]],
    ];
    const failed = [];
    for (const [text, expected] of bpGeneralCases) {
      const actual = bps(text);
      if (JSON.stringify(actual) !== JSON.stringify(expected ? ["", "", expected] : ["", "", ""])) failed.push({ text, expected: ["", "", expected], actual });
    }
    for (const [text, expected] of twoArmCases) {
      const actual = bps(text);
      if (JSON.stringify(actual) !== JSON.stringify(expected)) failed.push({ text, expected, actual });
    }
    for (const [text, expected] of [
      ["Nhịp tim T: 72, P: 75", ["72", "75", ""]],
      ["Nhịp tim chung: 74", ["", "", "74"]],
      ["Tay trái: Nhịp tim 84, tham khảo: 70", ["84", "", ""]],
    ]) {
      const actual = hrs(text);
      if (JSON.stringify(actual) !== JSON.stringify(expected)) failed.push({ text, expected, actual });
    }
    // Từ kết thúc t/p trước ':' ở nhịp tim không được nhảy nhầm sang hrLeft/hrRight
    for (const text of ["Nhịp tim thấp: 58", "Nhịp tim tốt: 70"]) {
      const [hl, hr] = hrs(text);
      if (hl || hr) failed.push({ text, expected: ["", "", "*"], actual: [hl, hr] });
    }
    assert.deepEqual(failed, []);
  });
});

describe("T50c — chiều 2: số đích, tham khảo, số cũ phải trống", () => {
  test("30+ câu số đích, số cũ (gồm uống thuốc), nhãn tham khảo/tham chiếu phải trống BP", () => {
    const emptyCases = [
      // Số đích / mục tiêu
      "HA cần đạt: 130/80",
      "HA cần đạt = 130/80",
      "HA cần đạt: 130/80".normalize("NFD"),
      "HA mục tiêu: 130/80",
      "HA đích: 125/75",
      "HA chỉ tiêu: 130/80",
      "HA mong muốn: 120/80",
      "HA cần đạt dưới 130/80",
      "HA mục tiêu <130/80",
      "Cần HA đạt đích: 130/80",
      "Huyết áp đích điều trị: 130/80",
      "HA: 130/80 (đích)",
      "HA: 130/80 (mục tiêu)",
      "HA T/P cần đạt: 130/80 / 125/75",
      "HA cần đạt T: 130/80, P: 125/75",
      // Số cũ kèm thuốc
      "Sau uống thuốc lần trước HA 170/100",
      "Trước khi uống thuốc lần trước HA: 175/105",
      "Sau dùng thuốc hạ áp tuần trước HA: 165/95",
      "Sau uống thuốc huyết áp hôm qua HA: 160/95",
      "Sau uống thuốc HA tháng trước HA: 168/98",
      "Trước dùng thuốc đợt trước HA: 172/102",
      "Sau khi dùng thuốc ở nhà HA: 158/94",
      "Lần trước sau uống thuốc HA: 170/100",
      "Hôm qua trước uống thuốc HA: 165/95",
      "Hôm qua sau uống thuốc, HA: 160/90",
      "HA: 170/100 sau uống thuốc lần trước",
      "HA: 170/100 (trước khi uống thuốc hôm qua)",
      "HA T/P: 170/100 / 165/95 sau uống thuốc lần trước",
      "Sau uống thuốc lần trước HA T/P: 170/100 / 165/95",
      "Sau uống thuốc lần trước HA 170/100".normalize("NFD"),
      "Sau uống thuốc sáng hôm qua HA 170/100",
      "Sau uống thuốc tim mạch lần trước HA 170/100",
      "HA uống thuốc lần trước: 170/100",
      // Tham khảo / tham chiếu không ngoặc kèm nhóm tuổi / giới tính
      "HA T/P: 150/90 / 145/85 tham khảo người lớn",
      "HA T/P: 150/90 / 145/85 tham khảo ở người lớn",
      "HA T/P: 150/90 / 145/85 tham khảo của người lớn tuổi",
      "HA T/P: 150/90 / 145/85 tham khảo với người cao tuổi",
      "HA T/P: 150/90 / 145/85 tham khảo người già",
      "HA T/P: 150/90 / 145/85 tham khảo trẻ em",
      "HA T/P: 150/90 / 145/85 tham khảo nam",
      "HA T/P: 150/90 / 145/85 tham khảo nữ",
      "HA T/P: 150/90 / 145/85 tham chiếu nam",
      "HA T/P: 150/90 / 145/85 tham chiếu nữ",
      "HA T/P: 150/90 / 145/85 tham khảo WHO 2024 người lớn",
      "HA T/P: 150/90 / 145/85 tham khảo người lớn".normalize("NFD"),
      "HA T/P: 150/90 / 145/85 tham khảo nam giới",
      "HA T/P: 150/90 / 145/85 tham khảo phụ nữ",
      "HA T/P: 150/90 / 145/85 tham khảo trẻ nhỏ",
      "HA T/P: 150/90 / 145/85 tham khảo người lớn 2024",
      "HA T/P: 150/90 / 145/85 tham khảo: người lớn",
      "HA T/P: 150/90 / 145/85 tham khảo người lớn (WHO)",
      "Tay trái: HA 120/80 tham khảo",
      "HA T: 120/80 tham khảo",
    ];
    const failed = [];
    for (const text of emptyCases) {
      const actual = bps(text);
      if (actual.some(Boolean)) failed.push({ text, actual });
    }
    // Theo quy tắc T47: "HA T: a, P: b <đuôi số cũ>" chỉ bỏ tay đứng sát đuôi (P), giữ tay T
    const tailOnlyRight = bps("HA T: 170/100, P: 165/95 sau uống thuốc lần trước");
    if (JSON.stringify(tailOnlyRight) !== JSON.stringify(["170/100", "", ""])) failed.push({ text: "HA T: 170/100, P: 165/95 sau uống thuốc lần trước", actual: tailOnlyRight });
    for (const text of [
      "Tay trái: Nhịp tim 84 tham khảo",
      "Tay phải: Nhịp tim 84 l/p tham khảo người lớn",
      "Nhịp tim T: 75 tham khảo",
    ]) {
      const hrActual = hrs(text);
      if (hrActual.some(Boolean)) failed.push({ text, actual: hrActual });
    }
    const spo2Ref = read("SpO2: 98% tham khảo").boTuChuan.spo2;
    if (spo2Ref) failed.push({ text: "SpO2: 98% tham khảo", actual: spo2Ref });
    const ref1 = refs("HA T/P: 150/90 / 145/85 tham khảo ở người lớn");
    if (JSON.stringify(ref1) !== JSON.stringify(["bpT 150/90", "bpP 145/85"])) failed.push({ text: "ref ở người lớn", actual: ref1 });
    const ref2 = refs("HA T/P: 150/90 / 145/85 tham khảo WHO 2024 người lớn");
    if (JSON.stringify(ref2) !== JSON.stringify(["bpT 150/90", "bpP 145/85"])) failed.push({ text: "ref WHO 2024 người lớn", actual: ref2 });
    assert.deepEqual(failed, []);
  });

  test("dòng dài nhiều khoảng trắng/lặp từ không chậm bất thường", () => {
    const start = Date.now();
    const text = [
      `HA T/P: 150/90 / 145/85 ${"tham khảo người lớn ".repeat(25)}`,
      `${"sau khi uống thuốc huyết áp ".repeat(25)}lần trước HA 170/100`,
      `HA ${"   ".repeat(40)}cần đạt${"   ".repeat(40)}: 130/80`,
    ].join("\n");
    read(text);
    assert.ok(Date.now() - start < 200, "xử lý dòng dài bị chậm");
  });
});
