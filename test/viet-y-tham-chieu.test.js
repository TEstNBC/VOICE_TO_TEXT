// Kiểm thử bổ sung T30 (sau soát): phủ nốt các ca tham chiếu, trộn nguồn, khối Tóm lược và guard
// chưa có trong test/viet-y-reference-guard.test.js, test/viet-y-phieu-parser.test.js và test/viet-y-phieu-bo-tu-chuan.test.js.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("T30 sau soát — Bổ sung các ca số tham chiếu không lọt thành số đo", () => {
  test("Mục 2: tiêu đề Chuẩn I kèm số chuẩn 126/78, mạch 70-75 (không có dòng đo) để trống đủ 6 trường", () => {
    const bt = extractVietYClinicalData({
      handwritingText: "1. Chuẩn I - Huyết áp & Nhịp tim - nữ 40-49 chuẩn 126/78, mạch 70-75",
      doctorNote: "",
    }).boTuChuan;

    assert.equal(bt.bpLeft, "");
    assert.equal(bt.bpRight, "");
    assert.equal(bt.bpGeneral, "");
    assert.equal(bt.hrLeft, "");
    assert.equal(bt.hrRight, "");
    assert.equal(bt.hrGeneral, "");
  });

  test("Mục 4: đọc đúng pH nước bọt 6.9 | pH nước tiểu 6.8 trên cùng dòng và bỏ khoảng pH nước bọt", () => {
    const measured = extractVietYClinicalData({
      handwritingText: "pH nước bọt: 6.9 | pH nước tiểu: 6.8",
      doctorNote: "",
    }).boTuChuan;

    assert.equal(measured.phSaliva, "6.9");
    assert.equal(measured.phUrine, "6.8");

    const rangeOnly = extractVietYClinicalData({
      handwritingText: "pH nước bọt: 7.00 - 7.45",
      doctorNote: "",
    }).boTuChuan;

    assert.equal(rangeOnly.phSaliva, "");
  });

  test("Mục 6: Ưu tiên xử lý trong khối '5. Tóm lược bệnh chứng' chặn kê đơn nhưng giữ nguyên câu đối chứng an toàn", () => {
    // guardSnippet hiện hành thay chuỗi vi phạm bằng hằng GUARD_REDACTED thay vì chuỗi rỗng
    const blocked = extractVietYClinicalData({
      handwritingText: [
        "5. Tóm lược bệnh chứng",
        "Ưu tiên xử lý: Điều hòa tiêu hóa, kê Amoxicillin 500mg",
      ].join("\n"),
      doctorNote: "",
    });

    assert.equal(blocked.riskPriority.text, "[đã lọc nội dung chưa xác nhận từ nguồn khám]");
    assert.equal(blocked.riskPriority.text.includes("Amoxicillin"), false);
    assert.equal(blocked.riskPriority.text.includes("500mg"), false);

    const safe = extractVietYClinicalData({
      handwritingText: [
        "5. Tóm lược bệnh chứng",
        "Ưu tiên xử lý: ổn định huyết áp, cải thiện giấc ngủ và tập thở",
      ].join("\n"),
      doctorNote: "",
    });

    assert.equal(safe.riskPriority.text, "ổn định huyết áp, cải thiện giấc ngủ và tập thở");
    assert.equal(safe.riskPriority.source, "viết tay");
  });

  test("Mục 7: cặp số ngày 10/12 đứng riêng ở dòng Tay trái không được nhận làm huyết áp", () => {
    const bt = extractVietYClinicalData({
      handwritingText: "- Tay trái: 10/12",
      doctorNote: "",
    }).boTuChuan;

    assert.equal(bt.bpLeft, "");
    assert.equal(bt.bpRight, "");
    assert.equal(bt.bpGeneral, "");
  });

  test("Mục 8: không trộn tay trái có mmHg từ phiếu viết tay với tay phải từ doctorNote (cả huyết áp và nhịp tim)", () => {
    const bpMix = extractVietYClinicalData({
      handwritingText: "- Tay trái: 115/74 mmHg",
      doctorNote: "Huyết áp Tay phải: 150/95",
    }).boTuChuan;

    assert.equal(bpMix.bpLeft, "115/74");
    assert.equal(bpMix.bpRight, "");
    assert.equal(bpMix.bpGeneral, "");

    const hrMix = extractVietYClinicalData({
      handwritingText: "- Tay trái: 115/74 mmHg | Nhịp tim: 82",
      doctorNote: "Nhịp tim Tay phải: 96",
    }).boTuChuan;

    assert.equal(hrMix.hrLeft, "82");
    assert.equal(hrMix.hrRight, "");
    assert.equal(hrMix.hrGeneral, "");
  });

  test("Mục 9: dòng '* Phổi (Ngón cái)' có PR Trái bỏ trống trả prLeft rỗng (khác 'rái') và prRight '82'", () => {
    const bt = extractVietYClinicalData({
      handwritingText: "* Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8 | PR Trái / Phải 82",
      doctorNote: "",
    }).boTuChuan;

    assert.equal(bt.piMeridians.length, 1);
    assert.equal(bt.piMeridians[0].key, "phoi");
    assert.equal(bt.piMeridians[0].prLeft, "");
    assert.equal(bt.piMeridians[0].prRight, "82");
  });

  test("Mục 10: ô có Ref 126/78 đi kèm '| Nhịp tim: 84' giữ được nhịp tim '84' và không lọt 126/78 vào bất kỳ trường nào", () => {
    const generalRow = extractVietYClinicalData({
      handwritingText: "Ref 126/78 | Nhịp tim: 84",
      doctorNote: "",
    }).boTuChuan;

    assert.equal(generalRow.bpLeft, "");
    assert.equal(generalRow.bpRight, "");
    assert.equal(generalRow.bpGeneral, "");
    assert.equal(generalRow.hrGeneral, "84");

    const rightHandRow = extractVietYClinicalData({
      handwritingText: "- Tay phải: Ref 126/78 | Nhịp tim: 84",
      doctorNote: "",
    }).boTuChuan;

    assert.equal(rightHandRow.bpLeft, "");
    assert.equal(rightHandRow.bpRight, "");
    assert.equal(rightHandRow.bpGeneral, "");
    assert.equal(rightHandRow.hrRight, "84");
  });

  test("Mục 11: dòng '6.2 ...' giữa danh sách PI giữ nguyên nhóm Tay và 'Chuẩn II' không số tắt chế độ đọc '- P: 112/72'", () => {
    const piRes = extractVietYClinicalData({
      handwritingText: [
        "4. Chuẩn IV - PI & PR",
        "- Tay:",
        "  * Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8",
        "6.2 ghi chú sóng ổn định",
        "  * Tâm bào (Ngón giữa): PI Trái 5.4 / Phải 5.7",
        "  * Thận (Ngón giữa): PI Trái 3.5 / Phải 3.7",
        "- Chân:",
        "  * Can tỳ (Ngón cái): PI Trái 5.1 / Phải 5.4",
      ].join("\n"),
      doctorNote: "",
    }).boTuChuan;

    assert.equal(piRes.piMeridians.map((m) => m.key).join(","), "phoi,tamBao,canTy");

    const vitalsRes = extractVietYClinicalData({
      handwritingText: [
        "1. Chuẩn I - Huyết áp & Nhịp tim",
        "- T: 115/74",
        "Chuẩn II - Nội môi",
        "- P: 112/72",
      ].join("\n"),
      doctorNote: "",
    }).boTuChuan;

    assert.equal(vitalsRes.bpLeft, "115/74");
    assert.equal(vitalsRes.bpRight, "");
    assert.equal(vitalsRes.bpGeneral, "");
  });

  test("Mục 12: hồi quy guard chặn 'dùng thuốc Omeprazole 20mg', 'kê Amoxicillin 500mg' và giữ câu hướng dẫn sinh hoạt", () => {
    assert.equal(containsUnauthorisedDiagnosisOrRx("dùng thuốc Omeprazole 20mg"), true);
    assert.equal(containsUnauthorisedDiagnosisOrRx("kê Amoxicillin 500mg"), true);

    const safeWater = extractVietYClinicalData({
      handwritingText: "5. Tóm lược bệnh chứng\nƯu tiên xử lý: uống đủ nước",
      doctorNote: "",
    });
    assert.equal(safeWater.riskPriority.text, "uống đủ nước");
  });

  test("Mục 13: quét tĩnh file merge và file test mới đều dưới 200 dòng, không gọi log hay biến môi trường", () => {
    const consoleRe = new RegExp("\\bcon" + "sole\\.");
    const envRe = new RegExp("\\bpro" + "cess\\.env\\b");
    for (const rel of [
      "lib/merge/viet-y-reference-guard.js",
      "lib/merge/viet-y-phieu-parser.js",
      "lib/merge/viet-y-extractor.js",
      "test/viet-y-tham-chieu.test.js",
    ]) {
      const raw = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
      const lines = raw.split(/\r?\n/).length;
      assert.equal(lines < 200, true, `${rel} vượt 200 dòng (${lines})`);
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      assert.equal(consoleRe.test(code), false, `${rel} chứa lệnh ghi log bị cấm`);
      assert.equal(envRe.test(code), false, `${rel} truy cập biến môi trường trực tiếp`);
    }
  });
});
