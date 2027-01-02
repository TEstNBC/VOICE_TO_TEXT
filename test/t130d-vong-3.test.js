// Test T130 vòng 3 (vòng cuối): số trước tay sau, "không phải" + số, hậu kiểm số sửa, số cũ kẹp giữa,
// câu thường gặp bị mất số, "nhầm" qua từ đệm lạ và "lẻ"/"linh" sai phía sau (dữ liệu giả)
import assert from "node:assert/strict";
import test from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { extractSpokenVitals } from "../lib/merge/viet-y-spoken-vitals.js";

const spoken = (speechText) => extractVietYClinicalData({ speechText }).spokenVitals;

// 1. Số nói trước, tên tay nói sau -> trả null cả hai tay; mốc có phẩy trước tay vẫn đọc đủ
test("vòng 3.1: số huyết áp nói trước tên tay không được nhầm tay", () => {
  const nullCases = [
    "Huyết áp 128/82 tay trái, 130/84 tay phải",
    "Huyết áp: 128/82 tay trái. 130/84 tay phải.",
    "Đo huyết áp 128/82 ở tay trái, 130/84 ở tay phải",
    "huyết áp 128/82 bên trái, 130/84 bên phải",
    "huyết áp 128/82 tay phải, 130/84 tay trái",
    "huyết áp một trăm hai tám trên tám hai tay trái, một trăm ba mươi trên tám tư tay phải",
  ];
  for (const s of nullCases) {
    const r = spoken(s);
    assert.deepEqual([r.bpLeft, r.bpRight], [null, null], `phải null cả hai tay với: "${s}"`);
  }

  const ok = spoken("Đo huyết áp, tay trái 128/82, tay phải 130/84");
  assert.deepEqual([ok.bpLeft?.display, ok.bpRight?.display], ["128/82", "130/84"]);
});

// 2. "không phải" + số -> mơ hồ trả null; "à không"/"sai rồi" vẫn lấy số mới; "không phải sốt" giữ nguyên
test("vòng 3.2: 'không phải' + số trả null, 'à không'/'sai rồi' lấy số mới, 'không phải sốt' giữ nguyên", () => {
  assert.equal(spoken("trán 36,5, không phải 38,5").forehead, null);
  assert.equal(spoken("huyết áp tay trái 128/82, không phải 140/90 như lần trước").bpLeft, null);
  assert.equal(spoken("trán 36,5 à không 36,8").forehead?.display, "36,8");
  assert.equal(spoken("trán 36,5 sai rồi 36,8").forehead?.display, "36,8");
  assert.equal(spoken("trán 36,5 không phải sốt").forehead?.display, "36,5");
});

// 3. Số sửa lại cũng phải qua kiểm sau số (isPostNumberInvalid) ở mọi nhánh
test("vòng 3.3: số sửa lại không hợp lệ sau số trả null", () => {
  assert.equal(spoken("trán 36,5 à nhầm 38,5 hôm qua").forehead, null);
  assert.equal(extractSpokenVitals("trán 36,5 à nhầm 38,5 hôm qua").forehead, null);
  assert.equal(spoken("huyết áp tay trái 128/82 à nhầm 138/82 hôm qua").bpLeft, null);
  assert.equal(spoken("trán 36,5 à nhầm 38,5 thì uống hạ sốt").forehead, null);
  assert.equal(spoken("trán 36,5 nhầm 36,8 phải không").forehead, null);
  assert.equal(spoken("trán 36,5 à nhầm trán 38,5 thì uống hạ sốt").forehead, null);
});

// 4. Cụm số cũ kẹp giữa hai số, không có dấu phẩy: bỏ số cũ đứng trước
test("vòng 3.4: cụm số cũ kẹp giữa hai số không dấu phẩy không được lấy số trước", () => {
  const t = spoken("trán 38,5 tối qua trán 36,5 hôm nay");
  assert.ok(t.forehead === null || t.forehead.display === "36,5", `không được ra 38,5, nhận: ${t.forehead?.display}`);

  const bp = spoken("huyết áp tay trái 150/90 hôm qua tay trái 128/82 hôm nay");
  assert.ok(bp.bpLeft === null || bp.bpLeft.display === "128/82", `không được ra 150/90, nhận: ${bp.bpLeft?.display}`);
});

// 5. Câu thường gặp bị mất số phải đọc lại được (và các ca người nhà thực sự vẫn phải null)
test("vòng 3.5a: thời gian bệnh có số trước 'tháng rồi'/'tuần rồi' vẫn đọc số đo", () => {
  assert.equal(spoken("đau đầu hai tháng rồi, huyết áp tay trái 128/82").bpLeft?.display, "128/82");
  assert.equal(spoken("mất ngủ ba tuần rồi, trán 36,5").forehead?.display, "36,5");
  assert.equal(spoken("đau 3 tháng rồi, trán 36,5").forehead?.display, "36,5");
});

test("vòng 3.5b: người nhà chỉ đi cùng vẫn đọc số, người nhà đứng sát vị trí đo vẫn null", () => {
  assert.equal(spoken("mẹ đưa cháu đến khám, trán 38,2").forehead?.display, "38,2");
  const family = spoken("bệnh nhân được người nhà đưa đến, huyết áp tay trái 128/82, tay phải 130/84");
  assert.deepEqual([family.bpLeft?.display, family.bpRight?.display], ["128/82", "130/84"]);
  assert.equal(spoken("bệnh nhân đi cùng vợ, trán 36,5").forehead?.display, "36,5");
  assert.equal(spoken("bệnh nhân đã có chồng, huyết áp tay trái 128/82").bpLeft?.display, "128/82");

  // Vẫn phải null khi từ chỉ người nhà đứng liền trước vị trí đo (qua từ đệm)
  assert.equal(spoken("mẹ bệnh nhân huyết áp tay trái 160/100").bpLeft, null);
  assert.equal(spoken("vợ đo huyết áp tay trái 150/90").bpLeft, null);
  assert.equal(spoken("mẹ hôm nay huyết áp tay trái 160/100").bpLeft, null);
});

test("vòng 3.5c-f: 'ba' là số, 'Tay trái. Huyết áp', 'thì' trước vị trí khác, đơn vị C/oC", () => {
  assert.equal(spoken("ngày thứ ba của bệnh, trán 36,5").forehead?.display, "36,5");
  assert.equal(spoken("Tay trái. Huyết áp 128/82.").bpLeft?.display, "128/82");

  const both = spoken("huyết áp tay trái 128/82 thì tay phải 130/84");
  assert.deepEqual([both.bpLeft?.display, both.bpRight?.display], ["128/82", "130/84"]);

  assert.equal(spoken("trán 36,5C").forehead?.display, "36,5");
  assert.equal(spoken("trán 36,5oC").forehead?.display, "36,5");
});

// 6. "nhầm" kèm số cùng loại qua từ đệm lạ (<= 3 từ, không số/vị trí khác) -> trả null; chỉ số khác chen giữa vẫn giữ số đầu
test("vòng 3.6: 'nhầm' qua từ đệm lạ trả null, chỉ số khác chen giữa vẫn giữ số cũ", () => {
  assert.equal(spoken("trán 36,5 dạ nhầm 36,8").forehead, null);
  const keep = spoken("trán 36,5, nách 37 à nhầm 37,5");
  assert.deepEqual([keep.forehead?.display, keep.forehead?.changed], ["36,5", false]);
});

// Thêm ca đọc sai sau "lẻ"/"linh" ở số tâm trương
test("vòng 3 thêm: '160 trên một trăm lẻ mười' và '160 trên một trăm linh' trả null", () => {
  assert.equal(spoken("huyết áp tay trái 160 trên một trăm lẻ mười").bpLeft, null);
  assert.equal(spoken("huyết áp tay trái 160 trên một trăm linh").bpLeft, null);
});
