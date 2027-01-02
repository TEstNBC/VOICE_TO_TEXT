// Test T130 vòng 2: chặn số chỉ số khác đè, vị trí sau số sửa, chữ dính liền, tự chấm câu, người khác, số cũ, lời dặn, sửa lời (dữ liệu giả)
import assert from "node:assert/strict";
import test from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const spoken = (speechText) => extractVietYClinicalData({ speechText }).spokenVitals;

// 1. Số của chỉ số khác không được đè lên số đúng
test("vòng 2.1: cụm nói lại của chỉ số khác giữ nguyên số đầu", () => {
  const tempCases = [
    "trán 36,5, nách 37 à nhầm 37,5",
    "trán 36,5, cân nặng 45 à nhầm 42",
    "trán 36,5. Tuổi ghi nhầm 38",
    "trán 36,5, mẹ cho nhầm 40 giọt",
    "trán 36,5, hôm qua 38,5 à nhầm 38,8",
    "trán 36,5, SpO2 98 à nhầm 97",
  ];
  for (const s of tempCases) {
    const r = spoken(s);
    assert.deepEqual([r.forehead?.display, r.forehead?.changed], ["36,5", false], `bị đè với: "${s}"`);
  }

  const bpCases = [
    "huyết áp tay trái 128/82, lần trước đọc nhầm 140/90",
    "huyết áp tay trái 128/82, mẹ 160/100 à nhầm 150/100",
    "huyết áp tay trái 128/82, ở nhà 150/90 à nhầm 160/90",
    "huyết áp tay trái 128/82, mạch 78 à nhầm 88",
  ];
  for (const s of bpCases) {
    const r = spoken(s);
    assert.deepEqual([r.bpLeft?.display, r.bpLeft?.changed], ["128/82", false], `bị đè với: "${s}"`);
  }
});

// 2. Vị trí nói sau số sửa
test("vòng 2.2: vị trí khác nói ngay sau số sửa không có số riêng thì trả null", () => {
  const a = spoken("huyết áp tay trái 128/82 à nhầm 138/82 tay phải");
  assert.deepEqual([a.bpLeft, a.bpRight], [null, null]);

  const b = spoken("trán 36,5 à nhầm 36,2 lòng bàn tay");
  assert.deepEqual([b.forehead, b.palm], [null, null]);

  const c = spoken("trán 36,5 à nhầm 36,8, lòng bàn tay 36,2");
  assert.deepEqual([c.forehead?.display, c.forehead?.changed, c.forehead?.previous], ["36,8", true, "36,5"]);
  assert.equal(c.palm?.display, "36,2");

  // Cho phép "là", "ở" trước vị trí sau số sửa
  assert.deepEqual([spoken("huyết áp tay trái 128/82 à nhầm 138/82 ở tay phải").bpLeft, spoken("trán 36,5 à nhầm 36,2 là lòng bàn tay").forehead], [null, null]);
});

// 3. Chữ viết liền với số
test("vòng 2.3: chữ lạ dính liền trả null, 36°5/36°C5/36°rưỡi ra 36,5", () => {
  for (const s of ["trán 35li", "trán 36nốt", "trán 36mũi", "trán 36p", "trán 36h30", "trán 40microgam"]) {
    assert.equal(spoken(s).forehead, null, `không được nhận "${s}"`);
  }
  assert.equal(spoken("trán 36°5").forehead?.display, "36,5");
  assert.equal(spoken("trán 36°C5").forehead?.display, "36,5");
  assert.equal(spoken("trán 36°rưỡi").forehead?.display, "36,5");
});

// 4. Mất số khi máy tự chấm câu
test("vòng 2.4: nhớ mốc huyết áp qua dấu phẩy/chấm và nhận 'tay trái, huyết áp'", () => {
  const a = spoken("Đo huyết áp, tay trái 128/82, tay phải 130/84");
  assert.deepEqual([a.bpLeft?.display, a.bpRight?.display], ["128/82", "130/84"]);

  const b = spoken("Huyết áp. Tay trái 128/82. Tay phải 130/84.");
  assert.deepEqual([b.bpLeft?.display, b.bpRight?.display], ["128/82", "130/84"]);

  assert.equal(spoken("tay trái, huyết áp 128/82").bpLeft?.display, "128/82");
  const c = spoken("HA. Tay trái 125/80. Tay phải 122/78.");
  assert.deepEqual([c.bpLeft?.display, c.bpRight?.display], ["125/80", "122/78"]);
});

// 5. Số của người khác, số cũ mở rộng, số cũ đứng sau và lời dặn
test("vòng 2.5: số của người khác, số cũ mở rộng và lời dặn", () => {
  // Người khác
  assert.equal(spoken("mẹ bệnh nhân huyết áp tay trái 160/100").bpLeft, null);
  assert.equal(spoken("bố bệnh nhân huyết áp tay trái 150/90").bpLeft, null);
  assert.equal(spoken("ba bệnh nhân huyết áp tay trái 150/90").bpLeft, null);
  assert.equal(spoken("ba của bệnh nhân trán 38,5").forehead, null);
  assert.equal(spoken("vợ trán 38,5").forehead, null);
  assert.equal(spoken("chồng huyết áp tay trái 150/90").bpLeft, null);
  assert.equal(spoken("người nhà huyết áp tay trái 150/90").bpLeft, null);
  // "ba" là số 3 hoặc sau đó có "bệnh nhân"/"hôm nay" đứng lại làm chủ ngữ thì vẫn nhận
  assert.equal(spoken("sốt ba ngày, trán 38,2").forehead?.display, "38,2");
  assert.equal(spoken("mẹ bị tăng huyết áp, bệnh nhân huyết áp tay trái 128/82").bpLeft?.display, "128/82");
  assert.equal(spoken("bố bị cao huyết áp, hôm nay huyết áp tay trái 128/82").bpLeft?.display, "128/82");

  // Số cũ mở rộng & số cũ đứng ngay sau cùng vế
  for (const p of ["ở nhà", "tối qua", "đêm qua", "sáng qua", "chiều qua", "tuần rồi", "tháng rồi", "hồi trước", "lần khám trước"]) {
    assert.equal(spoken(`${p} huyết áp tay trái 145/90`).bpLeft, null, `phải bỏ với "${p}"`);
  }
  assert.equal(spoken("ở nhà huyết áp tay trái 150/90, hôm nay tay trái 128/82").bpLeft?.display, "128/82");
  assert.equal(spoken("tối qua trán 38,5, hiện tại trán 36,6").forehead?.display, "36,6");
  assert.equal(spoken("huyết áp tay trái 140/90 hôm qua").bpLeft, null);

  // Lời dặn / mục tiêu / "khi" ngay trước vị trí / "thì" ngay sau số
  assert.equal(spoken("mục tiêu huyết áp tay trái 120/80").bpLeft, null);
  assert.equal(spoken("khi trán 38,5 uống hạ sốt").forehead, null);
  assert.equal(spoken("khi huyết áp tay trái 180/110 đi viện").bpLeft, null);
  assert.equal(spoken("trán 38,5 thì uống hạ sốt").forehead, null);
  assert.equal(spoken("khi khám, trán 36,5").forehead?.display, "36,5");
});

// 6 & 7. Cách sửa lời khác, câu hỏi "phải không", và "đọc lại"/"nói lại" không kèm số mới
test("vòng 2.6 & 2.7: không phải/à không/sai rồi, phải không, đọc lại không kèm số mới", () => {
  // Vòng 3: "không phải" + số mơ hồ nên trả null; "à không" và "sai rồi" vẫn lấy số mới
  assert.equal(spoken("trán 36,5 không phải 36,8").forehead, null);
  assert.equal(spoken("trán 36,5 à không 36,8").forehead?.display, "36,8");
  assert.equal(spoken("trán 36,5 sai rồi 36,8").forehead?.display, "36,8");
  assert.equal(spoken("huyết áp tay trái 128/82 không phải 138/82").bpLeft, null);
  assert.equal(spoken("huyết áp tay trái 128/82 à không 138/82").bpLeft?.display, "138/82");
  assert.equal(spoken("huyết áp tay trái 128/82 sai rồi 138/82").bpLeft?.display, "138/82");

  assert.equal(spoken("trán 38,5 phải không").forehead, null);
  assert.equal(spoken("trán 36,5 không phải sốt").forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5, bác sĩ đọc lại cho đúng").forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5, đọc lại cho đúng").forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5, nói lại cho rõ").forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5 nhầm").forehead, null);
});

// 8. "lẻ"/"linh" thiếu chữ số sau phải trả null
test("vòng 2.8: 'lẻ'/'linh' không có chữ số phía sau trả null", () => {
  assert.equal(spoken("huyết áp tay trái một trăm lẻ trên bảy mươi").bpLeft, null);
  assert.equal(spoken("huyết áp tay trái một trăm linh trên bảy mươi").bpLeft, null);
  assert.equal(spoken("huyết áp tay trái một trăm lẻ không trên bảy mươi").bpLeft, null);
  assert.equal(spoken("huyết áp tay trái một trăm lẻ năm trên bảy mươi").bpLeft?.display, "105/70");
});

// Chống hỏng lại cho cả 17 dòng bảng lỗi vòng 1
test("chống hỏng lại: đủ 17 dòng bảng lỗi vòng 1 vẫn đúng", () => {
  assert.equal(spoken("huyết áp tay trái một trăm hai trên tám mươi").bpLeft?.display, "120/80");
  assert.equal(spoken("huyết áp tay trái một trăm ba lăm trên tám mươi lăm").bpLeft?.display, "135/85");
  assert.equal(spoken("huyết áp tay trái một trăm lẻ năm trên bảy mươi").bpLeft?.display, "105/70");
  assert.equal(spoken("trán ba mươi sáu hai").forehead?.display, "36,2");
  assert.equal(spoken("trán ba mươi sáu hai bàn chân lạnh").forehead, null);
  const c1 = spoken("trán 36,5 à nhầm 36,8");
  assert.deepEqual([c1.forehead?.display, c1.forehead?.changed, c1.forehead?.previous], ["36,8", true, "36,5"]);
  const c2 = spoken("huyết áp tay trái 128/82 nhầm 138/82");
  assert.deepEqual([c2.bpLeft?.display, c2.bpLeft?.changed], ["138/82", true]);
  const c3 = spoken("trán 36,5, à nhầm, lòng bàn tay 36,2");
  assert.deepEqual([c3.forehead, c3.palm?.display], [null, "36,2"]);
  const o1 = spoken("huyết áp tay trái 128/82. Lần trước huyết áp tay trái 140/90");
  assert.deepEqual([o1.bpLeft?.display, o1.bpLeft?.changed], ["128/82", false]);
  const o2 = spoken("lần trước huyết áp tay trái 140/90, hôm nay huyết áp tay trái 128/82");
  assert.deepEqual([o2.bpLeft?.display, o2.bpLeft?.changed], ["128/82", false]);
  assert.equal(spoken("hôm qua huyết áp tay trái 140/90").bpLeft, null);
  assert.equal(spoken("dặn nếu trán 38,5 thì uống hạ sốt").forehead, null);
  assert.equal(spoken("nếu huyết áp tay trái 180/110 thì đi viện").bpLeft, null);
  assert.equal(spoken("sẹo trán 35 mm; đau trán 36 tiếng; trán 40 phần trăm").forehead, null);
  assert.deepEqual([spoken("huyết áp tay trái tay phải 130 trên 84").bpLeft, spoken("huyết áp tay trái tay phải 130 trên 84").bpRight], [null, null]);
  assert.deepEqual([spoken("huyết áp tay trái và tay phải 130 trên 84").bpLeft, spoken("huyết áp tay trái và tay phải 130 trên 84").bpRight], [null, null]);
  const u = spoken("huyết áp tay trái 128/82mmHg; trán 36,5độ");
  assert.deepEqual([u.bpLeft?.display, u.forehead?.display], ["128/82", "36,5"]);
});
