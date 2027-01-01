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
