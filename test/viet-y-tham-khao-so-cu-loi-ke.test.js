// T48 (sau soát): quy tắc chung về lời kể / số cũ ở huyết áp chung, nhãn cho cả hai tay, chữ giữ nguyên văn. Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText });
const bps = (text) => {
  const bt = read(text).boTuChuan;
  return [bt.bpLeft, bt.bpRight, bt.bpGeneral];
};

// Lời kể: số đang đo phải còn
const KEEP = [
  "Đau đầu từ tối hôm qua HA: 150/90", "Đau đầu từ sáng hôm qua HA: 150/90", "Chóng mặt từ đêm hôm qua HA 150/90", "Sốt từ chiều hôm qua HA 150/90",
  "Đau đầu từ 2 hôm trước HA: 150/90", "Đau đầu bắt đầu hôm qua HA: 150/90", "Mất ngủ hôm qua HA: 150/90", "Khám lại sau đợt trước HA: 150/90",
  "HA chưa đạt đích: 150/90", "Chưa đạt đích HA 150/90", "HA trên mức mong muốn: 150/90", "HA vượt đích: 150/90",
  "BN đến tham khảo HA: 150/90", "BN muốn tham khảo HA 150/90", "Lý do khám: tham khảo huyết áp. HA: 150/90", "HA: 150/90. Tham khảo: hội chẩn tim mạch",
  "BN cần tham khảo: chế độ ăn. HA: 150/90", "BN tham khảo từ 2 nguồn, HA: 150/90", "Tiền sử. HA: 150/90", "Đau đầu hôm qua HA: 150/90",
  "Chóng mặt từ sáng nay, ngủ kém hôm qua HA: 150/90", "Ho từ tuần trước HA: 150/90", "Sốt nhẹ từ đợt trước HA: 150/90", "Đau ngực từ 3 hôm trước HA: 150/90",
  "Mệt mỏi kéo dài từ tháng trước HA: 150/90", "Ngã ở nhà HA: 150/90", "Té ở nhà, đau gối, HA: 150/90", "Uống rượu hôm qua HA: 150/90",
  "Quên thuốc hôm qua HA: 150/90", "Nôn nhiều hôm qua HA: 150/90", "Hẹn khám lại sau tuần trước HA: 150/90", "Ăn mặn hôm qua nên HA: 150/90",
  "HA cao hơn đích: 150/90", "HA vượt mức đích HA 150/90", "Không đạt đích: HA 150/90", "HA chưa về đích: 150/90",
  "HA đang vượt quá mong muốn: 150/90", "Hôm qua. HA: 150/90", "Ở nhà. HA: 150/90", "Đích 130/80. HA: 150/90",
  "Lần trước 170/100. HA: 150/90", "HA: 150/90, hôm qua đau đầu", "HA: 150/90, đích 130/80", "HA: 150/90, lần trước 170/100",
  "HA: 150/90 (bình thường)", "HA: 150/90. Tiền sử: THA", "BN muốn tham khảo, HA: 150/90", "Người nhà hỏi tham khảo HA: 150/90",
  "Xin tham khảo huyết áp HA: 150/90", "HA: 150/90, BN hỏi tham khảo: thuốc nam", "HA: 150/90 (xin tham khảo thêm)", "Tham khảo: chế độ ăn DASH. HA: 150/90",
  "HA: 150/90, tham khảo: tuyến trên", "HA chưa đạt đích - 150/90", "HA chưa đạt đích điều trị: 150/90",
  "HA đạt đích 150/90", "HA đã đạt đích: 150/90", "Hiện HA đang đạt đích 150/90",
];

// Số đích / số cũ / số tham khảo: phải trống
const BLANK = [
  "Điều trị lần trước HA 170/100", "Đang điều trị ở nhà HA: 150/90",
  "HA đích: (viết tay) 130/80", "HA đích (viết tay): 130/80", "HA lần trước: (viết tay) 170/100", "HA hôm qua: (viết tay) 170/100",
  "Lần trước HA (viết tay) 170/100", "HA đích = 130/80", "HA đích ~ 130/80", "HA đích khoảng 130/80",
  "HA đích cho BN: 130/80", "HA: 170/100 lần trước", "HA: 119/75 hôm qua", "HA: 120/80 (đích)",
  "Hôm qua, HA: 150/90", "Ở nhà, HA: 150/90", "HA đích 130/80", "Đích HA: 130/80",
  "Mục tiêu: HA 130/80", "HA mục tiêu = 130/80", "HA đích ≥ 130/80", "HA đích (viết tay) = 130/80",
  "HA đích (mực xanh): 130/80", "HA cần đạt 130/80", "HA mong muốn khoảng 130/80", "Chỉ tiêu huyết áp: 130/80",
  "HA đích cho người bệnh: 130/80", "HA lần trước khoảng 170/100", "HA hôm qua = 170/100", "HA tuần trước: 170/100",
  "HA tháng trước là 170/100", "HA đợt trước 170/100", "Tiền sử HA: 170/100", "Tiền sử: HA 170/100",
  "HA số cũ: 170/100", "Số đo lần trước: HA 170/100", "Kết quả hôm qua HA 170/100", "Đo lần trước HA 170/100",
  "Khám lần trước HA 170/100", "BN hôm qua đo HA 170/100", "Lần trước BN đo ở nhà HA: 170/100", "HA 170/100 hôm qua",
  "HA: 170/100 (đích)", "HA: 170/100 đích", "HA: 170/100 (mục tiêu)", "HA: 170/100 (hôm qua)",
  "HA: 170/100 mmHg lần trước", "HA: 170/100 (đo ở nhà)", "HA: 170/100, hôm qua", "HA (tham khảo): 130/80",
  "HA: 130/80 (giá trị tham khảo)", "Tham khảo HA: 130/80", "HA tham khảo: 130/80", "HA: 130/80 (tham khảo WHO 2023)",
  "HA cần đạt đích 130/80", "Để HA đạt đích 130/80", "HA phải đạt đích: 130/80", "HA cao hơn đích 130/80", "HA chưa đạt đích 130/80",
  "HA tham khảo cho nam: 130/80", "HA tham khảo người lớn: 130/80", "HA: 130/80 (tham khảo người lớn)", "HA T/P: 130/80 / 125/80, tham khảo", "HA 2 tay T/P: 130/80 / 125/80 - (tham khảo)",
];

describe("T48 — huyết áp chung: lời kể và số cũ", () => {
  test("lời kể vẫn còn số đang đo", () => {
    for (const text of KEEP) assert.deepEqual(bps(text), ["", "", "150/90"], text);
  });
  test("số đích, số cũ, số tham khảo thì trống", () => {
    for (const text of BLANK) assert.deepEqual(bps(text), ["", "", ""], text);
  });
});

test("T48 — HA T/P có nhãn phía sau: trống cả hai tay, cả hai vào dòng tham chiếu", () => {
  for (const word of ["tham chiếu", "tham khảo"]) {
    for (const text of [
      `HA T/P: 130/80 / 125/80, (${word})`, `HA T/P: 130/80 / 125/80. (${word})`, `HA T/P: 130/80 / 125/80 mmHg, (${word})`,
      `HA T/P: (viết tay) 130/80 / 125/80 (${word})`, `HA tay T/P: 130/80 / 125/80 (${word})`, `HA 2 tay T/P: 130/80 / 125/80 (${word})`,
      `HA hai tay (T/P): 130/80 / 125/80 (${word})`, `HA T/P: 130/[80?] / 125/80 (${word})`, `HA T/P: 130/80 / 125/80 ${word}`,
    ]) {
      assert.deepEqual(bps(text), ["", "", ""], text);
      assert.deepEqual(read(text).references.map((r) => r.side), ["T", "P"], text);
    }
    assert.deepEqual(bps(`HA T/P: 130/80 / 125/80 (${word} 120/80)`), ["130/80", "125/80", ""], word);
  }
});

test("T48 — HA T/P, nhãn phía sau có số của riêng nó: vẫn đọc đủ hai tay", () => {
  for (const word of ["Tham chiếu", "Tham khảo"]) {
    for (const tail of [`. ${word} HA: 120/80`, `, ${word} <120/80`, `, ${word} người lớn 120/80`, `. ${word} SpO2: 95-100%`, ` - ${word}: dưới 130/80`, `; ${word} WHO < 130/80`, `. Giá trị ${word.toLowerCase()} HA người lớn 120/80`]) {
      const text = `HA T/P: 150/90 / 145/85${tail}`;
      assert.deepEqual(bps(text), ["150/90", "145/85", ""], text);
      assert.ok(!read(text).references.some((r) => ["150/90", "145/85"].includes(r.value)), text);
    }
  }
  assert.deepEqual(read("HA T/P: 150/90 / 145/85. Tham khảo HA: 120/80").references.map((r) => r.value), ["120/80"]);
});

test("T48 — câu chữ trả ra giữ nguyên văn", () => {
  const pi = read("Phổi | 4,0 | 5,0 | cần tham khảo: thêm | x").boTuChuan.piMeridians[0];
  assert.equal(pi.prLeft, "cần tham khảo: thêm");
  const wave = read("Phổi | 4,0 | 5,0 | 72 | tham khảo").boTuChuan.piMeridians[0];
  assert.equal(wave.prRight, "tham khảo");
  assert.equal(read("Trán: 37,2 (ấm, tham khảo: đo lại)").boTuChuan.thermals.forehead.note, "ấm, tham khảo: đo lại");
  assert.equal(read("Mạch lý: trầm, tham khảo: 80").pulseSummary, "trầm, tham khảo: 80");
  assert.equal(read("Ưu tiên cắt nguy cơ: hạ HA, tham khảo: 130/80").riskPriority.text, "hạ HA, tham khảo: 130/80");
});
