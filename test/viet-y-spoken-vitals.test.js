// Test T130: lấy đề xuất nhiệt độ và huyết áp từ lời bác sĩ nói
import assert from "node:assert/strict";
import test from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { extractSpokenVitals as x } from "../lib/merge/viet-y-spoken-vitals.js";

const disp = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v?.display ?? null]));

test("nhận nhiệt độ ba vị trí với các cách nói", () => {
  assert.equal(x("Trán 36,5").forehead.display, "36,5");
  assert.equal(x("lòng bàn tay 36 độ 2").palm.display, "36,2");
  assert.equal(x("lòng bàn chân ba mươi lăm độ bảy").sole.display, "35,7");
  assert.equal(x("nhiệt độ trán ba mươi sáu độ rưỡi").forehead.display, "36,5");
  assert.equal(x("trán 36.6 độ C").forehead.display, "36,6");
});

test("nhận huyết áp hai tay", () => {
  const r = x("Huyết áp tay trái 128 trên 82, huyết áp tay phải 120/80.");
  assert.deepEqual([r.bpLeft.display, r.bpRight.display], ["128/82", "120/80"]);
  assert.equal(x("tay phải huyết áp một trăm hai mươi tám trên tám mươi hai").bpRight.display, "128/82");
});

test("không có vị trí đo thì không nhận", () => {
  assert.deepEqual(disp(x("nhiệt độ 36,5, huyết áp 128 trên 82")), { forehead: null, palm: null, sole: null, bpLeft: null, bpRight: null });
});

test("nói lại thì lấy số sau và báo đã đổi", () => {
  const r = x("trán 36,5. À nhầm, trán 36,8");
  assert.equal(r.forehead.display, "36,8");
  assert.equal(r.forehead.changed, true);
  assert.equal(r.forehead.previous, "36,5");
  assert.equal(x("trán 36,5, trán 36,5").forehead.changed, false);
});

test("không bắt nhầm tuổi, ngày, liều thuốc, nhịp tim", () => {
  const text = "Bệnh nhân nữ 36 tuổi, sốt 3 ngày, uống paracetamol 500 mg, nhịp tim 80, SpO2 98, tay trái tê 2 ngày, trán nóng 3 ngày, lòng bàn tay 37 tuổi, trán 500 mg";
  assert.deepEqual(disp(x(text)), { forehead: null, palm: null, sole: null, bpLeft: null, bpRight: null });
  assert.equal(x("huyết áp tay trái 40 trên 90").bpLeft, null);
});

test("extractVietYClinicalData trả spokenVitals và không ghi vào boTuChuan", () => {
  const r = extractVietYClinicalData({ speechText: "trán 36,5 huyết áp tay trái 128 trên 82" });
  assert.equal(r.spokenVitals.forehead.display, "36,5");
  assert.equal(r.spokenVitals.bpLeft.display, "128/82");
  assert.equal(r.boTuChuan.thermals.forehead, null);
});

test("dấu phẩy là ranh giới: không lấy số lẻ của vế sau", () => {
  assert.equal(x("lòng bàn tay 36 độ, năm nay 40 tuổi").palm.display, "36");
  assert.equal(x("lòng bàn tay 36 độ, hai bàn chân lạnh").palm.display, "36");
  assert.equal(x("trán 36 độ, ba mẹ con đi khám").forehead.display, "36");
  assert.equal(x("trán 37 độ, một hôm").forehead.display, "37");
  assert.equal(x("huyết áp tay trái 128 trên 82, năm ngày nay").bpLeft.display, "128/82");
  assert.equal(x("trán 36,5, năm ngày nay sốt").forehead.display, "36,5");
  assert.equal(x("trán, nhịp tim 80").forehead, null);
});

test("nói lại lòng bàn tay, lòng bàn chân thì báo đã đổi", () => {
  const r = x("lòng bàn tay 36,2. Nhầm, lòng bàn tay 36,4. Lòng bàn chân 35,8. Lòng bàn chân 35,9");
  assert.deepEqual([r.palm.display, r.palm.changed, r.palm.previous], ["36,4", true, "36,2"]);
  assert.deepEqual([r.sole.display, r.sole.changed, r.sole.previous], ["35,9", true, "35,8"]);
  const both = x("lòng bàn tay trái 36,5 lòng bàn tay phải 36,1");
  assert.equal(both.palm.changed, true);
});

test("số lẻ nói bằng chữ: hai lăm là 36,25, không cắt còn 36,2", () => {
  assert.equal(x("trán 36 độ hai lăm").forehead.display, "36,25");
  assert.equal(x("trán ba mươi sáu độ hai").forehead.display, "36,2");
  assert.equal(x("trán 36 độ hai bàn chân lạnh").forehead, null);
  assert.equal(x("trán 36 độ hai lăm bảy").forehead, null);
});

test("hai tay trong cùng một câu, °C, nhãn HA T và bên trái", () => {
  const r = x("huyết áp tay phải 131/84 tay trái 128/82");
  assert.deepEqual([r.bpLeft.display, r.bpRight.display], ["128/82", "131/84"]);
  assert.equal(x("trán 36,5°C").forehead.display, "36,5");
  assert.equal(x("HA T 128/82").bpLeft.display, "128/82");
  assert.equal(x("huyết áp bên phải 128 trên 82").bpRight.display, "128/82");
  assert.equal(x("huyết áp tay trái một trăm lẻ năm trên bảy mươi").bpLeft.display, "105/70");
});

test("ngưỡng biên", () => {
  assert.equal(x("trán 34").forehead.display, "34");
  assert.equal(x("trán 42").forehead.display, "42");
  assert.equal(x("trán 33,9").forehead, null);
  assert.equal(x("trán 42,1").forehead, null);
  assert.equal(x("huyết áp tay trái 70/30").bpLeft.display, "70/30");
  assert.equal(x("huyết áp tay trái 80/80").bpLeft, null);
  assert.equal(x("huyết áp tay trái 69/30").bpLeft, null);
});

test("số cũ ('lần trước') không thành đề xuất, và bản cũ của bộ đọc không đổi", () => {
  const r = extractVietYClinicalData({ speechText: "Lần trước trán 37,5. Hôm nay lòng bàn tay 36,2" });
  assert.equal(r.spokenVitals.forehead, null);
  assert.equal(r.spokenVitals.palm.display, "36,2");
  const hw = "Huyết áp T: 130/85 P: 125/80. Nhịp tim T: 70 P: 72. SpO2 98%. Trán 36,5";
  const a = extractVietYClinicalData({ handwritingText: hw });
  assert.equal(a.boTuChuan.bpLeft, "130/85");
  assert.equal(a.boTuChuan.thermals.forehead.display, "36,5°C");
  assert.equal(a.spokenVitals.forehead, null);
});
