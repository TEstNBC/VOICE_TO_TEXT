// Kiểm thử bổ sung T30 cho phiếu Bộ tứ chuẩn KCB Việt Y (các ca chưa phủ trong test/viet-y-phieu-parser.test.js):
// hồi quy an toàn số tham chiếu WHO, thuộc tính display, composeVietYDraft CA-001 theo từng mục, định dạng cũ, ca biên và quét tĩnh 2 file.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SAMPLE_CASE_SOURCES } from "../lib/sample-case-sources.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Nguyên văn phiếu mẫu giả từ docs/giao-viec/t30-doc-phieu-bo-tu-chuan.md
const PHIEU = `[BỘ TỨ CHUẨN KCB VIỆT Y]
1. Chuẩn I - Huyết áp & Nhịp tim (Tham chiếu WHO Nữ 40-49: 126/78, mạch 70-75)
- Tay trái: 115/74 mmHg | Nhịp tim: 82 lần/phút
- Tay phải: 112/72 mmHg | Nhịp tim: 84 lần/phút
- SpO2: 98%
2. Chuẩn II - Nội môi
- Glucose huyết: 6.4 mmol/L (Tham chiếu: 6 - 8 mmol/L)
- pH nước tiểu: 6.8 | pH nước bọt: 6.9 (Tham chiếu: 7.00 - 7.45)
3. Chuẩn III - Nhiệt độ dòng nhiệt
- Đầu: 36.4°C | Tay: 36.1°C | Bụng: 36.6°C | Chân: 35.9°C
- Ghi chú: Đầu mát, lòng bàn tay ấm, bụng hơi nóng
4. Chuẩn IV - Chỉ số lưu lượng thẩm thấu máu (PI) & PR
- Tay:
  * Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8 | PR Trái 82 / Phải 82
  * Tâm bào (Ngón giữa): PI Trái 5.4 / Phải 5.7 | PR Trái 84 / Phải 83
  * Đại tràng (Ngón trỏ): PI Trái 4.9 / Phải 5.1 | PR Trái 82 / Phải 84
- Chân:
  * Can tỳ (Ngón cái): PI Trái 5.1 / Phải 5.4 | PR Trái 81 / Phải 83
  * Dạ dày (Ngón kế cái): PI Trái 4.2 / Phải 4.0 | PR Trái 82 / Phải 82
  * Thận (Ngón giữa): PI Trái 3.5 / Phải 3.7 | PR Trái 83 / Phải 83
5. Tóm lược bệnh chứng
- Mạch: Phù hoạt sác nhẹ
- Triệu chứng: Đầy bụng khó tiêu, ngủ chưa sâu giấc, mỏi vai gáy
- Ưu tiên xử lý: Điều hòa tiêu hóa (dạ dày), ổn định huyết áp, cải thiện giấc ngủ và tập thở`;

describe("T30 — Bổ sung kiểm thử phiếu Bộ tứ chuẩn KCB Việt Y", () => {
  test("Ca 2: Hồi quy an toàn — số tham chiếu WHO (126/78, 70-75) không bao giờ thành kết quả đo", () => {
    const full = extractVietYClinicalData({ handwritingText: PHIEU }).boTuChuan;
    for (const field of [full.bpLeft, full.bpRight, full.bpGeneral, full.hrLeft, full.hrRight, full.hrGeneral]) {
      assert.equal(field.includes("126/78"), false, `Lọt số tham chiếu huyết áp 126/78 vào "${field}"`);
      assert.equal(field.includes("70-75"), false, `Lọt khoảng mạch tham chiếu 70-75 vào "${field}"`);
    }

    // Biến thể chỉ có dòng tiêu đề tham chiếu WHO và không có dòng số đo thực tế
    const headerOnlyVariants = [
      "1. Chuẩn I - Huyết áp & Nhịp tim (Tham chiếu WHO Nữ 40-49: 126/78, mạch 70-75)",
      "[BỘ TỨ CHUẨN KCB VIỆT Y]\n1. Chuẩn I - Huyết áp & Nhịp tim (Tham chiếu WHO Nữ 40-49: 126/78, mạch 70-75)\n2. Chuẩn II - Nội môi",
    ];
    for (const handwritingText of headerOnlyVariants) {
      const bt = extractVietYClinicalData({ handwritingText }).boTuChuan;
      assert.equal(bt.bpLeft, "");
      assert.equal(bt.bpRight, "");
      assert.equal(bt.bpGeneral, "");
      assert.equal(bt.hrLeft, "");
      assert.equal(bt.hrRight, "");
      assert.equal(bt.hrGeneral, "");
    }
  });

  test("Ca 3–5 (bổ sung display): Glucose context sạch Tham chiếu, display nhiệt 3 vùng và display PI 6 kinh", () => {
    const bt = extractVietYClinicalData({ handwritingText: PHIEU }).boTuChuan;
    assert.equal(bt.glucose.context.includes("Tham chiếu"), false);

    assert.deepEqual(Object.keys(bt.thermals), ["forehead", "palm", "sole"]);
    assert.equal(bt.thermals.forehead.display, "36.4°C");
    assert.equal(bt.thermals.forehead.status, "low");
    assert.equal(bt.thermals.palm.display, "36.1°C");
    assert.equal(bt.thermals.palm.status, "normal");
    assert.equal(bt.thermals.sole.display, "35.9°C");
    assert.equal(bt.thermals.sole.status, "normal");

    const piByKey = new Map(bt.piMeridians.map((m) => [m.key, m]));
    assert.equal(piByKey.size, 6);
    assert.equal(piByKey.has("coTim"), false);
    assert.equal(piByKey.has("mat"), false);
    assert.equal(piByKey.get("phoi").left.display, "6.2");
    assert.equal(piByKey.get("phoi").right.display, "5.8");
    assert.equal(piByKey.get("phoi").prLeft, "82");
    assert.equal(piByKey.get("than").left.display, "3.5");
  });

  test("Ca 7: composeVietYDraft với caseRecord { id: 'CA-001' } khớp đúng nội dung từng mục 4(a)–4(e) và mục 5", () => {
    const draft = composeVietYDraft({ caseRecord: { id: "CA-001" }, handwritingText: PHIEU });
    const sliceBetween = (from, to) => draft.slice(draft.indexOf(from), to ? draft.indexOf(to) : undefined);

    const sec4a = sliceBetween("(a) Áp huyết", "(b) pH nước tiểu");
    const sec4c = sliceBetween("(c) Glucose huyết", "(d) Nhiệt lưu chuẩn 3 vùng");
    const sec4d = sliceBetween("(d) Nhiệt lưu chuẩn 3 vùng", "(e) Lưu lượng thẩm thấu");
    const sec4e = sliceBetween("(e) Lưu lượng thẩm thấu", "(f) Tiêm chủng");
    const sec5 = sliceBetween("5/ NỘI NĂNG SINH HỌC", "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ");

    assert.ok(draft.includes("Mã ca khám: CA-001"));
    assert.ok(sec4a.includes("T: 115/74 / P: 112/72 mmHg"));
    assert.ok(sec4c.includes("6.4 mmol/L"));
    assert.ok(sec4d.includes("36.4°C") && sec4d.includes("ngoài chuẩn (< min)"));
    assert.ok(sec4e.includes("Phổi (Tay >3,5–<9): PI(T): 6.2 | PI(P): 5.8"));
    assert.ok(sec4e.includes("Thận (Chân >2,5–<7): PI(T): 3.5 | PI(P): 3.7"));
    assert.ok(sec5.toLowerCase().includes("phù hoạt sác nhẹ"));
    assert.equal(draft.includes("126/78"), false);
    assert.equal(draft.includes("70-75"), false);
  });

  test("Ca 8: Định dạng cũ vẫn chạy đúng như trước (chuỗi legacy cơ bản + 2 ca từ hai test viet-y hiện có)", () => {
    const legacyBasic = extractVietYClinicalData({
      handwritingText: "Áp huyết T: 118/76 P: 120/78\nGlucose huyết: 5,6 mmol/L\nTrán: 36,7°C",
    }).boTuChuan;
    assert.equal(legacyBasic.bpLeft, "118/76");
    assert.equal(legacyBasic.bpRight, "120/78");
    assert.deepEqual(legacyBasic.glucose, { value: "5,6", unit: "mmol/L", context: "", isPostprandial: false });
    assert.equal(legacyBasic.thermals.forehead.display, "36,7°C");
    assert.equal(legacyBasic.thermals.forehead.status, "normal");

    // Lặp lại ca nhỏ 1 từ test/viet-y-merge-and-docx.test.js (nguồn viết tay CA-002 kiểu cũ)
    const ca002 = extractVietYClinicalData({ handwritingText: SAMPLE_CASE_SOURCES["CA-002"].handwriting });
    assert.equal(ca002.boTuChuan.bpLeft, "112/74");
    assert.equal(ca002.boTuChuan.bpRight, "108/69");
    assert.equal(ca002.boTuChuan.glucose.value, "7,2");
    assert.equal(ca002.boTuChuan.glucose.isPostprandial, true);
    assert.equal(ca002.boTuChuan.thermals.forehead.display, "36,3°C");
    assert.equal(ca002.boTuChuan.piMeridians[0].left.status, "low");

    // Lặp lại ca nhỏ 2 từ test/viet-y-guard-regression.test.js (bảng PI cột '|' viết tắt Đ.tràng + sóng không đều)
    const pipeDraft = composeVietYDraft({
      caseRecord: { id: "CA-002" },
      handwritingText: "Phổi (N.cái) | 2,2 | 5,8 | 84 | 84 | ?\nĐ.tràng (N.trỏ) | 3,2 | 6,5 | 85 | 86 | sóng không đều nhẹ",
    });
    assert.ok(pipeDraft.includes("Đại tràng (Tay >3,5–<9): PI(T): 3,2 [ngoài chuẩn < min] | PI(P): 6,5 | PR(T): 85 | PR(P): 86 | Sóng: sóng không đều nhẹ"));
  });

  test("Ca 9: Biên — phiếu chỉ có Chuẩn I, chỉ có PI hoặc chuỗi rỗng đều không ném lỗi và trường vắng là rỗng", () => {
    const onlyChuan1 = extractVietYClinicalData({
      handwritingText: "1. Chuẩn I - Huyết áp & Nhịp tim\n- Tay trái: 115/74 mmHg | Nhịp tim: 82 lần/phút\n- SpO2: 98%",
    });
    assert.equal(onlyChuan1.boTuChuan.bpLeft, "115/74");
    assert.equal(onlyChuan1.boTuChuan.hrLeft, "82");
    assert.equal(onlyChuan1.boTuChuan.spo2, "98%");
    assert.equal(onlyChuan1.boTuChuan.phUrine, "");
    assert.equal(onlyChuan1.boTuChuan.phSaliva, "");
    assert.equal(onlyChuan1.boTuChuan.glucose, null);
    assert.deepEqual(onlyChuan1.boTuChuan.thermals, { forehead: null, palm: null, sole: null });
    assert.deepEqual(onlyChuan1.boTuChuan.piMeridians, []);
    assert.equal(onlyChuan1.pulseSummary, "");
    assert.equal(onlyChuan1.riskPriority.text, "");

    const onlyPi = extractVietYClinicalData({
      handwritingText: "4. Chuẩn IV - PI & PR\n- Tay:\n  * Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8 | PR Trái 82 / Phải 82",
    });
    assert.deepEqual(onlyPi.boTuChuan.piMeridians.map((m) => m.key), ["phoi"]);
    assert.equal(onlyPi.boTuChuan.bpLeft, "");
    assert.equal(onlyPi.boTuChuan.bpRight, "");
    assert.equal(onlyPi.boTuChuan.bpGeneral, "");
    assert.equal(onlyPi.boTuChuan.hrLeft, "");
    assert.equal(onlyPi.boTuChuan.spo2, "");
    assert.equal(onlyPi.boTuChuan.glucose, null);
    assert.equal(onlyPi.pulseSummary, "");

    const emptyData = extractVietYClinicalData({ handwritingText: "" });
    assert.equal(emptyData.boTuChuan.bpLeft, "");
    assert.equal(emptyData.boTuChuan.bpRight, "");
    assert.equal(emptyData.boTuChuan.bpGeneral, "");
    assert.equal(emptyData.boTuChuan.glucose, null);
    assert.deepEqual(emptyData.boTuChuan.piMeridians, []);
    assert.doesNotThrow(() => extractVietYClinicalData());
    assert.doesNotThrow(() => composeVietYDraft({ caseRecord: { id: "CA-001" }, handwritingText: "" }));
  });

  test("Ca 10: Quét tĩnh viet-y-phieu-parser.js và viet-y-extractor.js (< 200 dòng, không console./process.env/fetch)", () => {
    for (const rel of ["lib/merge/viet-y-phieu-parser.js", "lib/merge/viet-y-extractor.js"]) {
      const raw = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
      const lines = raw.split(/\r?\n/).length;
      assert.ok(lines < 200, `${rel} phải dưới 200 dòng (hiện ${lines} dòng)`);
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      assert.equal(/\bconsole\./.test(code), false, `${rel} không được dùng console.`);
      assert.equal(/\bprocess\.env\b/.test(code), false, `${rel} không được dùng process.env`);
      assert.equal(/\bfetch\s*\(/.test(code), false, `${rel} không được gọi fetch(`);
    }
  });
});
