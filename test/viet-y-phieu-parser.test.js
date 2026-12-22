// Kiểm thử T30: đọc phiếu Bộ tứ chuẩn KCB Việt Y dạng mới (Chuẩn I–IV + Mục 5) qua extractVietYClinicalData và composeVietYDraft.
// Xác nhận bỏ qua số tham chiếu WHO/Ref/BT, giữ chốt chặn PII & chẩn đoán/kê đơn, và giới hạn tĩnh < 200 dòng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CA_DEMO = {
  id: "CA-002",
  recordCode: "HS-2026-0102",
  gender: "Nữ",
  age: 43,
  room: "P102",
  visitTime: "09:15",
  visitType: "Tái khám",
  department: "Nội tổng quát",
};

const PHIEU_BO_TU_CHUAN_MAU = [
  "[BỘ TỨ CHUẨN KCB VIỆT Y]",
  "1. Chuẩn I - Huyết áp & Nhịp tim (Tham chiếu WHO Nữ 40-49: 126/78, mạch 70-75)",
  "- Tay trái: 115/74 mmHg | Nhịp tim: 82 lần/phút",
  "- Tay phải: 112/72 mmHg | Nhịp tim: 84 lần/phút",
  "- SpO2: 98%",
  "2. Chuẩn II - Nội môi",
  "- Glucose huyết: 6.4 mmol/L (Tham chiếu: 6 - 8 mmol/L)",
  "- pH nước tiểu: 6.8 | pH nước bọt: 6.9 (Tham chiếu: 7.00 - 7.45)",
  "3. Chuẩn III - Nhiệt độ dòng nhiệt",
  "- Đầu: 36.4°C | Tay: 36.1°C | Bụng: 36.6°C | Chân: 35.9°C",
  "- Ghi chú: Đầu mát, lòng bàn tay ấm, bụng hơi nóng",
  "4. Chuẩn IV - Chỉ số lưu lượng thẩm thấu máu (PI) & PR",
  "- Tay:",
  "  * Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8 | PR Trái 82 / Phải 82",
  "  * Tâm bào (Ngón giữa): PI Trái 5.4 / Phải 5.7 | PR Trái 84 / Phải 83",
  "  * Đại tràng (Ngón trỏ): PI Trái 4.9 / Phải 5.1 | PR Trái 82 / Phải 84",
  "- Chân:",
  "  * Can tỳ (Ngón cái): PI Trái 5.1 / Phải 5.4 | PR Trái 81 / Phải 83",
  "  * Dạ dày (Ngón kế cái): PI Trái 4.2 / Phải 4.0 | PR Trái 82 / Phải 82",
  "  * Thận (Ngón giữa): PI Trái 3.5 / Phải 3.7 | PR Trái 83 / Phải 83",
  "5. Tóm lược bệnh chứng",
  "- Mạch: Phù hoạt sác nhẹ",
  "- Triệu chứng: Đầy bụng khó tiêu, ngủ chưa sâu giấc, mỏi vai gáy",
  "- Ưu tiên xử lý: Điều hòa tiêu hóa (dạ dày), ổn định huyết áp, cải thiện giấc ngủ và tập thở",
].join("\n");

describe("T30 — Đọc phiếu Bộ tứ chuẩn KCB Việt Y dạng mới", () => {
  test("1. Trích xuất đúng toàn bộ bảng Bộ tứ chuẩn, Mạch và Ưu tiên xử lý", () => {
    const data = extractVietYClinicalData({ handwritingText: PHIEU_BO_TU_CHUAN_MAU });
    const bt = data.boTuChuan;

    assert.equal(bt.bpLeft, "115/74");
    assert.equal(bt.bpRight, "112/72");
    assert.equal(bt.bpGeneral, "");
    assert.equal(bt.hrLeft, "82");
    assert.equal(bt.hrRight, "84");
    assert.equal(bt.hrGeneral, "");
    assert.equal(bt.spo2, "98%");

    assert.deepEqual(bt.glucose, { value: "6.4", unit: "mmol/L", context: "", isPostprandial: false });
    assert.equal(bt.phUrine, "6.8");
    assert.equal(bt.phSaliva, "6.9");

    assert.equal(bt.thermals.forehead.value, 36.4);
    assert.equal(bt.thermals.forehead.status, "low");
    assert.equal(bt.thermals.palm.value, 36.1);
    assert.equal(bt.thermals.palm.status, "normal");
    assert.equal(bt.thermals.sole.value, 35.9);
    assert.equal(bt.thermals.sole.status, "normal");

    assert.deepEqual(
      bt.piMeridians.map((m) => m.key),
      ["phoi", "tamBao", "daiTrang", "canTy", "daDay", "than"],
    );
    const byKey = new Map(bt.piMeridians.map((m) => [m.key, m]));
    assert.equal(byKey.get("phoi").left.value, 6.2);
    assert.equal(byKey.get("phoi").right.value, 5.8);
    assert.equal(byKey.get("phoi").prLeft, "82");
    assert.equal(byKey.get("phoi").prRight, "82");
    assert.equal(byKey.get("daiTrang").prRight, "84");
    assert.equal(byKey.get("canTy").prLeft, "81");
    assert.equal(byKey.get("daDay").right.value, 4.0);
    assert.equal(byKey.get("than").left.value, 3.5);
    assert.equal(byKey.get("than").left.status, "normal");

    assert.equal(data.pulseSummary, "Phù hoạt sác nhẹ");
    assert.deepEqual(data.riskPriority, {
      text: "Điều hòa tiêu hóa (dạ dày), ổn định huyết áp, cải thiện giấc ngủ và tập thở",
      source: "viết tay",
    });
  });

  test("2. composeVietYDraft hiển thị đủ dữ liệu đúng và không lọt số tham chiếu 126/78", () => {
    const draft = composeVietYDraft({ caseRecord: CA_DEMO, handwritingText: PHIEU_BO_TU_CHUAN_MAU });
    assert.equal(draft.includes("126/78"), false, "Không được lấy số tham chiếu WHO 126/78");
    assert.equal(draft.includes("Tham chiếu"), false, "Không được đưa chuỗi Tham chiếu vào kết quả đo");
    assert.ok(draft.includes("Áp huyết: T: 115/74 / P: 112/72 mmHg | Nhịp tim: T: 82 / P: 84 l/p | SpO2: 98%"));
    assert.ok(draft.includes("pH nước tiểu: 6.8 | pH nước bọt: 6.9"));
    assert.ok(draft.includes("Glucose huyết: 6.4 mmol/L"));
    assert.ok(draft.includes("Trán (36,50–36,90°C): 36.4°C | ngoài chuẩn (< min)"));
    assert.ok(draft.includes("Lòng bàn tay (36,00–36,40°C): 36.1°C | trong chuẩn"));
    assert.ok(draft.includes("Lòng bàn chân (35,70–36,00°C): 35.9°C | trong chuẩn"));
    assert.ok(draft.includes("Phổi (Tay >3,5–<9): PI(T): 6.2 | PI(P): 5.8 | PR(T): 82 | PR(P): 82"));
    assert.ok(draft.includes("Cơ tim (Tay >3,5–<9): [chưa có trong nguồn]"));
    assert.ok(draft.includes("Mật (Chân >2,5–<7): [chưa có trong nguồn]"));
    assert.ok(draft.includes("Định danh mạch viết tay: Phù hoạt sác nhẹ"));
    assert.ok(draft.includes("(0) Ưu tiên cắt nguy cơ [Nguồn: viết tay]: Điều hòa tiêu hóa (dạ dày), ổn định huyết áp, cải thiện giấc ngủ và tập thở"));
  });

  test("3. Quy tắc cứng: chỉ có số tham chiếu (WHO/Ref/BT) thì để trống thay vì lấy số sai", () => {
    const refOnly = [
      "1. Chuẩn I - Huyết áp & Nhịp tim (Tham chiếu WHO Nữ 40-49: 126/78, mạch 70-75)",
      "Huyết áp WHO: 120/80 mmHg",
      "Glucose huyết: (Ref: 6 - 8 mmol/L)",
      "pH nước tiểu (BT: 6.0 - 7.5)",
    ].join("\n");
    const data = extractVietYClinicalData({ handwritingText: refOnly });
    assert.equal(data.boTuChuan.bpLeft, "");
    assert.equal(data.boTuChuan.bpRight, "");
    assert.equal(data.boTuChuan.bpGeneral, "");
    assert.equal(data.boTuChuan.hrGeneral, "");
    assert.equal(data.boTuChuan.glucose, null);
    assert.equal(data.boTuChuan.phUrine, "");
  });

  test("4. Bảo toàn chốt chặn PII và chẩn đoán/kê đơn cho Mạch và Ưu tiên xử lý dạng mới", () => {
    const hostile = [
      "5. Tóm lược bệnh chứng",
      "- Mạch: Phù sác, chẩn đoán viêm phổi cấp, SĐT 0987654321",
      "- Ưu tiên xử lý: Kê đơn Omeprazol 20mg ngày uống 2 viên",
    ].join("\n");
    const data = extractVietYClinicalData({ handwritingText: hostile });
    assert.equal(data.pulseSummary, "[đã lọc nội dung chưa xác nhận từ nguồn khám]");
    assert.equal(data.riskPriority.text, "[đã lọc nội dung chưa xác nhận từ nguồn khám]");
  });

  test("5. Quét tĩnh viet-y-phieu-parser.js (< 200 dòng, không console.*, không process.env)", () => {
    const raw = fs.readFileSync(path.join(ROOT_DIR, "lib/merge/viet-y-phieu-parser.js"), "utf8");
    assert.ok(raw.split(/\r?\n/).length < 200, "viet-y-phieu-parser.js vượt ngưỡng 200 dòng");
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    assert.equal(/\bconsole\.[A-Za-z_]+/.test(code), false);
    assert.equal(/\bprocess\.env\b/.test(code), false);
  });
});
