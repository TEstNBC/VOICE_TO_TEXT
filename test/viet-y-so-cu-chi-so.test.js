// T52a: số đích / số cũ không thành số đo; PI có ngoặc; nhiệt "[..?]"; nhãn phụ lục; câu theo dõi chỉ số.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { maskOldValues } from "../lib/merge/viet-y-old-metric.js";
import { extractUncertainOcrItems } from "../lib/ocr/uncertain-markers.js";

const read = (text) => extractVietYClinicalData({ handwritingText: text }).boTuChuan;
// Gom mọi ô đang có số thành một object để so đúng giá trị
function shown(text) {
  const b = read(text);
  const all = {
    hr: b.hrGeneral, hrL: b.hrLeft, hrR: b.hrRight, spo2: b.spo2, glu: b.glucose?.value, phU: b.phUrine, phS: b.phSaliva,
    tran: b.thermals.forehead?.display, tay: b.thermals.palm?.display, chan: b.thermals.sole?.display,
  };
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value));
}

describe("T52a đường huyết và chỉ số: phải còn số", () => {
  const cases = [
    ["Đường huyết đích: 6,0 mmol/L\nGlucose huyết: 8,4 mmol/L", { glu: "8,4" }],
    ["Đường huyết đích: 6,0 mmol/L\n- Glucose huyết: 8,4 mmol/L (khi đói), lần trước 9,2", { glu: "8,4" }],
    ["Đường huyết lần trước: 9,2 mmol/L\nGlucose huyết: 8,4 mmol/L", { glu: "8,4" }],
    ["Glucose huyết: 8,4 mmol/L\nĐường huyết đích: 6,0 mmol/L", { glu: "8,4" }],
    ["Tiền sử tiểu đường, đường huyết: 8,4", { glu: "8,4" }],
    ["Mệt từ hôm qua, glucose 8,4 mmol/L", { glu: "8,4" }],
    ["Đường huyết chưa đạt đích: 8,4", { glu: "8,4" }],
    ["Đường huyết vượt đích: 8,4 mmol/L", { glu: "8,4" }],
    ["Đường huyết đích 6,0 mmol/L, hiện 8,4 mmol/L", { glu: "8,4" }],
    ["Đường huyết lần trước 9,2 mmol/L, hôm nay 8,4 mmol/L", { glu: "8,4" }],
    ["Từ hôm qua, đường huyết 8,4 mmol/L", { glu: "8,4" }],
    ["Đau đầu từ hôm qua đường huyết: 8,4 mmol/L", { glu: "8,4" }],
    ["Glucose: 8,4 mmol/L, lần trước: 9,2 mmol/L", { glu: "8,4" }],
    ["Đường huyết: 8,4 mmol/L, hôm qua mất ngủ", { glu: "8,4" }],
    ["Nhịp tim: 80, hôm qua mất ngủ", { hr: "80" }],
    ["Tiền sử tăng huyết áp, nhịp tim: 80", { hr: "80" }],
    ["Khó thở từ hôm qua, SpO2: 92%", { spo2: "92%" }],
    ["SpO2: 97%, lần trước SpO2: 92%", { spo2: "97%" }],
    ["SpO2 lần trước: 92%\nSpO2: 97%", { spo2: "97%" }],
    ["Nhịp tim: 80, lần trước nhịp tim 90", { hr: "80" }],
    ["pH nước tiểu đích: 6,5\npH nước tiểu: 6,0", { phU: "6,0" }],
    ["pH nước bọt: 6,4, ăn uống kém từ hôm qua", { phS: "6,4" }],
    ["Sốt từ hôm qua, trán: 38,2°C", { tran: "38,2°C" }],
    ["Nhiệt độ trán hôm qua: 38,2\nNhiệt độ trán: 36,8", { tran: "36,8°C" }],
    ["- Đầu: 36,6°C | Tay: 36,2°C | Chân: 35,9°C", { tran: "36,6°C", tay: "36,2°C", chan: "35,9°C" }],
  ];
  for (const [text, expected] of cases) test(JSON.stringify(text), () => assert.deepEqual(shown(text), expected));
});

describe("T52a đường huyết và chỉ số: phải trống", () => {
  const cases = [
    "Đường huyết đích: 6,0 mmol/L", "Glucose đích: 6,0 mmol/L", "Đường huyết đích khi đói: 6,0 mmol/L",
    "Đường huyết lần trước: 9,2", "Đường huyết lần trước: 9,2 mmol/L", "Đường huyết hôm qua: 11,2 mmol/L",
    "Lần trước đường huyết 9,2 mmol/L", "Đường huyết (lần trước): 9,2 mmol/L", "Đường huyết: 9,2 mmol/L (lần trước)",
    "Đường huyết: 9,2 mmol/L, hôm qua", "Đường huyết đích: 4,4 - 7,2 mmol/L", "Đường huyết: 4,4 - 7,2 mmol/L (đích)",
    "Đường huyết lần trước: 9,2 mmol/L, Cholesterol: 5,2 mmol/L",
    "Nhịp tim lần trước: 90", "Lần trước nhịp tim: 90", "Nhịp tim: 90 (lần trước)", "HR: 90, hôm qua", "Nhịp tim đích: 70",
    "SpO2 hôm qua: 92%", "Lần trước SpO2: 92%", "SpO2: 92% (đích)", "SpO2 mục tiêu: 95%",
    "Lần trước pH nước tiểu: 6,4", "pH nước bọt: 6,4 (lần trước)",
    "Nhiệt độ trán hôm qua: 38,2", "Lần trước trán: 38,2", "Trán: 38,2°C (lần trước)", "Lòng bàn chân: 35,9°C, hôm qua",
  ];
  for (const text of cases) test(JSON.stringify(text), () => assert.deepEqual(shown(text), {}));

  test("không có chữ số cũ thì văn bản giữ nguyên từng ký tự", () => {
    const text = "1. Chuẩn I\r\n- Tay trái: 120/80 | Nhịp tim: 82\r\nSpO2: 98%\r\nĐường huyết: 8,4 mmol/L (khi đói)";
    assert.equal(maskOldValues(text), text);
  });

  test("chuỗi lặp 20.000 ký tự không làm chậm", () => {
    const start = Date.now();
    for (const unit of ["Nhịp tim 1, ", "Đường huyết đích ", "lần trước ", "8,4 - ", "SpO2: 9 (", "(đích) 7 ", " "]) {
      maskOldValues(`SpO2 ${unit.repeat(Math.ceil(20000 / unit.length))}`);
      containsUnauthorisedDiagnosisOrRx(`theo dõi huyết áp${unit.repeat(Math.ceil(20000 / unit.length))}`);
    }
    assert.ok(Date.now() - start < 8000);
  });
});

describe("T52a PI có ngoặc ngắn ngay sau số", () => {
  const rows = (text) => read(text).piMeridians.map((m) => [m.left.display, m.right.display, m.prLeft, m.prRight]);
  const cases = [
    ["Cơ tim: PI Trái 3,45 (đích 4,0) / Phải 9,05", ["3,45", "9,05", "", ""]],
    ["Cơ tim: PI Trái 3,45 (lần trước 4,0) / Phải 9,05", ["3,45", "9,05", "", ""]],
    ["Cơ tim: PI Trái 3,45 (thấp) / Phải 9,05", ["3,45", "9,05", "", ""]],
    ["Cơ tim: PI Trái 3,45(thấp) / Phải 9,05(cao)", ["3,45", "9,05", "", ""]],
    ["Cơ tim: PI Trái 3,45 / Phải 9,05 (đích 8) | PR Trái 76 (lần trước 70) / Phải 74", ["3,45", "9,05", "76", "74"]],
    ["Cơ tim: PI Trái 3,45 (lần trước) / Phải 9,05", ["", "9,05", "", ""]],
  ];
  for (const [text, expected] of cases) test(text, () => assert.deepEqual(rows(text), [expected]));
});

describe("T52a nhiệt [..?] và nhãn phụ lục", () => {
  test("giữ [35,9?] ở lòng bàn chân, không gắn cờ trong / ngoài chuẩn", () => {
    const data = extractVietYClinicalData({ handwritingText: "- Đầu: (trống) | Tay: 36,25°C | Chân: [35,9?]" });
    assert.deepEqual(data.boTuChuan.thermals.sole, { value: null, display: "[35,9?]", status: "uncertain", note: "", ref: "35,70–36,00°C" });
    assert.equal(data.boTuChuan.thermals.forehead, null);
    assert.deepEqual(data.uncertainItems.map((item) => item.contextLabel), ["Chân"]);
    const draft = composeVietYDraft({ handwritingText: "- Chân: [35,9?]" });
    assert.match(typeof draft === "string" ? draft : draft.draft ?? JSON.stringify(draft), /Lòng bàn chân \(35,70–36,00°C\): \[35,9\?\]/);
  });

  test("nhãn lấy gần dấu nhất trong cùng ô", () => {
    const labels = (text) => extractUncertainOcrItems(text).map((item) => item.contextLabel);
    assert.deepEqual(labels("Nhịp tim: 80, SpO2: [98?]"), ["SpO2"]);
    assert.deepEqual(labels("- Đầu: 36,6°C | Chân: [35,9?]"), ["Chân"]);
    assert.deepEqual(labels("Cơ tim | [3,45?] | 9,0"), ["Cơ tim"]);
    assert.deepEqual(labels("Cơ tim: PI Trái: 3,45 / Phải: [9,0?]"), ["Cơ tim"]);
  });

  test("tên chỉ số chung thì ghép thêm tay / kinh đứng trước", () => {
    const labels = (text) => extractUncertainOcrItems(text).map((item) => item.contextLabel);
    assert.deepEqual(labels("- Tay phải: 112/72 | Nhịp tim: [84?]"), ["Tay phải · Nhịp tim"]);
    assert.deepEqual(labels("Tay trái: 115/74 | Nhịp tim: 82 | Tay phải: 112/72 | Nhịp tim: [84?]"), ["Tay phải · Nhịp tim"]);
    assert.deepEqual(labels("Cơ tim: PI Trái 3,4 / Phải 9 | PR Trái: [76?]"), ["Cơ tim · PR Trái"]);
    assert.deepEqual(labels("Tay trái: 115/74 | SpO2: [98?]"), ["SpO2"]);
    assert.deepEqual(labels("Tay phải: [112/72?]"), ["Tay phải"]);
  });
});

describe("T52a câu theo dõi chỉ số", () => {
  const allowed = [
    "theo dõi huyết áp và đường huyết", "Theo dõi đường huyết.", "kiểm tra nhịp tim, SpO2 và cân nặng",
    "đo lại nhiệt độ", "theo dõi huyết áp, kiểm tra đường huyết", "- Theo dõi mạch và nhịp thở",
  ];
  const blocked = [
    "theo dõi huyết áp, uống amlodipin 5mg", "theo dõi huyết áp và uống thuốc", "theo dõi tăng huyết áp", "theo dõi đái tháo đường",
    "theo dõi huyết áp và đái tháo đường", "theo dõi: tăng huyết áp", "theo dõi viêm phổi", "theo dõi suy tim",
    "theo dõi huyết áp, dùng metformin", "theo dõi đường huyết và tiêm insulin", "theo dõi huyết áp 5mg",
    "theo dõi huyết áp và đường huyết, nghi đái tháo đường", "theo dõi huyết áp và kê đơn", "theo dõi đột quỵ",
    "theo dõi nhồi máu cơ tim", "theo dõi huyết áp cao", "theo dõi hạ đường huyết", "theo dõi huyết áp và điều trị",
    "theo dõi huyết áp và đường huyết và amlodipin", "kiểm tra đường huyết, chẩn đoán đái tháo đường",
    "theo dõi cân nặng, uống 2 viên/ngày", "theo dõi nhịp tim, nên dùng thuốc chẹn beta", "theo dõi huyết áp. Uống amlodipin 5mg",
    "theo dõi huyết áp\nkê amlodipin 5mg", "theo dõi lao",
  ];
  for (const text of allowed) test(`cho qua: ${text}`, () => assert.equal(containsUnauthorisedDiagnosisOrRx(text), false));
  for (const text of blocked) test(`vẫn chặn: ${JSON.stringify(text)}`, () => assert.equal(containsUnauthorisedDiagnosisOrRx(text), true));

  test("Ưu tiên xử lý giữ nguyên câu theo dõi", () => {
    assert.equal(extractVietYClinicalData({ handwritingText: "Ưu tiên xử lý: theo dõi huyết áp và đường huyết" }).riskPriority.text, "theo dõi huyết áp và đường huyết");
  });
});
