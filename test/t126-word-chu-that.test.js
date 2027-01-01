// Kiểm thử T126: chế độ "final" cho file Word tải về (chữ thật đúng chỗ trong form) và giữ nguyên chế độ "draft".
// Toàn bộ dữ liệu là dữ liệu giả.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { getCaseForUser } from "../lib/cases.js";
import { buildMedicalRecordDocxBuffer } from "../lib/word-export/docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { fillVietYTemplateXml, GUIDANCE_WARNING } from "../lib/word-export/viet-y-template-fill.js";

const TEMPLATE_BUF = fs.readFileSync("assets/templates/viet-y-benh-an-mau.docx");
const TEMPLATE_XML = readZipEntries(TEMPLATE_BUF).find((e) => e.name === "word/document.xml").data.toString("utf8");
const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const CASE = { id: "CA-002", recordCode: "HS-2026-0102", age: 42, gender: "Nam", department: "Nội", room: "P1", visitTime: "08:30", visitType: "Khám" };

const PULSE_ALL = ["5710399F", "47A2CC59", "368380E5", "2242ABBD", "4037AC5D", "33F23B9E", "51209852", "638933B1"];
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const textOf = (xml) => unesc([...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
const paraOf = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  return xml.slice(xml.lastIndexOf("<w:p ", at), xml.indexOf("</w:p>", at) + 6);
};
const afterPara = (xml, id, nextId) => {
  const p = paraOf(xml, id);
  const start = xml.indexOf(p) + p.length;
  return xml.slice(start, xml.indexOf(`w14:paraId="${nextId}"`, start));
};

// Các đoạn chữ thường Mục 1: nằm giữa bảng thông tin cá nhân và đoạn neo 22E16BA2
const sec1Rest = (xml) => {
  const end = xml.indexOf(paraOf(xml, "22E16BA2"));
  return textOf(xml.slice(xml.lastIndexOf("</w:tbl>", end), end));
};

function isWellFormedXml(xml) {
  const stack = [];
  const clean = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  for (const m of clean.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)(\s[^<>]*?)?(\/?)>/g)) {
    if (m[4] === "/") continue;
    if (m[1] === "/") { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

function makeData(mergedDraft, caseRecord = CASE) {
  const res = prepareWordTemplateData({
    caseRecord,
    doctorUser: DOCTOR,
    payload: { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] },
  });
  assert.equal(res.ok, true, res.error);
  return res.data;
}

// T131: exportApprovedCaseDocx xuất form BADT mới; test neo mẫu cũ T126 kiểm trên buildMedicalRecordDocxBuffer với đúng bản ghi CA-002 của getCaseForUser
async function exportXml(mergedDraft) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  const realCa002 = getCaseForUser(DOCTOR, "CA-002").body.case;
  const buf = await buildMedicalRecordDocxBuffer(makeData(mergedDraft, realCa002));
  const xml = readZipEntries(buf).find((e) => e.name === "word/document.xml").data.toString("utf8");
  assert.equal(isWellFormedXml(xml), true);
  return xml;
}

describe("T126 — file Word tải về chữ thật đúng form", () => {
  test("1. chế độ mặc định (draft) trả về XML giống hệt mode: 'draft' và còn khung BẢN NHÁP", () => {
    const draft = composeVietYDraft({ caseRecord: CASE, handwritingText: "Áp huyết T: 128/82, P: 131/84 mmHg. pH nước tiểu: 6,0." });
    const data = makeData(draft);
    const defaultXml = fillVietYTemplateXml(TEMPLATE_XML, data);
    const explicitDraft = fillVietYTemplateXml(TEMPLATE_XML, data, { mode: "draft" });
    assert.equal(defaultXml, explicitDraft);
    assert.ok(defaultXml.includes("BẢN NHÁP ·"));
  });

  test("1b. chế độ draft giống từng ký tự với code trước T126 (băm sha256 tính từ code cũ)", () => {
    const ca1 = { id: "CA-001", recordCode: "HS-2026-0101", age: 35, gender: "Nữ", department: "Nội", room: "P1", visitTime: "08:00", visitType: "Khám" };
    const full = [
      "1/ THÔNG TIN CÁ NHÂN", "  Ngày khám: 24/12/2026 | Chiều cao: 1,68 m | Cân nặng: 64 kg",
      "2/ HIỆN TRẠNG BỆNH CHỨNG", "(a) Nguyên nhân đến khám", "- Đau đầu 3 ngày, không rõ giờ? [Nguồn: ghi âm]",
      "(b) Đề nghị của BN", "- Muốn ngủ ngon hơn [Nguồn: ghi âm]", "(c) Bảng Stick", "- (12) Đau đầu [Nguồn: hỏi bệnh]",
      "4/ TỔNG HỢP", "(a) Áp huyết", "  Áp huyết: T: 128/82 / P: 131/84 mmHg | Nhịp tim: T: 72 / P: 74 l/p | SpO2: 97",
      "  YBS kết luận: BN tăng huyết áp độ 1", "(d) Nhiệt lưu", "  Trán: [35,9?]",
      "5/ NỘI NĂNG", "  Định danh mạch viết tay: phù hoạt",
      "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ", "  (0) Ưu tiên cắt nguy cơ [Nguồn: bác sĩ]: ngủ sớm",
    ].join("\n");
    const short = composeVietYDraft({ caseRecord: ca1, handwritingText: "Áp huyết T: 128/82, P: 131/84 mmHg. pH nước tiểu: 6,0." });
    const hash = (draft) => createHash("sha256").update(fillVietYTemplateXml(TEMPLATE_XML, makeData(draft, ca1))).digest("hex");
    // Đổi mẫu .docx hoặc cố ý đổi tờ trên màn hình thì mới được cập nhật 2 giá trị này
    assert.equal(hash(short), "4d52da78d01bb82e1ec25b75f31e9c06bc52ac320b9f4aa581a196badf178619");
    assert.equal(hash(full), "90fca437ff0a77a8323ee5bbb7cbbad35018b29ec1d1c5499239242c48f28ce6");
  });

  test("2. chế độ 'final' không còn chữ 'BẢN NHÁP ·' và '[Nguồn:', 2a/2b/2c/4b/4fg/6 đúng chỗ", async () => {
    const draft = [
      "1/ THÔNG TIN CÁ NHÂN",
      "  Ngày khám: 24/12/2026 | Chiều cao: 1,68 m | Cân nặng: 64 kg",
      "2/ HIỆN TRẠNG BỆNH CHỨNG",
      "(a) Nguyên nhân đến khám",
      "- Đau đầu vùng thái dương 3 ngày. [Nguồn: ghi âm]",
      "(b) Đề nghị của BN",
      "- Muốn ngủ ngon hơn [Nguồn: ghi âm]",
      "(c) Bảng Stick",
      "- (12) Đau đầu [Nguồn: hỏi bệnh]",
      "- (25) Ngủ kém [Nguồn: hỏi bệnh]",
      "4/ TỔNG HỢP",
      "(b) pH",
      "  pH nước tiểu: 6,0 | pH nước bọt: 7,0 [Nguồn: viết tay]",
      "(g) Tóm lược",
      "- Tiền sử đau dạ dày cũ. [Nguồn: bác sĩ]",
      "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ",
      "  (0) Ưu tiên cắt nguy cơ [Nguồn: bác sĩ]: Giảm đau đầu và ổn định giấc ngủ.",
    ].join("\n");
    const xml = await exportXml(draft);
    assert.equal(xml.includes("BẢN NHÁP ·"), false);
    assert.equal(xml.includes("[Nguồn:"), false);
    assert.match(textOf(paraOf(xml, "3CEAE458")), /Nguyên nhân đến khám bệnh:\s*Đau đầu vùng thái dương 3 ngày\./);
    assert.match(textOf(paraOf(xml, "1A46CA2E")), /Ưu tiên điều trị\s*:\s*Muốn ngủ ngon hơn/);
    const sec2c = textOf(afterPara(xml, "28C701C2", "74EA97E4"));
    assert.ok(sec2c.includes("(12) Đau đầu") && sec2c.includes("(25) Ngủ kém"));
    assert.match(textOf(paraOf(xml, "5CB035E5")), /=\s*6,0\s*\(7,00-7,45\), pH nước bọt.*=\s*7,0\s*\(7,00-7,45\).*YBS kết luận = BN máu hướng kiềm \/ máu hướng acid \?\?\?/);
    assert.ok(textOf(afterPara(xml, "55F5A587", "5C40B923")).includes("Tiền sử đau dạ dày cũ."));
    assert.ok(textOf(afterPara(xml, "3A0B5B57", "60BBFA76")).includes("(0) Ưu tiên cắt nguy cơ: Giảm đau đầu và ổn định giấc ngủ."));
  });

  test("3. huyết áp Trái 128/82, Phải 131/84, nhịp tim 72 và 74, SpO2 97: đúng chỗ, không đổi Trái/Phải", async () => {
    const draft = "4/ TỔNG HỢP\n(a) Áp huyết\n  Áp huyết: T: 128/82 / P: 131/84 mmHg | Nhịp tim: T: 72 / P: 74 l/p | SpO2: 97";
    const xml = await exportXml(draft);
    const p4a = textOf(paraOf(xml, "0BEB4B30"));
    assert.match(p4a, /Áp Huyết \[T\s*128\/82\s*\/\s*P\s*131\/84\s*\/\s*mm\/Hg/);
    assert.match(p4a, /nhịp tim = T\s*72\s*\/\s*P\s*74\s*nh\/ph/);
    assert.match(p4a, /SpO2\s*=\s*97\s*\(>95\)/);
    assert.ok(p4a.includes("YBS kết luận"));
    assert.ok(p4a.indexOf("128/82") < p4a.indexOf("131/84"));
    assert.ok(p4a.indexOf("72") < p4a.indexOf("74"));
  });

  test("4. chỉ có huyết áp chung 120/80: T……/ P…… còn nguyên, câu huyết áp nằm ở đoạn dưới", async () => {
    const draft = "4/ TỔNG HỢP\n(a) Áp huyết\n  Áp huyết: 120/80 mmHg | Nhịp tim: [chưa có trong nguồn] | SpO2: [chưa có trong nguồn]";
    const xml = await exportXml(draft);
    const p4a = textOf(paraOf(xml, "0BEB4B30"));
    assert.ok(p4a.includes("T……/ P……/"));
    const below = textOf(afterPara(xml, "0BEB4B30", "5CB035E5"));
    assert.ok(below.includes("Áp huyết: 120/80 mmHg"));
    assert.equal(below.includes("[chưa có"), false);
  });

  test("5. glucose chỉ có mg/dl: chỗ mmol/l còn trống và không tự đổi đơn vị", async () => {
    const draft = "4/ TỔNG HỢP\n(c) Glucose huyết\n  Glucose huyết: 126 mg/dL (mg/dL, chưa quy đổi)";
    const xml = await exportXml(draft);
    const p4c = textOf(paraOf(xml, "6F107AA4"));
    assert.match(p4c, /=\s*\. \. \. \.mmol\/l\s*\/\s*126\s*mg\/dl/);
    assert.ok(p4c.includes("YBS kết luận"));
  });

  test("6. ca trống hoàn toàn: không có ngoặc vuông giữ chỗ do code thêm vào, 8 ô mạch và ô chiều cao trống", () => {
    const emptyCase = { id: "CA-002", recordCode: "HS-2026-0102" };
    const draft = composeVietYDraft({ caseRecord: emptyCase });
    const xml = fillVietYTemplateXml(TEMPLATE_XML, makeData(draft, emptyCase), { mode: "final" });
    assert.equal(isWellFormedXml(xml), true);
    assert.equal(textOf(paraOf(xml, "11EA31B8")), "");
    for (const id of PULSE_ALL) assert.equal(textOf(paraOf(xml, id)), "", id);
    const withoutNameCell = xml.replace(paraOf(xml, "11734588"), "");
    for (const bad of ["[trống]", "[BS điền]", "[BS xác nhận]", "[chưa có", "[chờ ghi âm]", "[Nguồn:", "Phù sác", "Phù đoản"]) {
      assert.equal(withoutNameCell.includes(bad), false, `Còn chữ cấm: ${bad}`);
    }
    assert.equal(textOf(afterPara(xml, "3A0B5B57", "60BBFA76")), GUIDANCE_WARNING);
  });

  test("7. [35,9?] còn nguyên và được tô vàng ở bảng nhiệt và ở đoạn chữ thường", async () => {
    const draft = "2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- Đo nhiệt [35,9?] sáng nay. [Nguồn: viết tay]\n4/ TỔNG HỢP\n(d) Nhiệt lưu\n  Trán: [35,9?]";
    const xml = await exportXml(draft);
    for (const id of ["3CEAE458", "33254030"]) {
      const p = paraOf(xml, id);
      assert.ok(textOf(p).includes("[35,9?]"), id);
      assert.match(p, /<w:highlight w:val="yellow"\/>[\s\S]*?\[35,9\?\]/, id);
    }
  });

  test("8. ký tự <, &, \" không làm hỏng XML; file .docx giải nén lại được và XML hợp lệ", async () => {
    const draft = '2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- Đau < 3 ngày & hay nói "khó thở". [Nguồn: ghi âm]\n- Thêm ý thứ 2 <a & "b">';
    const xml = await exportXml(draft);
    const below = textOf(afterPara(xml, "3CEAE458", "1A46CA2E"));
    assert.ok(below.includes('Đau < 3 ngày & hay nói "khó thở".'));
    assert.ok(below.includes('Thêm ý thứ 2 <a & "b">'));
  });

  test("9. chữ in sẵn từ mục 7 tới mục 12 giống hệt mẫu, giữ cảnh báo và fallback khi mẫu thiếu chỗ trống", async () => {
    const draft = "4/ TỔNG HỢP\n(a) Áp huyết\n  Áp huyết: T: 128/82 / P: 131/84 mmHg | SpO2: 97";
    const xml = await exportXml(draft);
    const from = TEMPLATE_XML.indexOf('<w:p w14:paraId="60BBFA76"');
    const lastText = TEMPLATE_XML.indexOf("</w:p>", TEMPLATE_XML.indexOf('w14:paraId="5401CF76"')) + 6;
    assert.ok(xml.includes(TEMPLATE_XML.slice(from, lastText)));
    // Mẫu thiếu chỗ trống T……/ P…… -> không báo lỗi, không mất số
    const brokenTpl = TEMPLATE_XML.replace("T……/ P……/", "không có chỗ trống");
    const safeXml = fillVietYTemplateXml(brokenTpl, makeData(draft), { mode: "final" });
    assert.equal(isWellFormedXml(safeXml), true);
    const below = textOf(afterPara(safeXml, "0BEB4B30", "5CB035E5"));
    assert.ok(below.includes("128/82") && below.includes("131/84"));
  });

  test("10. 'không có', '—' là dữ liệu thật phải giữ; chỉ bỏ cụm giữ chỗ trong ngoặc vuông", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân", "- Sốt: không có [Nguồn: ghi âm]", "- Dị ứng thuốc: không có", "- Tiền căn mổ: —",
      "- Ghi chú trống: [BS điền]", "- Ghi chú khác: [chưa có trong nguồn]", "  Ghi âm hội thoại: [chờ ghi âm]",
    ].join("\n");
    const below = textOf(afterPara(await exportXml(draft), "3CEAE458", "1A46CA2E"));
    for (const kept of ["Sốt: không có", "Dị ứng thuốc: không có", "Tiền căn mổ: —"]) assert.ok(below.includes(kept), kept);
    // Vòng 3: nhãn ngoài danh sách code sinh thì giữ dòng, in "……"; nhãn do code sinh thì bỏ cả dòng
    for (const kept of ["Ghi chú trống: ……", "Ghi chú khác: ……"]) assert.ok(below.includes(kept), kept);
    for (const bad of ["Ghi âm hội thoại", "[BS điền]", "[chưa có"]) assert.equal(below.includes(bad), false, bad);
  });

  test("11. YBS kết luận / nhận định có chữ bác sĩ thì in dưới mục, chỉ giữ chỗ thì bỏ", async () => {
    const draft = [
      "4/ TỔNG HỢP", "(a) Áp huyết", "  YBS kết luận: BN tăng huyết áp độ 1",
      "(b) pH", "  YBS kết luận: máu hướng acid; theo dõi thêm",
      "(c) Glucose huyết", "  YBS kết luận: [BS điền]",
      "5/ NỘI NĂNG", "  YBS nhận định: can khí uất",
    ].join("\n");
    const xml = await exportXml(draft);
    assert.ok(textOf(afterPara(xml, "0BEB4B30", "5CB035E5")).includes("YBS kết luận: BN tăng huyết áp độ 1"));
    assert.ok(textOf(afterPara(xml, "5CB035E5", "6F107AA4")).includes("YBS kết luận: máu hướng acid; theo dõi thêm"));
    assert.equal(textOf(xml).includes("[BS điền]"), false);
    assert.ok(textOf(xml).includes("YBS nhận định: can khí uất"));
  });

  test("12. cùng một tay có 2 số: không điền ô, in nguyên câu, không mất số nào", async () => {
    for (const line of [
      "Áp huyết: T: 128/82 / T: 130/85 mmHg",
      "Áp huyết: T: 128/82 / P: 131/84 / P: 135/88",
      "Nhịp tim: T: 72 / T: 80 l/p",
    ]) {
      const xml = await exportXml(`4/ TỔNG HỢP\n(a) Áp huyết\n  ${line}`);
      assert.equal(paraOf(xml, "0BEB4B30"), paraOf(TEMPLATE_XML, "0BEB4B30"), line);
      assert.ok(textOf(afterPara(xml, "0BEB4B30", "5CB035E5")).includes(line), line);
    }
  });

  test("13. chữ thường chỉ tô vàng cụm số có '?', câu hỏi bình thường không bị tô", async () => {
    const draft = "2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- BN hỏi có cần kiêng đồ lạnh không?\n- Đo được 35,9? lúc sáng, không rõ giờ";
    const xml = await exportXml(draft);
    const below = afterPara(xml, "3CEAE458", "1A46CA2E");
    const marked = [...below.matchAll(/<w:r>(?:(?!<\/w:r>)[\s\S])*?<w:highlight [\s\S]*?<\/w:r>/g)].map((m) => textOf(m[0]));
    assert.deepEqual(marked, ["35,9?"]);
    assert.ok(textOf(below).includes("Đo được 35,9? lúc sáng, không rõ giờ"));
  });

  test("14. mục 2b không thừa dấu cách trước dấu hai chấm", async () => {
    const xml = await exportXml("2/ HIỆN TRẠNG\n(b) Đề nghị của BN\n- Muốn ngủ ngon hơn [Nguồn: ghi âm]");
    assert.ok(textOf(paraOf(xml, "1A46CA2E")).endsWith("Ưu tiên điều trị: Muốn ngủ ngon hơn"));
  });

  test("15. mẫu có <w:tab/> trước chỗ trống: điền đúng, giữ tab, XML không hỏng", () => {
    const original = paraOf(TEMPLATE_XML, "0BEB4B30");
    const tabbed = original.replace(/<w:r[ >]/g, (m) => `<w:r><w:tab/></w:r>${m}`); // tab đứng trước MỌI run
    const draft = "4/ TỔNG HỢP\n(a) Áp huyết\n  Áp huyết: T: 128/82 / P: 131/84 mmHg | SpO2: 97";
    const xml = fillVietYTemplateXml(TEMPLATE_XML.replace(original, tabbed), makeData(draft), { mode: "final" });
    assert.equal(isWellFormedXml(xml), true);
    const para = paraOf(xml, "0BEB4B30");
    assert.equal(para.split("<w:tab/>").length, tabbed.split("<w:tab/>").length);
    assert.equal(textOf(para).includes("<w:"), false);
    assert.match(textOf(para), /T\s*128\/82\s*\/\s*P\s*131\/84/);
  });

  test("16. Mục 1: phần không có ô trong bảng in thành chữ thường, phần đã vào ô không in lặp, bỏ dòng định danh", async () => {
    const draft = [
      "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)",
      "  Mã ca khám: CA-002 | Mã hồ sơ: HS-2026-0102",
      "  Phiên khám: Khám mới · Phòng 01 · 08:30 · Chuyên khoa: Nội tổng quát",
      "  Ngày khám: 24/12/2026",
      "  Giới tính: Nữ | Tuổi: 43 tuổi | Năm sinh: [chưa có trong nguồn]",
      "  Chiều cao: 1,68 m | Cân nặng: 64 kg | BMI: 22,7 kg/m²",
      "- Nghề nghiệp: giáo viên [Nguồn: ghi âm]",
      "  Họ tên: Người Giả | Điện thoại: [đã che] | Địa chỉ: số 1 đường Giả | Email: [đã che]",
      "2/ HIỆN TRẠNG",
    ].join("\n");
    const xml = await exportXml(draft);
    const before = sec1Rest(xml);
    assert.ok(before.includes("Phiên khám: Khám mới · Phòng 01 · 08:30 · Chuyên khoa: Nội tổng quát"));
    assert.ok(before.includes("Nghề nghiệp: giáo viên"));
    for (const dup of ["Giới tính:", "Cân nặng:", "Chiều cao:", "BMI:", "Ngày khám:", "Tuổi:", "Mã ca khám:", "Mã hồ sơ:", "Người Giả", "đường Giả", "Điện thoại:", "Email:", "[Nguồn:"]) {
      assert.equal(before.includes(dup), false, dup);
    }
  });

  test("17. Mục 1: giá trị bản nháp khác chữ trong ô (bác sĩ sửa) thì vẫn in, không mất chữ", async () => {
    const xml = await exportXml("1/ THÔNG TIN CÁ NHÂN\n  Giới tính: Nam | Tuổi: khoảng 40 | Cân nặng: nhẹ hơn trước\n2/ HIỆN TRẠNG");
    const before = sec1Rest(xml);
    assert.ok(before.includes("Giới tính: Nam | Tuổi: khoảng 40 | Cân nặng: nhẹ hơn trước"));
  });
  test("18. Mục 1: dòng Phiên khám thiếu phòng/chuyên khoa không in các mảnh \"—\"", async () => {
    const xml = await exportXml("1/ THÔNG TIN CÁ NHÂN\n  Phiên khám: Khám · — · — · Chuyên khoa: —\n2/ HIỆN TRẠNG");
    const before = sec1Rest(xml);
    assert.ok(before.includes("Phiên khám: Khám"));
    assert.equal(before.includes("—"), false);
  });
});
