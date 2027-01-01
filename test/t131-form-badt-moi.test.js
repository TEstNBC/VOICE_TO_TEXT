// Kiểm thử T131: xuất file Word tải về theo form BADT mới (assets/templates/viet-y-badt-chuan.docx).
// Chỉ dùng dữ liệu giả mã ca CA-001; kiểm đủ 7 nhóm theo brief T131 và bảng ánh xạ form BADT.

import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { BADT_TEMPLATE_RELATIVE_PATH } from "../lib/word-export/badt-docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";

const TPL_ENTRIES = readZipEntries(fs.readFileSync(BADT_TEMPLATE_RELATIVE_PATH));
const TPL_XML = TPL_ENTRIES.find((e) => e.name === "word/document.xml").data.toString("utf8");
const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const CA_001 = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", department: "Nội tổng quát", room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới" };
const CA_NU = { id: "CA-001", recordCode: "HS-2026-0101", age: 34, gender: "Nữ", department: "YHCT", room: "Phòng 02", visitTime: "09:15", visitType: "Tái khám" };

const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const textOf = (xml) => unesc([...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
const paraOf = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  assert.ok(at >= 0, `Thiếu neo ${id}`);
  return xml.slice(xml.lastIndexOf("<w:p ", at), xml.indexOf("</w:p>", at) + 6);
};
const between = (xml, startId, endId) => {
  const [s, e] = [xml.indexOf(paraOf(xml, startId)), xml.indexOf(paraOf(xml, endId))];
  assert.ok(s >= 0 && e > s, `Vùng ${startId} -> ${endId} sai thứ tự`);
  return xml.slice(s, e);
};
const boldTextsOf = (xml) => [...xml.matchAll(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:b\/>[\s\S]*?<\/w:r>/g)].map((m) => textOf(m[0]));
const yellowTextsOf = (xml) => [...xml.matchAll(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:highlight w:val="yellow"\/>[\s\S]*?<\/w:r>/g)].map((m) => textOf(m[0]));

function isWellFormedXml(xml) {
  const stack = [];
  const clean = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  for (const m of clean.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)(\s[^<>]*?)?(\/?)>/g)) {
    if (m[4] === "/") continue;
    if (m[1] === "/") { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

async function exportCase(mergedDraft, { caseRecord = CA_001, labItems = [], extraBody = {} } = {}) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    getCaseFn: () => ({ status: 200, body: { case: caseRecord } }),
    body: { caseId: caseRecord.id, workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft, labItems, ...extraBody },
  });
  assert.equal(res.status, 200);
  const entries = readZipEntries(res.buffer);
  const xml = entries.find((e) => e.name === "word/document.xml").data.toString("utf8");
  assert.equal(isWellFormedXml(xml), true);
  return { buffer: res.buffer, entries, xml };
}

describe("T131 — xuất Word theo form BADT mới", () => {
  test("1. Mỗi dòng của bảng ánh xạ vào đúng vị trí giữa hai tiêu đề và số đo BN in đậm", async () => {
    const draft = [
      "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)",
      "  Mã ca khám: CA-001 | Mã hồ sơ: HS-2026-0101",
      "  Phiên khám: Khám mới · Phòng 01 · 08:30 · Chuyên khoa: Nội tổng quát",
      "  Ngày khám: 02/01/2027",
      "  Giới tính: Nam | Tuổi: 58 tuổi | Năm sinh: 1969 | Nghề nghiệp: Kỹ sư cơ khí",
      "  Chiều cao: 1,58 m | Cân nặng: 52 kg | BMI: 20,8 kg/m²",
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân", "- Đau mỏi vai gáy 5 ngày. [Nguồn: ghi âm]", "- Tê nhẹ hai bàn tay về sáng. [Nguồn: ghi âm]",
      "(b) Đề nghị", "  Cải thiện giấc ngủ và giảm đau vai [Nguồn: ghi âm]",
      "(c) Bảng Stick", "  Stick (12): đau đầu; Stick (25): khó ngủ [Nguồn: viết tay]",
      "3/ XÉT NGHIỆM", "  Lưu ý phiếu xét nghiệm ngoại viện sáng nay.",
      "4/ TỔNG HỢP",
      "(a) Áp huyết", "  Áp huyết: T: 118/76 / P: 120/78 mmHg | Nhịp tim: T: 72 / P: 74 l/p | SpO2: 98%",
      "(b) pH", "  pH nước tiểu: 6,2 | pH nước bọt: 7,1",
      "(c) Glucose", "  Glucose huyết: 6,4 mmol/l (khi đói); 132 mg/dL (sau ăn 2 giờ) (mg/dL, chưa quy đổi)",
      "(d) Nhiệt lưu",
      "  Trán (36,50–36,90°C): 36,7°C | trong chuẩn",
      "  Lòng bàn tay (36,00–36,40°C): 36,2°C | trong chuẩn",
      "  Lòng bàn chân (35,70–36,00°C): 35,9°C | trong chuẩn",
      "  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): Trán 36,6°C",
      "(e) Bảng PI", "  Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 4,5 | PR(T): 70 | PR(P): 72 | Sóng: đều", "  Can tỳ (Chân >2,5–<7): PI(T): 3,0 | PI(P): 3,4",
      "(f) Tiêm chủng", "  Đã tiêm 3 mũi vaccine.",
      "(g) Tiền sử & ưu tiên", "- Tiền sử viêm dạ dày năm 2022. [Nguồn: bác sĩ]", "  Ưu tiên cắt nguy cơ: Ổn định huyết áp và làm ấm chi dưới",
      "5/ MẠCH LÝ", "  Định danh mạch viết tay: mạch trầm huyền, bộ xích nhược",
      "6/ ĐỊNH HƯỚNG", "  Ôn thông kinh lạc, điều hòa khí huyết.",
    ].join("\n");
    const labs = [
      { name: "Glucose máu", value: "7,4", unit: "mmol/L", reference: "3,9–6,4" },
      { name: "Kali", value: "3,1", unit: "mmol/L", reference: "3,5–5,0" },
      { name: "Creatinin", value: "82", unit: "µmol/L", reference: "62–106" },
    ];
    const { xml } = await exportCase(draft, { labItems: labs });

    assert.ok(textOf(between(xml, "68522C01", "0551938B")).includes("Mã người bệnh: CA-001"));
    const admin = textOf(between(xml, "2595F26C", "76CA717E"));
    assert.ok(admin.includes("1969") && admin.includes("Tuổi: 58") && admin.includes("1. Nam") && !admin.includes("2. Nữ"));
    assert.ok(admin.includes("Nghề nghiệp: Kỹ sư cơ khí") && admin.includes("Phiên khám: Khám mới · Phòng 01"));
    assert.ok(textOf(between(xml, "76CA717E", "25EF3C25")).includes("8 giờ 30 phút, ngày 02/01/2027"));
    const a1 = textOf(between(xml, "450DA9D5", "0676DC9A"));
    assert.ok(a1.includes("Đau mỏi vai gáy 5 ngày.") && a1.includes("BN đề nghị: Cải thiện giấc ngủ và giảm đau vai") && !a1.includes("Tê nhẹ hai bàn tay"));
    const a2 = textOf(between(xml, "0676DC9A", "18F9BBAA"));
    assert.ok(a2.includes("Tê nhẹ hai bàn tay về sáng.") && a2.includes("Stick (12): đau đầu"));
    const a3 = textOf(between(xml, "18F9BBAA", "57A31FB2"));
    assert.ok(a3.includes("Đã tiêm 3 mũi vaccine.") && a3.includes("Tiền sử viêm dạ dày năm 2022.") && !a3.includes("Ổn định huyết áp"));

    const a41 = between(xml, "2803DEC9", "3683E066");
    const a41Text = textOf(a41);
    for (const s of ["+ Huyết áp: T 118/76 – P 120/78 mmHg", "+ Nhịp tim: T 72 – P 74 lần/phút", "+ Nhịp thở", "+ SpO2: 98%", "+ Thể trọng: 52 kg – Chiều cao: 1,58 m", "6,4 mmol/l (khi đói); 132 mg/dl (sau ăn 2 giờ)", "- Nhiệt lưu: trán 36,7°C; lòng bàn tay 36,2°C; lòng bàn chân 35,9°C", "Tham chiếu ghi trong nguồn", "+ Tay (chuẩn PI > 3,5 – < 9): Phổi 4,2/4,5 – PR 70/72 – sóng: đều; Tâm bào ……; Đại tràng ……; Cơ tim ……", "+ Chân (chuẩn PI > 2,5 – < 7): Can tỳ 3,0/3,4; Dạ dày ……; Thận ……; Mật ……"]) {
      assert.ok(a41Text.includes(s), s);
    }
    assert.equal(a41Text.includes("36,50"), false);
    for (const num of ["118/76", "120/78", "72", "74", "98", "52", "1,58 m", "36,7", "4,2"]) assert.ok(boldTextsOf(a41).includes(num), num);
    assert.ok(yellowTextsOf(a41).includes("Bệnh nhân tỉnh, tiếp xúc tốt"));

    const av1 = textOf(between(xml, "0DD5EF0B", "63403DEE"));
    assert.ok(av1.includes("Lưu ý phiếu xét nghiệm ngoại viện") && av1.includes("Glucose máu") && av1.includes("Creatinin"));
    assert.ok(textOf(between(xml, "0FB99F1E", "4A8FE6F9")).includes("mạch trầm huyền, bộ xích nhược"));
    const bv1 = textOf(between(xml, "0D9CB0D8", "7E03CDDB"));
    assert.ok(bv1.includes("T 118/76 - P 120/78 mm/Hg") && bv1.includes("SpO2 = 98 (>95)") && bv1.includes("= 6,2 (7,00-7,45)") && bv1.includes("= 7,1 (7,00-7,45)") && bv1.includes("Việt Y test =") && bv1.includes("(d) Nhiệt Lưu chuẩn / không chuẩn: trán 36,7°C"));
    const bv2 = textOf(between(xml, "7E03CDDB", "72FD39C0"));
    assert.ok(bv2.includes("Glucose máu 7,4 mmol/L (cao; 3,9–6,4)") && bv2.includes("Kali 3,1 mmol/L (thấp; 3,5–5,0)") && !bv2.includes("Creatinin"));
    assert.ok(textOf(between(xml, "72FD39C0", "779D69DE")).includes("Tiền sử viêm dạ dày năm 2022."));
    assert.ok(textOf(between(xml, "779D69DE", "6CF351DF")).includes("Ổn định huyết áp và làm ấm chi dưới"));
    const b6 = between(xml, "6CF351DF", "79BD1DF8");
    assert.ok(textOf(b6).includes("(0) BN nam, 58 tuổi") && textOf(b6).includes("Ôn thông kinh lạc") && yellowTextsOf(b6).includes("ăn uống được, tiêu tiểu thông"));
  });

  test("2. Nháp trống số đo: không còn =98, đổi Nhiệt Lưu chuẩn / không chuẩn, bỏ 'khi đói', không tự ghi 'Chưa ghi nhận bất thường'", async () => {
    const draft = composeVietYDraft({ caseRecord: CA_001, speechText: "Mệt nhẹ 2 ngày.", bulletDraft: "- Mệt nhẹ 2 ngày. [Nguồn: ghi âm]" });
    const { xml } = await exportCase(draft);
    const full = textOf(xml);
    assert.equal(full.includes("=98") || full.includes("= 98") || full.includes("Nhiệt Lưu không chuẩn :") || full.includes("Chưa ghi nhận bất thường"), false);
    assert.ok(textOf(paraOf(xml, "490FCBA1")).includes("Nhiệt Lưu chuẩn / không chuẩn:"));
    assert.equal(textOf(paraOf(xml, "2FD63DDB")).includes("khi đói"), false);
    for (const id of ["348DA4CF", "38F876DC", "7C525A25", "7E594522", "41BE27C1", "37080170", "492BF5DC"]) assert.equal(paraOf(xml, id), paraOf(TPL_XML, id), id);
    assert.equal(textOf(between(xml, "0DD5EF0B", "63403DEE")), "1. Xét nghiệm");
  });

  test("3. Ca nữ: B.VI ghi 'BN nữ, 34 tuổi', I.3 ghi '2. Nữ', không còn 'xx tuổi'; nháp tự do kiểu cũ vào A.I/A.II", async () => {
    const { xml } = await exportCase("Bệnh nhân khai chóng mặt khi thay đổi tư thế.\nNgủ chập chờn 1 tuần nay.", { caseRecord: CA_NU });
    assert.equal(textOf(xml).includes("xx tuổi"), false);
    assert.ok(textOf(between(xml, "6CF351DF", "79BD1DF8")).includes("(0) BN nữ, 34 tuổi"));
    assert.equal(textOf(paraOf(xml, "056743BC")), "3. Giới: 2. Nữ");
    assert.ok(textOf(between(xml, "450DA9D5", "0676DC9A")).includes("Bệnh nhân khai chóng mặt"));
    assert.ok(textOf(between(xml, "0676DC9A", "18F9BBAA")).includes("Ngủ chập chờn 1 tuần nay."));
  });

  test("4. Không mất chữ: YBS kết luận 4a/4b/4c đúng chỗ, 1 tay có số, 2 số một tay, số không rõ tay, [35,9?] và [không rõ] tô vàng", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân", "- Đau vùng [không rõ] từ hôm qua.",
      "4/ TỔNG HỢP", "(a) Áp huyết", "  Áp huyết: T: 126/80 / P: [chưa có] mmHg | Nhịp tim: 78 l/p", "  Áp huyết: T: 130/85 / T: 134/88 mmHg", "  YBS kết luận: Theo dõi huyết áp buổi sáng",
      "(b) pH", "  pH nước tiểu: 5,8", "  YBS kết luận: Nước tiểu hơi toan",
      "(c) Glucose", "  Glucose huyết: 118 mg/dL", "  YBS kết luận: Đường huyết ổn",
      "(d) Nhiệt lưu", "  Trán: [35,9?]",
    ].join("\n");
    const { xml } = await exportCase(draft);
    const a41Text = textOf(between(xml, "2803DEC9", "3683E066"));
    for (const s of ["+ Huyết áp: T 126/80 – P …… mmHg", "+ Nhịp tim: 78 lần/phút", "Áp huyết: T: 130/85 / T: 134/88 mmHg", "YBS kết luận: Theo dõi huyết áp buổi sáng", "YBS kết luận: Đường huyết ổn"]) assert.ok(a41Text.includes(s), s);
    assert.equal(a41Text.includes("Nước tiểu hơi toan"), false);
    assert.ok(textOf(between(xml, "5A48A45C", "2FD63DDB")).includes("YBS kết luận: Nước tiểu hơi toan"));
    assert.ok(yellowTextsOf(xml).includes("[35,9?]") && yellowTextsOf(xml).includes("[không rõ]"));
  });

  test("5. Ẩn danh & sạch nhãn nháp: không có họ tên/SĐT/địa chỉ/email/CCCD, không có '[Nguồn:' hay 'BẢN NHÁP'", async () => {
    const draft = ["1/ THÔNG TIN CÁ NHÂN", "  Họ và tên: Nguyễn Văn Giả | SĐT: 0912345678 | Địa chỉ: 12 Đường Mẫu | Email: gia@demo.vn | CCCD: 079200001234", "  Nghề nghiệp: Giáo viên [Nguồn: ghi âm]", "2/ HIỆN TRẠNG", "(a) Nguyên nhân", "- Ho khan 3 ngày [Nguồn: ghi âm]"].join("\n");
    const { xml } = await exportCase(draft, { extraBody: { patientName: "Nguyễn Văn Giả", approvedBy: "Người Lạ" } });
    for (const bad of ["Nguyễn Văn Giả", "0912345678", "12 Đường Mẫu", "gia@demo.vn", "079200001234", "Người Lạ", "[Nguồn:", "BẢN NHÁP"]) assert.equal(xml.includes(bad), false, bad);
    assert.ok(textOf(xml).includes("Nghề nghiệp: Giáo viên") && textOf(xml).includes("BS. Phụ trách Việt Y"));
  });

  test("6. Chẩn đoán I.III, A.VI, B.VII, toàn bộ phần C và ô chữ ký giống hệt form trống", async () => {
    const draft = composeVietYDraft({ caseRecord: CA_001, speechText: "Đau lưng 3 ngày.", handwritingText: "HA T: 120/78, P: 122/80. Mạch: trầm hoãn.", bulletDraft: "- Đau lưng 3 ngày. [Nguồn: ghi âm]" });
    const { xml } = await exportCase(draft);
    assert.equal(between(xml, "25EF3C25", "2E1C37F7"), between(TPL_XML, "25EF3C25", "2E1C37F7"));
    assert.equal(between(xml, "0D6A2D68", "3AB18D6A"), between(TPL_XML, "0D6A2D68", "3AB18D6A"));
    assert.equal(between(xml, "79BD1DF8", "056D1390"), between(TPL_XML, "79BD1DF8", "056D1390"));
    const cSlice = TPL_XML.slice(TPL_XML.indexOf(paraOf(TPL_XML, "056D1390")), TPL_XML.indexOf(paraOf(TPL_XML, "6BED698B")) + paraOf(TPL_XML, "6BED698B").length);
    assert.ok(xml.includes(cSlice) && ["lib/word-export/badt-docx-builder.js", "lib/word-export/badt-fill.js", "lib/word-export/badt-vitals.js", "lib/word-export/badt-vitals-parse.js", "lib/word-export/badt-history.js", "lib/word-export/badt-admin.js", "test/t131-form-badt-moi.test.js"].every((f) => fs.readFileSync(f, "utf8").split(/\r?\n/).length < 200));
  });

  test("7. File .docx hợp lệ: ZIP chuẩn, XML cân thẻ, mọi tệp khác ngoài word/document.xml giữ nguyên byte", async () => {
    const draft = composeVietYDraft({ caseRecord: CA_001, speechText: 'Đau < 2 ngày & nói "khó ngủ".', bulletDraft: '- Đau < 2 ngày & nói "khó ngủ". [Nguồn: ghi âm]' });
    const { buffer, entries, xml } = await exportCase(draft);
    assert.deepEqual([...buffer.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
    assert.equal(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/.test(xml), false);
    assert.deepEqual(entries.map((e) => e.name), TPL_ENTRIES.map((e) => e.name));
    for (const tplEntry of TPL_ENTRIES) {
      if (tplEntry.name !== "word/document.xml") assert.ok(entries.find((e) => e.name === tplEntry.name)?.data.equals(tplEntry.data), tplEntry.name);
    }
  });
});
