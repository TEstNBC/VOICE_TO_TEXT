// Kiểm thử hồi quy sau vòng soát xét T26:
// 1. Chặn lách containsUnauthorisedDiagnosisOrRx qua các nhãn trích xuất trực tiếp (2b, 4c, 4d, 4e, 5/, 6(0)).
// 2. Bảo toàn ngoại lệ bác sĩ tự nhập trong doctorNote cho mục 6(0) khi khớp nguyên văn.
// 3. Khớp định dạng bảng PI có viết tắt "Đ.tràng (N.trỏ)" & cột 5 "Sóng không đều" xuyên luồng sang .docx.
// 4. Giữ highlight vàng #FFF3CD (không tô đỏ #FADBD8) khi giá trị Nhiệt/PI chứa thẻ chưa chắc ([36,3?], [3,5?]).
// 5. Phụ lục A không lặp cùng một thẻ số cụ thể khi xuất hiện ở cả mục 2a và mục 4.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";

const DOCTOR_1 = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo 1", email: "bs1@viety.local" };
const CA_002 = { id: "CA-002", recordCode: "HS-2026-0102", gender: "Nữ", age: 43, room: "P102", visitTime: "09:15", visitType: "Tái khám", department: "Nội tổng quát" };

// Giải nén word/document.xml trên RAM để kiểm màu shading thực tế
function extractDocXml(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  let pos = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < buf.readUInt16LE(eocd + 10); i += 1) {
    const nameLen = buf.readUInt16LE(pos + 28);
    if (buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8") === "word/document.xml") {
      const local = buf.readUInt32LE(pos + 42);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(start, start + buf.readUInt32LE(pos + 20));
      return (buf.readUInt16LE(pos + 10) === 0 ? raw : inflateRawSync(raw)).toString("utf8");
    }
    pos += 46 + nameLen + buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32);
  }
  throw new Error("Không tìm thấy word/document.xml");
}

describe("T26 hồi quy bảo mật & khớp nối bảng Bộ tứ chuẩn", () => {
  test("1. Chặn lách chẩn đoán/kê đơn qua nhãn 2b, 4c, 4d, 4e, 5/ và 6(0) từ handwriting/speech", () => {
    const handwritingText = [
      "Đề nghị BN: uống Amoxicillin 500mg ngày 2 viên.",
      "Glucose huyết: 7,2 mmol/l (chẩn đoán tiểu đường).",
      "Nhiệt trán: 36,3°C (nghi ngờ viêm phổi).",
      "Đ.tràng (N.trỏ) | 3,2 | 6,5 | 85 | 86 | kê đơn uống 2 viên/ngày",
      "Mạch: phù hoạt sác, chẩn đoán viêm phổi cấp.",
      "Ưu tiên cắt nguy cơ: kê đơn Omeprazol 20mg 2 viên/ngày.",
    ].join("\n");

    const draft = composeVietYDraft({ caseRecord: CA_002, speechText: "", handwritingText, doctorNote: "", bulletDraft: "", computedLabs: [] });
    for (const leaked of ["Amoxicillin", "tiểu đường", "viêm phổi", "Omeprazol", "2 viên/ngày", "kê đơn"]) {
      assert.equal(draft.includes(leaked), false, `Bị lọt nội dung cấm qua extractor: ${leaked}`);
    }
    assert.ok(draft.includes("[đã lọc nội dung chưa xác nhận từ nguồn khám]"));
  });

  test("2. Cho phép nguyên văn nội dung bác sĩ nhập trong doctorNote cho mục 6(0)", () => {
    const data = extractVietYClinicalData({
      handwritingText: "",
      speechText: "",
      doctorNote: "Ưu tiên cắt nguy cơ: Theo dõi viêm dạ dày cấp theo hồ sơ bác sĩ.",
    });
    assert.equal(data.riskPriority.source, "bác sĩ");
    assert.ok(data.riskPriority.text.includes("viêm dạ dày cấp"));
  });

  test("3. Khớp Đ.tràng (N.trỏ) + cột 5 Sóng không đều từ extractor -> composer -> parser -> .docx", async () => {
    const handwritingText = [
      "Phổi (N.cái) | 2,2 | 5,8 | 84 | 84 | ?",
      "Đ.tràng (N.trỏ) | 3,2 | 6,5 | 85 | 86 | sóng không đều nhẹ",
    ].join("\n");
    const draft = composeVietYDraft({ caseRecord: CA_002, speechText: "Ho khan nhẹ.", handwritingText, doctorNote: "", bulletDraft: "- Ho khan nhẹ. [Nguồn: ghi âm]", computedLabs: [] });
    assert.ok(draft.includes("Phổi (Tay >3,5–<9): PI(T): 2,2 [ngoài chuẩn < min] | PI(P): 5,8 | PR(T): 84 | PR(P): 84 | Sóng: ?"));
    assert.ok(draft.includes("Đại tràng (Tay >3,5–<9): PI(T): 3,2 [ngoài chuẩn < min] | PI(P): 6,5 | PR(T): 85 | PR(P): 86 | Sóng: sóng không đều nhẹ"));

    const docxRes = await exportApprovedCaseDocx({
      user: DOCTOR_1,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, mergedDraft: draft, labItems: [] },
    });
    assert.equal(docxRes.status, 200);
    const xml = extractDocXml(docxRes.buffer);
    const plain = Array.from(xml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g), (t) => t[1]).join("");
    assert.ok(plain.includes("Đại tràng 3,2/6,5 – PR 85/86 – sóng: sóng không đều nhẹ"), plain);
  });

  test("4. Giữ nền vàng (không tô đỏ ngoài chuẩn) với giá trị Nhiệt/PI chứa thẻ chưa chắc [36,3?], [3,5?]", () => {
    const parsed = parseDraftForVietYTemplate([
      "2/ HIỆN TRẠNG BỆNH CHỨNG",
      "(a) Nguyên nhân đến khám",
      "- Nghi đo huyết áp [74?] và PI Phổi [3,5?]. [Nguồn: viết tay]",
      "4/ TỔNG HỢP",
      "(a) Áp huyết",
      "  Áp huyết: T: 112/[74?] mmHg",
      "(d) Nhiệt lưu chuẩn 3 vùng",
      "  Trán (36,50–36,90°C): [36,3?]°C | ngoài chuẩn (< min)",
      "(e) Lưu lượng thẩm thấu máu nuôi tế bào PI 8 kinh",
      "  Phổi (Tay >3,5–<9): PI(T): [3,5?] | PI(P): 5,8",
    ]);
    const head = parsed.tempRows.find((r) => r.key === "head");
    const phoi = parsed.piRows.find((r) => r.key === "phoi");
    assert.equal(head.outOfRange, false);
    assert.equal(phoi.piLeftOut, false);
    assert.equal(parsed.uncertainItems.filter((i) => i.marker === "[74?]").length, 1);
    assert.equal(parsed.uncertainItems.filter((i) => i.marker === "[3,5?]").length, 1);
  });
});
