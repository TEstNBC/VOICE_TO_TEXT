// Test T130 vòng sửa: số đo nghe từ lời nói không được đọc nhầm (dữ liệu giả)
import assert from "node:assert/strict";
import test from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { extractSpokenVitals } from "../lib/merge/viet-y-spoken-vitals.js";

const spoken = (speechText) => extractVietYClinicalData({ speechText }).spokenVitals;

// 1. Mọi dòng của bảng lỗi gọi qua extractVietYClinicalData
test("bảng lỗi 1: số bằng chữ 'một trăm hai', 'một trăm ba lăm', giữ 'một trăm lẻ năm'", () => {
  assert.equal(spoken("huyết áp tay trái một trăm hai trên tám mươi").bpLeft?.display, "120/80");
  assert.equal(spoken("huyết áp tay trái một trăm ba lăm trên tám mươi lăm").bpLeft?.display, "135/85");
  assert.equal(spoken("huyết áp tay trái một trăm lẻ năm trên bảy mươi").bpLeft?.display, "105/70");
});

test("bảng lỗi 2: phần lẻ nhiệt độ không có chữ 'độ'", () => {
  assert.equal(spoken("trán ba mươi sáu hai").forehead?.display, "36,2");
  assert.equal(spoken("trán ba mươi sáu hai bàn chân lạnh").forehead, null);
});

test("bảng lỗi 3: nói lại đổi số không lặp vị trí hoặc đổi sang vị trí khác", () => {
  const t = spoken("trán 36,5 à nhầm 36,8");
  assert.deepEqual([t.forehead?.display, t.forehead?.changed, t.forehead?.previous], ["36,8", true, "36,5"]);

  const bp = spoken("huyết áp tay trái 128/82 nhầm 138/82");
  assert.deepEqual([bp.bpLeft?.display, bp.bpLeft?.changed, bp.bpLeft?.previous], ["138/82", true, "128/82"]);

  const sw = spoken("trán 36,5, à nhầm, lòng bàn tay 36,2");
  assert.equal(sw.forehead, null);
  assert.deepEqual([sw.palm?.display, sw.palm?.changed], ["36,2", false]);
});

test("bảng lỗi 4: số cũ (lần trước, hôm qua) không đè số mới và không báo đã đổi", () => {
  const a = spoken("huyết áp tay trái 128/82. Lần trước huyết áp tay trái 140/90");
  assert.deepEqual([a.bpLeft?.display, a.bpLeft?.changed, a.bpLeft?.previous], ["128/82", false, ""]);

  const b = spoken("lần trước huyết áp tay trái 140/90, hôm nay huyết áp tay trái 128/82");
  assert.deepEqual([b.bpLeft?.display, b.bpLeft?.changed, b.bpLeft?.previous], ["128/82", false, ""]);

  assert.equal(spoken("hôm qua huyết áp tay trái 140/90").bpLeft, null);
});

test("bảng lỗi 5: câu điều kiện và lời dặn không nhận số", () => {
  assert.equal(spoken("dặn nếu trán 38,5 thì uống hạ sốt").forehead, null);
  assert.equal(spoken("nếu huyết áp tay trái 180/110 thì đi viện").bpLeft, null);
});

test("bảng lỗi 6: đơn vị khác bị loại ở nhiệt độ, huyết áp vẫn nhận mmHg/milimét thủy ngân", () => {
  assert.equal(spoken("sẹo trán 35 mm; đau trán 36 tiếng; trán 40 phần trăm").forehead, null);
  assert.equal(spoken("trán 35 cm; trán 35 milimét; trán 36 giây; trán 40%").forehead, null);
  assert.equal(spoken("huyết áp tay trái 128/82 mmHg").bpLeft?.display, "128/82");
  assert.equal(spoken("huyết áp tay trái 128/82 mm Hg").bpLeft?.display, "128/82");
  assert.equal(spoken("huyết áp tay trái 128/82 milimét thủy ngân").bpLeft?.display, "128/82");
});

test("bảng lỗi 7: hai tay nói liền nhau không gán cho tay nào", () => {
  const a = spoken("huyết áp tay trái tay phải 130 trên 84");
  assert.deepEqual([a.bpLeft, a.bpRight], [null, null]);

  const b = spoken("huyết áp tay trái và tay phải 130 trên 84");
  assert.deepEqual([b.bpLeft, b.bpRight], [null, null]);

  const c = spoken("huyết áp tay trái với tay phải 130/84");
  assert.deepEqual([c.bpLeft, c.bpRight], [null, null]);

  const d = spoken("huyết áp tay trái, tay phải 130/84");
  assert.deepEqual([d.bpLeft, d.bpRight], [null, null]);

  const e = spoken("huyết áp tay trái chưa đo, tay phải 128/82");
  assert.equal(e.bpLeft, null);
  assert.equal(e.bpRight?.display, "128/82");
});

test("bảng lỗi 8: đơn vị viết liền với số vẫn đọc đúng", () => {
  const r = spoken("huyết áp tay trái 128/82mmHg; trán 36,5độ");
  assert.equal(r.bpLeft?.display, "128/82");
  assert.equal(r.forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5°C").forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5độC").forehead?.display, "36,5");
});

// 2. Câu đúng không bị bỏ nhầm + các biến thể ngữ cảnh
test("câu đúng không bị bỏ nhầm", () => {
  assert.equal(spoken("uống nhầm thuốc, trán 36,5").forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5 bệnh nhân uống nhầm thuốc").forehead?.display, "36,5");
  assert.equal(spoken("nếu mệt thì nghỉ. Trán 36,5").forehead?.display, "36,5");
  const bp = spoken("huyết áp tay trái 128 trên 82, tay phải 130 trên 84");
  assert.deepEqual([bp.bpLeft?.display, bp.bpRight?.display], ["128/82", "130/84"]);
  assert.equal(spoken("trán 36 độ rưỡi").forehead?.display, "36,5");
  assert.equal(spoken("lòng bàn tay 36 độ 2").palm?.display, "36,2");
});

test("ngữ cảnh số cũ, điều kiện và nói lại mở rộng", () => {
  // Số cũ ở trước hoặc giữa vị trí đo và số; từ hiện tại đứng sau thì nhận lại
  assert.equal(spoken("huyết áp tay trái lần trước 140/90").bpLeft, null);
  assert.equal(spoken("tuần trước huyết áp tay trái 140/90").bpLeft, null);
  assert.equal(spoken("tháng trước huyết áp tay trái 140/90, bây giờ tay trái 125/80").bpLeft?.display, "125/80");
  assert.equal(spoken("đợt trước trán 38,5, hiện tại trán 36,6").forehead?.display, "36,6");
  assert.equal(spoken("năm ngoái huyết áp tay trái 150/95, lúc này huyết áp tay trái 120/80").bpLeft?.display, "120/80");
  assert.equal(spoken("hôm trước huyết áp tay trái 140/90").bpLeft, null);
  assert.equal(spoken("hôm kia huyết áp tay trái 140/90").bpLeft, null);
  assert.equal(spoken("trước đây huyết áp tay trái 140/90, nay huyết áp tay trái 122/78").bpLeft?.display, "122/78");

  // Điều kiện: dấu phẩy không ngắt hiệu lực
  assert.equal(spoken("khi nào mệt, trán 38,5 thì uống thuốc").forehead, null);
  assert.equal(spoken("hễ huyết áp tay trái 170/100 thì nằm nghỉ").bpLeft, null);
  assert.equal(spoken("lỡ trán 39 độ thì gọi bác sĩ").forehead, null);
  assert.equal(spoken("dặn ở nhà, trán 38,5 thì lau mát").forehead, null);

  // Nói lại với nhiều cụm và trường hợp không có số mới / đổi bên tay
  assert.equal(spoken("trán 36,5 xin lỗi đọc nhầm 36,9").forehead?.display, "36,9");
  assert.equal(spoken("trán 36,5 ờ nói lại 37,0").forehead?.display, "37");
  assert.equal(spoken("huyết áp tay trái 128/82 đính chính 132/84").bpLeft?.display, "132/84");
  assert.equal(spoken("trán 36,5 à nhầm chưa đo").forehead, null);
  const armSw = spoken("huyết áp tay trái 128/82, à nhầm, tay phải 128/82");
  assert.equal(armSw.bpLeft, null);
  assert.equal(armSw.bpRight?.display, "128/82");
});

// 3. Nói lại hai lần liên tiếp lấy số cuối, previous là số ngay trước đó
test("nói lại hai lần liên tiếp lấy số cuối và previous là số ngay trước", () => {
  const t = spoken("trán 36,5 à nhầm 36,8 sửa lại 37,1");
  assert.deepEqual([t.forehead?.display, t.forehead?.changed, t.forehead?.previous], ["37,1", true, "36,8"]);

  const bp = spoken("huyết áp tay trái 128/82 nhầm 130/82 nói lại 132/84");
  assert.deepEqual([bp.bpLeft?.display, bp.bpLeft?.changed, bp.bpLeft?.previous], ["132/84", true, "130/82"]);
});

// 4. Số bằng chữ: 100, 105, 110, 115, 120, 125, 128, 130, 135, 140 với mọi cách đọc thường gặp
test("số bằng chữ 100..140 với mọi cách đọc thường gặp", () => {
  const cases = [
    ["một trăm", 100], ["trăm", 100],
    ["một trăm lẻ năm", 105], ["một trăm linh năm", 105], ["trăm lẻ năm", 105],
    ["một trăm mười", 110], ["một trăm mốt", 110], ["trăm mốt", 110],
    ["một trăm mười lăm", 115], ["một trăm mười năm", 115], ["một trăm một lăm", 115],
    ["một trăm hai mươi", 120], ["một trăm hai", 120], ["trăm hai", 120],
    ["một trăm hai mươi lăm", 125], ["một trăm hai lăm", 125], ["một trăm hai năm", 125],
    ["một trăm hai mươi tám", 128], ["một trăm hai tám", 128],
    ["một trăm ba mươi", 130], ["một trăm ba", 130], ["trăm ba", 130],
    ["một trăm ba mươi lăm", 135], ["một trăm ba lăm", 135], ["một trăm ba năm", 135],
    ["một trăm bốn mươi", 140], ["một trăm bốn", 140], ["một trăm tư", 140], ["trăm tư", 140],
  ];
  for (const [words, expected] of cases) {
    const r = spoken(`huyết áp tay trái ${words} trên bảy mươi`);
    assert.equal(r.bpLeft?.display, `${expected}/70`, `sai với cách đọc "${words}"`);
  }
});

// 5. Câu dài 20.000 từ chạy xong dưới 2 giây
test("câu dài 20.000 từ chạy xong dưới 2 giây", () => {
  const chunk = "bệnh nhân ăn ngủ bình thường không đau đầu không chóng mặt. ";
  const longText = `${chunk.repeat(1700)}trán 36,6. huyết áp tay trái 125/80.`;
  assert.ok(longText.split(/\s+/).length >= 20000);
  const t0 = performance.now();
  const r = extractSpokenVitals(longText);
  const elapsed = performance.now() - t0;
  assert.equal(r.forehead?.display, "36,6");
  assert.equal(r.bpLeft?.display, "125/80");
  assert.ok(elapsed < 2000, `quá chậm: ${elapsed.toFixed(1)}ms`);
});
