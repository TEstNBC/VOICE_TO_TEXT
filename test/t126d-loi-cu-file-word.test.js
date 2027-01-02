// T126 vòng sửa 2: kiểm chứng hai lỗi cũ của file Word (lọt tên sau nhãn không dấu hai chấm và mất chữ trong/cạnh ngoặc vuông).
// Toàn bộ tên bệnh nhân trong tệp test là tên giả ("Nguyễn Văn Giả", "Lan").

import assert from "node:assert/strict";
import test from "node:test";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { maskLabeledNames } from "../lib/word-export/name-guard.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const DOCTOR_USER = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo Một" };
const CASE_FIXTURE = {
  id: "CA-001", recordCode: "HS-2026-0101", gender: "Nam", age: 42,
  room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới", department: "Nội tổng quát",
};

const extractDocumentXml = (buffer) => readZipEntries(buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
const xmlText = (xml) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

// Lấy lát cắt XML giữa hai điểm neo w14:paraId để xác nhận chữ rơi đúng mục trên mẫu Word
function sliceBetweenAnchors(xml, startId, endId) {
  const from = xml.indexOf(`w14:paraId="${startId}"`);
  const to = xml.indexOf(`w14:paraId="${endId}"`, from);
  assert.ok(from >= 0 && to > from, `Không tìm thấy cặp neo ${startId} -> ${endId}`);
  return xml.slice(from, to);
}

async function exportDraftXml(mergedDraft) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR_USER,
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15", mergedDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  return extractDocumentXml(res.buffer);
}

test("1. Năm dòng ở Lỗi 1 qua exportApprovedCaseDocx: không còn 'Nguyễn Văn Giả', giữ chữ lâm sàng", async () => {
  const draft = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "(a) Nguyên nhân đến khám & diễn biến",
    "- Họ tên Nguyễn Văn Giả, đau đầu 3 ngày",
    "- Họ và tên Nguyễn Văn Giả",
    "- Người bệnh: Nguyễn Văn Giả đau đầu",
    "- Tên Nguyễn Văn Giả",
    "- NGƯỜI BỆNH NGUYỄN VĂN GIẢ",
  ].join("\n");
  const text = xmlText(await exportDraftXml(draft));
  assert.doesNotMatch(text, /nguyễn\s+văn\s+giả/i);
  assert.match(text, /Họ tên \[đã ẩn\], đau đầu 3 ngày/);
  assert.match(text, /Người bệnh: \[đã ẩn\] đau đầu/);
  assert.equal(maskLabeledNames("Họ tên Lan"), "Họ tên [đã ẩn]");
  assert.equal(maskLabeledNames("Tên BN = Lan"), "Tên BN = [đã ẩn]");
  assert.equal(maskLabeledNames("Họ và tên là Nguyễn Văn Giả"), "Họ và tên là [đã ẩn]");
});

test("2. Tên ở mục 3, 4(g), 5, 6 cũng bị ẩn khi xuất Word", async () => {
  const draft = [
    "3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH",
    "- Ghi chú phiếu: Họ tên Nguyễn Văn Giả, gửi kèm sáng nay",
    "4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)",
    "(g) Tiền sử, ưu tiên cắt nguy cơ & ghi chú bác sĩ",
    "- Người bệnh: Nguyễn Văn Giả tiền sử mất ngủ",
    "5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)",
    "- Định danh mạch viết tay: phù hoạt (Tên Nguyễn Văn Giả)",
    "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ (MỤC 6 -> 12)",
    "- (0) Ưu tiên cắt nguy cơ: Họ và tên Nguyễn Văn Giả cần theo dõi sát",
  ].join("\n");
  const text = xmlText(await exportDraftXml(draft));
  assert.doesNotMatch(text, /nguyễn\s+văn\s+giả/i);
  for (const keep of ["gửi kèm sáng nay", "tiền sử mất ngủ", "phù hoạt", "cần theo dõi sát"]) {
    assert.ok(text.includes(keep), `Bị mất chữ lâm sàng: ${keep}`);
  }
});

test("3. Mọi câu trong danh sách không được ẩn nhầm giữ nguyên từng ký tự", () => {
  const safeLines = [
    "Người bệnh: nam 40 tuổi, đau đầu", "Bệnh nhân Nam, 40 tuổi", "BN đau đầu",
    "Bệnh nhân Đau đầu từ sáng", "Tên thuốc Amlodipin", "Bệnh nhân Tăng huyết áp",
    "BN PI thấp", "Tên xét nghiệm HbA1c", "NGƯỜI BỆNH ĐAU ĐẦU",
  ];
  for (const line of safeLines) assert.equal(maskLabeledNames(line), line, `Ẩn nhầm câu: ${line}`);
});

test("4. Ba dòng ở Lỗi 2 (gồm cả 4b, 4c) và Mục 7/ bác sĩ tự gõ xuất đúng mục và tô vàng ngoặc vuông", async () => {
  const draft = [
    "4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)",
    "(a) Áp huyết – Nhịp tim – SpO2",
    "  YBS kết luận: [BS điền: tăng huyết áp độ 1]",
    "(b) pH nước tiểu & pH nước bọt",
    "  YBS kết luận: [BS điền: pH nước tiểu hơi thấp]",
    "(c) Glucose huyết",
    "  YBS kết luận: [BS điền: đường huyết sau ăn]",
    "5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)",
    "  Bảng Lục bộ: Tả thốn phù [BS điền]",
    "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ (MỤC 6 -> 12)",
    "  (1)–(10) Định hướng: [BS điền: theo dõi sát]",
    "  Mục 7/ Nghỉ ngơi 7 ngày, ăn nhạt",
    "  Mục 7/–12/ Phác đồ & hướng dẫn chuẩn Phòng khám Việt Y: [ghép khung chuẩn khi xuất Word]",
  ].join("\n");
  // Kiểm luôn đường đi từ màn hình qua toWordSafeDraft trước khi xuất Word
  const xml = await exportDraftXml(toWordSafeDraft(draft));

  for (const [startId, endId, expected] of [
    ["7C525A25", "7E594522", "YBS kết luận: [BS điền: tăng huyết áp độ 1]"],
    ["5A48A45C", "2FD63DDB", "YBS kết luận: [BS điền: pH nước tiểu hơi thấp]"],
    ["41BE27C1", "37080170", "YBS kết luận: [BS điền: đường huyết sau ăn]"],
  ]) {
    const secXml = sliceBetweenAnchors(xml, startId, endId);
    assert.ok(xmlText(secXml).includes(expected));
    assert.ok(secXml.includes('<w:highlight w:val="yellow"/>'));
  }

  const sec5Xml = sliceBetweenAnchors(xml, "0FB99F1E", "4A8FE6F9");
  assert.ok(xmlText(sec5Xml).includes("Bảng Lục bộ: Tả thốn phù"));

  const sec6Xml = sliceBetweenAnchors(xml, "4D98CB53", "79BD1DF8");
  const sec6Text = xmlText(sec6Xml);
  assert.ok(sec6Text.includes("(1)–(10) Định hướng: [BS điền: theo dõi sát]"));
  assert.ok(sec6Text.includes("Mục 7/ Nghỉ ngơi 7 ngày, ăn nhạt"));
  assert.ok(!sec6Text.includes("ghép khung chuẩn khi xuất Word"));
  assert.ok(sec6Xml.includes('<w:highlight w:val="yellow"/>'));
});

test("5. Nháp mặc định từ composeVietYDraft (rỗng và có dữ liệu): parser và toWordSafeDraft giống hệt trước khi sửa", () => {
  const pickBuckets = (parsed) => ({
    sec1: parsed.sec1, sec2a: parsed.sec2a, sec2b: parsed.sec2b, sec2c: parsed.sec2c,
    sec3Notes: parsed.sec3Notes, sec4a: parsed.sec4a, sec4b: parsed.sec4b, sec4c: parsed.sec4c,
    sec4dLines: parsed.sec4dLines, sec4eLines: parsed.sec4eLines, sec4fg: parsed.sec4fg,
    sec5: parsed.sec5, sec6: parsed.sec6, skip: parsed.skip,
  });

  const emptyDraft = composeVietYDraft({ caseRecord: CASE_FIXTURE });
  const emptyExpected = {
    sec1: [
      "Mã ca khám: CA-001 | Mã hồ sơ: HS-2026-0101",
      "Phiên khám: Khám mới · Phòng 01 · 08:30 · Chuyên khoa: Nội tổng quát",
      "Giới tính: Nam | Tuổi: 42 tuổi | Năm sinh: [chưa có trong nguồn]",
      "Chiều cao: [chưa có trong nguồn] | Cân nặng: [chưa có trong nguồn] | BMI: [chưa có trong nguồn]",
    ],
    sec2a: ["[chưa có ý tóm tắt từ ghi âm/viết tay]", "Ghi âm hội thoại: [chờ ghi âm]"],
    sec2b: ["[BS điền]"],
    sec2c: ["[BS đánh dấu trên mẫu Word / chưa có dữ liệu Stick]"],
    sec3Notes: ["Chưa đính kèm phiếu xét nghiệm / thẻ máy phân tích."],
    sec4a: ["Áp huyết: [chưa có trong nguồn] | Nhịp tim: [chưa có trong nguồn] | SpO2: [chưa có trong nguồn]"],
    sec4b: ["pH nước tiểu: [chưa có trong nguồn] | pH nước bọt: [chưa có trong nguồn]"],
    sec4c: ["Glucose huyết: [chưa có trong nguồn]"],
    sec4dLines: [
      "Trán (36,50–36,90°C): [chưa có trong nguồn]",
      "Lòng bàn tay (36,00–36,40°C): [chưa có trong nguồn]",
      "Lòng bàn chân (35,70–36,00°C): [chưa có trong nguồn]",
    ],
    sec4eLines: ["Chưa ghi nhận bảng PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7)."],
    sec4fg: ["[BS điền khi thăm khám]", "[chưa có trong nguồn]"],
    sec5: ["Định danh mạch viết tay: [chưa có trong nguồn]"],
    sec6: ["(0) Ưu tiên cắt nguy cơ: [BS điền]"],
    skip: [],
  };
  assert.equal(toWordSafeDraft(emptyDraft), emptyDraft);
  assert.deepEqual(pickBuckets(parseDraftForVietYTemplate(emptyDraft.split("\n"))), emptyExpected);

  const dataDraft = composeVietYDraft({
    caseRecord: CASE_FIXTURE,
    speechText: "Ho khan 3 ngày, không sốt.",
    handwritingText: "Áp huyết T: 120/80, P: 118/78 mmHg; pH nước tiểu: 6,0; Glucose huyết: 5,2 mmol/l; Mạch: phù hoạt.",
    doctorNote: "Theo dõi triệu chứng ho khan.",
    bulletDraft: "- Ho khan 3 ngày [Nguồn: ghi âm]\n- Theo dõi triệu chứng [Nguồn: bác sĩ]\n- Bạch cầu: 11,2 G/L [Nguồn: xét nghiệm]",
    computedLabs: [{ name: "Bạch cầu (WBC)", value: "11,2", unit: "G/L", reference: "4,0–10,0", flag: "high" }],
  });
  assert.equal(toWordSafeDraft(dataDraft), dataDraft);
  assert.deepEqual(pickBuckets(parseDraftForVietYTemplate(dataDraft.split("\n"))), {
    ...emptyExpected,
    sec2a: ["- Ho khan 3 ngày [Nguồn: ghi âm]"],
    sec3Notes: ["Tổng quan: 1 chỉ số (1 bất thường (1 cao)) | Mức lệch cao nhất: 20%; xếp nhóm lệch mạnh nhất lên đầu."],
    sec4a: ["Áp huyết: T: 120/80 / P: 118/78 mmHg | Nhịp tim: [chưa có trong nguồn] | SpO2: [chưa có trong nguồn]"],
    sec4b: ["pH nước tiểu: 6,0 | pH nước bọt: [chưa có trong nguồn]"],
    sec4c: ["Glucose huyết: 5,2 mmol/l"],
    sec4fg: ["[BS điền khi thăm khám]", "- Theo dõi triệu chứng [Nguồn: bác sĩ]"],
    sec5: ["Định danh mạch viết tay: phù hoạt"],
  });
});

test("6. Dòng 60.000 ký tự qua maskLabeledNames hoàn tất dưới 1 giây", () => {
  const longLines = [
    `Họ tên${" ".repeat(60000)}đau đầu`,
    `${"BN ".repeat(20000)}đau đầu`,
    `${"đau đầu ".repeat(7500)}Họ tên Nguyễn Văn Giả`,
  ];
  const t0 = performance.now();
  const results = longLines.map((line) => maskLabeledNames(line));
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 1000, `Quá chậm: ${elapsed.toFixed(1)}ms`);
  assert.ok(results[2].endsWith("Họ tên [đã ẩn]"));
  assert.doesNotMatch(results[2], /Nguyễn Văn Giả/);
});
