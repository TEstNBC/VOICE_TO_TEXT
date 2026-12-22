// Kiểm thử T30 (sửa sau soát): chặn mọi đường để số tham chiếu/khoảng chuẩn hiện thành số đo (C1–C7, M1–M4 và mức thấp).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("T30 sửa sau soát — Chặn số tham chiếu, khoảng giá trị và lách kê đơn", () => {
  test("C1/C2/C3: mở rộng từ khóa tham chiếu (Normal, chuẩn, bình thường, mục tiêu, target, range, ngưỡng, n:)", () => {
    const a = extractVietYClinicalData({ handwritingText: "- Tay trái: (Normal 126/78) 115/74" }).boTuChuan;
    assert.equal(a.bpLeft, "115/74");

    const b = extractVietYClinicalData({ handwritingText: "- Tay trái: (chuẩn 126/78)" }).boTuChuan;
    assert.equal(b.bpLeft, "");
    assert.equal(b.bpGeneral, "");

    const c = extractVietYClinicalData({ handwritingText: "Huyết áp chuẩn 126/78" }).boTuChuan;
    assert.equal(c.bpGeneral, "");

    const d = extractVietYClinicalData({
      handwritingText: "1. Chuẩn I - Huyết áp & Nhịp tim - nữ 40-49 chuẩn 126/78, mạch 70-75",
    }).boTuChuan;
    assert.equal(d.bpGeneral, "");
    assert.equal(d.hrGeneral, "");

    for (const line of [
      "Huyết áp bình thường 120/80",
      "Huyết áp target 120/80",
      "Huyết áp range 110/70",
      "Huyết áp ngưỡng 130/85",
      "Huyết áp N: 120/80",
    ]) {
      assert.equal(extractVietYClinicalData({ handwritingText: line }).boTuChuan.bpGeneral, "", `Phải chặn: ${line}`);
    }
  });

  test("C4: glucose không lấy số sau từ khóa tham chiếu hoặc nằm trong khoảng a - b", () => {
    assert.equal(
      extractVietYClinicalData({ handwritingText: "- Glucose huyết: Tham chiếu: 6 - 8 mmol/L" }).boTuChuan.glucose,
      null,
    );
    assert.deepEqual(
      extractVietYClinicalData({ handwritingText: "- Glucose huyết (mục tiêu 6 - 8 mmol/L): 6.4" }).boTuChuan.glucose,
      { value: "6.4", unit: "", context: "", isPostprandial: false },
    );
    assert.equal(
      extractVietYClinicalData({ handwritingText: "- Glucose huyết: (trống) chuẩn 6 - 8 mmol/L" }).boTuChuan.glucose,
      null,
    );
  });

  test("C5/C6: từ chối khoảng giá trị a - b cho pH, glucose, nhịp tim và SpO2", () => {
    assert.equal(extractVietYClinicalData({ handwritingText: "pH nước tiểu: 7.00 - 7.45" }).boTuChuan.phUrine, "");

    const hrRange = extractVietYClinicalData({ handwritingText: "- Tay trái: 115/74 | Nhịp tim: 70-75" }).boTuChuan;
    assert.equal(hrRange.bpLeft, "115/74");
    assert.equal(hrRange.hrLeft, "");
    assert.equal(hrRange.hrGeneral, "");

    assert.equal(extractVietYClinicalData({ handwritingText: "Nhịp tim: 70 - 75" }).boTuChuan.hrGeneral, "");
    assert.equal(extractVietYClinicalData({ handwritingText: "SpO2: 95 - 100%" }).boTuChuan.spo2, "");
    assert.equal(extractVietYClinicalData({ handwritingText: "- Glucose huyết: 6 - 8 mmol/L" }).boTuChuan.glucose, null);
  });

  test("C7: chặn kê đơn 'động từ + tên thuốc + liều' nhưng không chặn nhầm câu an toàn", () => {
    const blocked = extractVietYClinicalData({
      handwritingText: "Ưu tiên xử lý: Điều hòa tiêu hóa, kê Amoxicillin 500mg",
    });
    assert.equal(blocked.riskPriority.text.includes("Amoxicillin"), false);
    assert.equal(blocked.riskPriority.text.includes("500mg"), false);
    assert.equal(blocked.riskPriority.text, "[đã lọc nội dung chưa xác nhận từ nguồn khám]");

    for (const rx of [
      "cho Paracetamol 500mg",
      "dùng Omeprazol 20mg",
      "uống Amoxicillin 500mg",
      "tiêm Ceftriaxone 1g",
      "truyền NaCl 500ml",
      "toa Augmentin 1g",
    ]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(rx), true, `Phải chặn kê đơn: ${rx}`);
    }

    for (const safe of ["ổn định huyết áp", "cải thiện giấc ngủ và tập thở", "uống đủ nước"]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(safe), false, `Không được chặn nhầm: ${safe}`);
    }
  });

  test("M1: kiểm tra biên huyết áp và bỏ số ngay sau chữ 'đo'", () => {
    const res = extractVietYClinicalData({ handwritingText: "- Tay trái: đo 10/12 115/74" }).boTuChuan;
    assert.equal(res.bpLeft, "115/74");

    assert.equal(extractVietYClinicalData({ handwritingText: "- Tay trái: 60/40" }).boTuChuan.bpLeft, "");
    assert.equal(extractVietYClinicalData({ handwritingText: "- Tay trái: 80/90" }).boTuChuan.bpLeft, "");
    assert.equal(extractVietYClinicalData({ handwritingText: "- Tay trái: 270/100" }).boTuChuan.bpLeft, "");
    assert.equal(extractVietYClinicalData({ handwritingText: "- Tay trái: 120/25" }).boTuChuan.bpLeft, "");
    assert.equal(extractVietYClinicalData({ handwritingText: "- Tay trái: 112/[74?]" }).boTuChuan.bpLeft, "112/[74?]");
  });

  test("M2: không trộn nguồn giữa parser phiếu và oldVitals cho nhóm huyết áp/nhịp tim", () => {
    const res = extractVietYClinicalData({
      handwritingText: "- Tay trái: 115/74",
      doctorNote: "Huyết áp Tay phải: 150/95",
    }).boTuChuan;
    assert.equal(res.bpLeft, "115/74");
    assert.equal(res.bpRight, "");
  });

  test("M3: PR rỗng không ăn chữ 'rái', chỉ nhận số, [...?] hoặc (trống)", () => {
    const res = extractVietYClinicalData({
      handwritingText: "- Phổi: PI Trái 6.2 / Phải 5.8 | PR Trái / Phải 82",
    }).boTuChuan;
    assert.equal(res.piMeridians.length, 1);
    assert.equal(res.piMeridians[0].prLeft, "");
    assert.equal(res.piMeridians[0].prRight, "82");
  });

  test("M4: chỉ xét từ khóa tham chiếu trong ô '|' chứa số, không làm mất ô bên cạnh", () => {
    const a = extractVietYClinicalData({ handwritingText: "- Tay trái: BT 115/74 | Nhịp tim: 82" }).boTuChuan;
    assert.equal(a.bpLeft, "");
    assert.equal(a.hrLeft, "82");

    const b = extractVietYClinicalData({ handwritingText: "Ref 126/78 | Nhịp tim: 84" }).boTuChuan;
    assert.equal(b.bpGeneral, "");
    assert.equal(b.hrGeneral, "84");
  });

  test("Mức thấp: số thập phân đầu dòng không reset nhóm và Chuẩn II/III/IV không số vẫn tắt inChuan1", () => {
    const decimalKeep = extractVietYClinicalData({
      handwritingText: [
        "4. Chuẩn IV - PI",
        "- Tay:",
        "6.2 ghi chú đo",
        "  * Phổi: PI Trái 6.2 / Phải 5.8",
        "5. Tóm lược bệnh chứng",
        "6.2 ghi chú phụ",
        "Ưu tiên xử lý = Điều hòa tiêu hóa",
      ].join("\n"),
    });
    assert.deepEqual(decimalKeep.boTuChuan.piMeridians.map((m) => m.key), ["phoi"]);
    assert.equal(decimalKeep.riskPriority.text, "Điều hòa tiêu hóa");

    const noNumHeading = extractVietYClinicalData({
      handwritingText: [
        "1. Chuẩn I - Huyết áp & Nhịp tim",
        "- Trái: 115/74",
        "Chuẩn II - Nội môi",
        "- Phải: 120/80",
      ].join("\n"),
    }).boTuChuan;
    assert.equal(noNumHeading.bpLeft, "115/74");
    assert.equal(noNumHeading.bpRight, "");
  });

  test("Quét tĩnh: cả 4 file đều < 200 dòng, không console.*, không process.env, không fetch(", () => {
    for (const rel of [
      "lib/merge/viet-y-reference-guard.js",
      "lib/merge/viet-y-phieu-parser.js",
      "lib/merge/viet-y-extractor.js",
      "lib/merge/pii-and-rx-guard.js",
    ]) {
      const raw = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
      const lines = raw.split(/\r?\n/).length;
      assert.ok(lines < 200, `${rel} vượt ngưỡng 200 dòng (${lines} dòng)`);
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      assert.equal(/\bconsole\./.test(code), false, `${rel} không được dùng console.`);
      assert.equal(/\bprocess\.env\b/.test(code), false, `${rel} không được dùng process.env`);
      assert.equal(/\bfetch\s*\(/.test(code), false, `${rel} không được gọi fetch(`);
    }
  });
});
