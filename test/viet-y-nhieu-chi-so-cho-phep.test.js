// T44 — số của tay kia chỉ được nhận khi xung quanh toàn thành phần đã biết (danh sách cho phép). Dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

// Thứ tự: [HA trái, HA phải, nhịp tim trái, nhịp tim phải, nhịp tim chung]
const check = (text, ...expected) => {
  const bt = extractVietYClinicalData({ handwritingText: text }).boTuChuan;
  assert.deepEqual([bt.bpLeft, bt.bpRight, bt.hrLeft, bt.hrRight, bt.hrGeneral], expected, text);
};
const onlyLeft = (tail) => check(`Tay trái: 150/90, ${tail}`, "150/90", "", "", "", "");

describe("T44 trả lại lần 2", () => {
  test("tiền sử, mong muốn, số đích, số cũ: tay phải để trống", () => {
    [
      "tiền sử HA tay phải 170/100", "lần khám trước HA tay phải 170/100", "đợt trước HA tay phải: 170/100",
      "mong muốn HA tay phải 120/80", "cần đưa HA tay phải 120/80", "cần đạt, tay phải 120/80", "cần đạt. Tay phải: 120/80",
      "tay phải: 120/80 (đích)", "tay phải: 120/80 là đích", "tay phải: 120/80 lần trước", "tay phải: 170/100 hôm qua",
      "đau vai và tay phải HA 120/80", "đích: 130/80, tay phải: 120/80", "tay phải: 112/72, mạch 84 hôm qua",
    ].forEach(onlyLeft);
  });

  test("tay đầu không có số thì cũng không điền số đích/tiền sử của tay kia", () => {
    for (const tail of ["đích HA tay phải: 120/80", "(trống), tiền sử HA tay phải: 170/100", "theo sổ, HA tay phải: 120/80"]) {
      const text = `Tay trái: ${tail}`;
      check(text, "", "", "", "", "");
      assert.equal(extractVietYClinicalData({ handwritingText: text }).boTuChuan.bpGeneral, "", text);
    }
  });

  test("đuôi có chữ số cũ/số đích thì để trống; chữ khác ở đuôi thì không chặn", () => {
    for (const sep of [", ", ". ", "; ", " | "]) {
      for (const tail of [
        "lần trước", "lần khám trước", "đợt trước", "trước đây", "hôm qua", "hôm trước", "tuần trước", "tháng trước",
        "tiền sử", "ở nhà", "Đó là số đích", "mục tiêu", "chỉ tiêu", "mong muốn", "cần đạt",
      ]) onlyLeft(`tay phải: 120/80${sep}${tail}`);
      for (const tail of ["mạch 84, lần trước", "đó là số cũ", "tuần rồi"]) onlyLeft(`tay phải: 120/80${sep}${tail}`);
      for (const tail of ["bệnh nhân mệt", "Ngủ kém"]) check(`Tay trái: 115/74, tay phải: 112/72${sep}${tail}`, "115/74", "112/72", "", "", "");
    }
  });

  test("nhịp thở và nhiệt độ theo vị trí có số là thành phần đã biết", () => {
    for (const known of ["Nhịp thở: 18", "nhịp thở 18 lần/phút", "Nhịp thở 18 l/p", "Trán: 36.6°C", "bàn tay 36°C", "lòng bàn tay phải 36,2°C",
      "bàn chân 35.9°C", "lòng bàn chân: 35°C", "thân nhiệt 37°C"]) {
      check(`Tay trái: 115/74, ${known} | Tay phải: 112/72`, "115/74", "112/72", "", "", "");
    }
    check("Tay trái: 115/74, bàn tay 36°C Tay phải: Nhịp tim: 80", "115/74", "", "", "80", "");
    // Không kèm số (hoặc nhiệt độ thiếu °C) thì vẫn là chữ lạ
    ["nhịp thở đều, tay phải: 120/80", "bàn tay lạnh, tay phải: 120/80", "trán 36, tay phải: 120/80"].forEach(onlyLeft);
  });

  test("chữ lạ bất kỳ không nằm trong danh sách nào cũng làm trống tay kia", () => {
    ["theo sổ tay phải 120/80", "của mẹ, tay phải: 120/80", "bác sĩ dặn HA tay phải 120/80", "tay phải: 120/80 xyz", "qwerty | Tay phải: 120/80"].forEach(onlyLeft);
    check("Tay phải: 150/90, theo sổ tay trái: 120/80", "", "150/90", "", "", "");
  });

  test("thành phần đã biết thì vẫn đọc đủ hai tay", () => {
    for (const between of [" | ", ", ", " mmHg; ", " (bình thường) | ", " (BT) ", " và ", ", SpO2 98%, ", " | PI T: 5.2 / P: 5.4 | ", " | Nhiệt độ: 36.6°C | ", " • "]) {
      check(`Tay trái: 115/74${between}Tay phải: 112/72`, "115/74", "112/72", "", "", "");
    }
    check("Tay trái: 115/74, mạch 82 lần/phút | Tay phải: 112/72, mạch 84 l/phút", "115/74", "112/72", "82", "84", "");
    check("Tay trái: 115/74 (bình thường) | Tay phải: 112/72 (BT)", "115/74", "112/72", "", "", "");
  });

  test("chữ lạ ở mục sau không mang huyết áp/nhịp tim thì không ảnh hưởng tay kia", () => {
    for (const later of ["Nhịp thở: 18", "ăn ngủ được", "bàn tay phải 36°C", "đo 10/12"]) {
      check(`Tay trái: 115/74 | Tay phải: 112/72 | ${later}`, "115/74", "112/72", "", "", "");
    }
  });

  test("chuẩn/bình thường đứng riêng một ô vẫn để trống", () => {
    ["chuẩn | Tay phải: 120/80", "| Bình thường | Tay phải: 120/80", "| (BT) | Tay phải: 120/80"].forEach(onlyLeft);
  });

  test("số đứng trước phút/giờ/ngày không phải nhịp tim", () => {
    for (const unit of ["phút", "giờ", "ngày"]) check(`Tay trái: 115/74 | Tay phải: 112/72 | Mạch 10 ${unit} sau 82`, "115/74", "", "", "", "");
    check("Mạch: 82 lần/phút", "", "", "", "", "");
    check("Nhịp tim: 82 l/phút", "", "", "", "", "82");
  });

  test("'Tay T:' sau số hoặc đơn vị là nhãn; sau lời kể thì không", () => {
    check("PI phải: 5.2 Tay T: Nhịp tim: 67 l/p", "", "", "67", "", "");
    check("HA: 104/64 mmHg Tay P: Nhịp tim: 64", "", "", "", "64", "");
    check("Đau tay trái: nhịp tim 90", "", "", "", "", "90");
    assert.ok(fs.readFileSync(new URL("../lib/merge/viet-y-vitals-trust.js", import.meta.url), "utf8").split(/\r?\n/).length < 200);
  });
});
