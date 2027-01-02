// T126 vòng 2: kiểm chứng luật che tên nhãn mạnh/nhãn yếu có dấu, xem trước khớp Word và nhãn Bảng Lục bộ.
// Toàn bộ tên bệnh nhân trong tệp test là tên giả.

import assert from "node:assert/strict";
import test from "node:test";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { maskLabeledNames } from "../lib/word-export/name-guard.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { shouldSkipDraftLine } from "../lib/word-export/viet-y-draft-parser-helpers.js";
import { isBlankLine } from "../lib/word-export/viet-y-placeholder.js";
import { buildPreviewData } from "../lib/word-preview/preview-data.js";

const DOCTOR_USER = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo Một" };
const CASE_FIXTURE = {
  id: "CA-001", recordCode: "HS-2026-0101", gender: "Nam", age: 42,
  room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới", department: "Nội tổng quát",
};

const extractDocumentXml = (buffer) => readZipEntries(buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
const xmlText = (xml) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

function sliceBetweenAnchors(xml, startId, endId) {
  const from = xml.indexOf(`w14:paraId="${startId}"`);
  const to = xml.indexOf(`w14:paraId="${endId}"`, from);
  assert.ok(from >= 0 && to > from, `Không tìm thấy cặp neo ${startId} -> ${endId}`);
  return xml.slice(from, to);
}

test("1-2. Mọi câu lâm sàng và phủ định phải giữ nguyên từng ký tự qua maskLabeledNames", () => {
  const keepLines = [
    "NGƯỜI BỆNH CAO HUYẾT ÁP", "BN TIỀN SỬ THA", "BN HO KHAN 3 ngày", "BN HO RA MÁU",
    "BN UNG THƯ PHỔI", "BN THỞ KHÓ", "BN THAI KỲ", "BN ĐÔNG MÁU KÉM",
    "BN TỪ CHỐI THUỐC", "BN ĐO HA", "BN TIỀN ĐÌNH", "NGƯỜI BỆNH THIẾU MÁU",
    "BN LÝ DO KHÁM", "Người bệnh Tăng Huyết Áp", "Người bệnh: Đái Tháo Đường type 2",
    "Người bệnh: Đau Đầu, Chóng Mặt", "Người bệnh Helicobacter Pylori dương tính",
    "Người bệnh Mạch Trầm Nhược", "Người bệnh Cao Tuổi", "Tên: Panadol Extra 2 viên",
    "Tên Amlodipin Stada 5mg", "Tên Thuốc Amlodipin", "Tên Huyệt Hợp Cốc",
    "Tên: Túc Tam Lý", "Tên: Đương Quy", "Họ tên Không có", "Họ tên Chưa rõ",
    "Tên người bệnh Đau đầu 3 ngày", "Người bệnh: nam 40 tuổi, đau đầu",
    "Bệnh nhân Nam, 40 tuổi", "BN đau đầu", "Bệnh nhân Đau đầu từ sáng",
    "Tên thuốc Amlodipin", "Bệnh nhân Tăng huyết áp", "BN PI thấp",
    "Tên xét nghiệm HbA1c", "NGƯỜI BỆNH ĐAU ĐẦU", "Họ tên [BS điền]",
  ];
  for (const line of keepLines) assert.equal(maskLabeledNames(line), line, `Ẩn nhầm: ${line}`);
});

test("3. Mọi kiểu tên ở mục 3 (IN HOA, chữ cái đơn, gạch nối, ngoặc, nháy, xưng hô, 6 từ, dấu ngăn Unicode) đều bị ẩn sạch", () => {
  const cases = [
    ["Họ tên NGUYỄN VĂN GIẢ, đau đầu", "Họ tên [đã ẩn], đau đầu"],
    ["Người bệnh: NGUYỄN VĂN GIẢ", "Người bệnh: [đã ẩn]"],
    ["Tên BN ĐỖ ĐÌNH ĐẠT", "Tên BN [đã ẩn]"],
    ["Họ và tên bệnh nhân NGUYỄN VĂN GIẢ", "Họ và tên bệnh nhân [đã ẩn]"],
    ["BN HỒ VĂN GIẢ", "BN [đã ẩn]"],
    ["BN CAO VĂN GIẢ", "BN [đã ẩn]"],
    ["BN LÝ THỊ GIẢ", "BN [đã ẩn]"],
    ["Họ tên Lê Thị Ý Nhi", "Họ tên [đã ẩn]"],
    ["Họ tên Nguyễn Văn-Giả", "Họ tên [đã ẩn]"],
    ["Họ tên Nguyễn V. Giả", "Họ tên [đã ẩn]"],
    ["Họ tên (Nguyễn Văn Giả)", "Họ tên ([đã ẩn])"],
    ["Họ tên [Nguyễn Văn Giả]", "Họ tên [[đã ẩn]]"],
    ["Người bệnh - Nguyễn Văn Giả", "Người bệnh - [đã ẩn]"],
    ['Tên "Nguyễn Văn Giả"', 'Tên "[đã ẩn]"'],
    ["Người bệnh nam Nguyễn Văn Giả", "Người bệnh nam [đã ẩn]"],
    ["Người bệnh ông Nguyễn Văn Giả", "Người bệnh ông [đã ẩn]"],
    ["Người bệnh bà Trần Thị Giả", "Người bệnh bà [đã ẩn]"],
    ["HỌ TÊN LAN", "HỌ TÊN [đã ẩn]"],
    ["Họ tên Y Blô Niê", "Họ tên [đã ẩn]"],
    ["Họ tên Nguyễn Hoàng Bảo Minh Thiên Giả", "Họ tên [đã ẩn]"],
    ["Người bệnh Nguyễn Văn Giả Đau đầu", "Người bệnh [đã ẩn] Đau đầu"],
    ["Họ tên\u00a0Nguyễn\u202fVăn\u2003Giả", "Họ tên\u00a0[đã ẩn]"],
    ["Họ tên\u200bNguyễn Văn Giả", "Họ tên\u200b[đã ẩn]"],
    ["Họ tên Nguyễn Văn Giả, đau đầu 3 ngày", "Họ tên [đã ẩn], đau đầu 3 ngày"],
    ["Họ và tên Nguyễn Văn Giả", "Họ và tên [đã ẩn]"],
    ["Người bệnh: Nguyễn Văn Giả đau đầu", "Người bệnh: [đã ẩn] đau đầu"],
    ["Tên Nguyễn Văn Giả", "Tên [đã ẩn]"],
    ["NGƯỜI BỆNH NGUYỄN VĂN GIẢ", "NGƯỜI BỆNH [đã ẩn]"],
  ];
  for (const [input, expected] of cases) assert.equal(maskLabeledNames(input), expected, `Sai với: ${input}`);
});

test("4. Màn hình xem trước (buildPreviewData) và file Word tải về ẩn tên giống hệt nhau", async () => {
  const draft = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "(a) Nguyên nhân đến khám & diễn biến",
    "- Họ tên NGUYỄN VĂN GIẢ, đau đầu 3 ngày",
    "- Người bệnh: NGUYỄN VĂN GIẢ",
    "- BN HỒ VĂN GIẢ khai khó ngủ",
    "- Họ tên Lê Thị Ý Nhi",
    "- NGƯỜI BỆNH CAO HUYẾT ÁP",
    "- BN LÝ DO KHÁM mệt mỏi",
  ].join("\n");

  const preview = buildPreviewData({ mergedDraft: draft, currentCase: CASE_FIXTURE, labItems: [] });
  const safeDraft = toWordSafeDraft(draft);
  const prepared = prepareWordTemplateData({
    caseRecord: CASE_FIXTURE,
    doctorUser: DOCTOR_USER,
    payload: { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15", mergedDraft: safeDraft, labItems: [] },
  });
  assert.equal(prepared.ok, true);
  assert.deepEqual(preview.draftLines, prepared.data.draftLines);
  assert.deepEqual(preview.parsedDraft.sec2a, prepared.data.parsedDraft.sec2a);

  const res = await exportApprovedCaseDocx({
    user: DOCTOR_USER,
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15", mergedDraft: safeDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  const docText = xmlText(extractDocumentXml(res.buffer));
  const previewJoined = preview.parsedDraft.sec2a.join("\n");

  for (const leaked of [/nguyễn\s+văn\s+giả/i, /hồ\s+văn\s+giả/i, /lê\s+thị\s+ý\s+nhi/i]) {
    assert.doesNotMatch(previewJoined, leaked);
    assert.doesNotMatch(docText, leaked);
  }
  for (const kept of ["Họ tên [đã ẩn], đau đầu 3 ngày", "BN [đã ẩn] khai khó ngủ", "NGƯỜI BỆNH CAO HUYẾT ÁP", "BN LÝ DO KHÁM mệt mỏi"]) {
    assert.ok(previewJoined.includes(kept), `Xem trước thiếu: ${kept}`);
    assert.ok(docText.includes(kept), `File Word thiếu: ${kept}`);
  }
});

test("5. Mục 5 giữ 'Bảng Lục bộ (Tả thốn phù): [BS điền]' và vẫn bỏ đúng nhãn code sinh", async () => {
  assert.equal(isBlankLine("Bảng Lục bộ (Tả thốn phù): [BS điền]"), false);
  assert.equal(shouldSkipDraftLine("sec5", "Bảng Lục bộ (Tả thốn phù): [BS điền]"), false);
  assert.equal(isBlankLine("Bảng Lục bộ: [BS điền]"), true);
  assert.equal(isBlankLine("Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]"), true);
  assert.equal(shouldSkipDraftLine("sec5", "Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]"), true);

  const draft = [
    "5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)",
    "  Bảng Lục bộ (Tả thốn phù): [BS điền]",
    "  Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]",
  ].join("\n");
  const res = await exportApprovedCaseDocx({
    user: DOCTOR_USER,
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15", mergedDraft: toWordSafeDraft(draft), labItems: [] },
  });
  assert.equal(res.status, 200);
  const sec5Text = xmlText(sliceBetweenAnchors(extractDocumentXml(res.buffer), "55F5A587", "5C40B923"));
  assert.ok(sec5Text.includes("Bảng Lục bộ (Tả thốn phù):"), `Mục 5 bị mất dòng: ${sec5Text}`);
  assert.ok(!sec5Text.includes("Thốn – Quan – Xích Trái/Phải"));
});

test("6. Hiệu năng: dòng 60.000 ký tự qua maskLabeledNames hoàn tất dưới 1 giây", () => {
  const longLines = [
    `Họ${" ".repeat(60000)}đau đầu`,
    `Họ tên${"\u00a0".repeat(60000)}đau đầu`,
    `${"BN ".repeat(20000)}đau đầu`,
    `${"đau đầu ".repeat(7500)}Họ và tên bệnh nhân NGUYỄN VĂN GIẢ`,
  ];
  const t0 = performance.now();
  const results = longLines.map((line) => maskLabeledNames(line));
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 1000, `Quá chậm: ${elapsed.toFixed(1)}ms`);
  assert.ok(results[3].endsWith("Họ và tên bệnh nhân [đã ẩn]"));
  assert.doesNotMatch(results[3], /NGUYỄN VĂN GIẢ/);
});
