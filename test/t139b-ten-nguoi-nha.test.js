// Test T139 lỗi 3: che tên sau nhãn Người nhà/Thân nhân/Người thân/Người đưa đến/Người liên hệ
// kèm từ chỉ quan hệ, kiểm qua maskLabeledNames, exportApprovedCaseDocx (Mục 1, 2, 4g, 5, 6) và buildPreviewData (dữ liệu giả)
import assert from "node:assert/strict";
import test from "node:test";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { maskLabeledNames } from "../lib/word-export/name-guard.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { buildPreviewData } from "../lib/word-preview/preview-data.js";

const DOCTOR_USER = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo Một" };
const CASE_FIXTURE = {
  id: "CA-001", recordCode: "HS-2026-0101", gender: "Nam", age: 42,
  room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới", department: "Nội tổng quát",
};

const extractDocumentXml = (buffer) => readZipEntries(buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
const xmlText = (xml) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

async function exportDocText(draft) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR_USER,
    body: {
      caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15",
      mergedDraft: toWordSafeDraft(draft), labItems: [],
    },
  });
  assert.equal(res.status, 200);
  return xmlText(extractDocumentXml(res.buffer));
}

// 1. Các câu bắt buộc ẩn tên và giữ nguyên chữ còn lại + từ chỉ quan hệ
test("T139 lỗi 3a: ẩn tên sau các nhãn người nhà và giữ nguyên từ quan hệ cùng phần chữ còn lại", async (t) => {
  const cases = [
    ["Người nhà: Nguyễn Văn Giả", "Người nhà: [đã ẩn]"],
    ["Người nhà Nguyễn Văn Giả đưa đến", "Người nhà [đã ẩn] đưa đến"],
    ["Người nhà: con trai Lê Văn Giả đưa đến", "Người nhà: con trai [đã ẩn] đưa đến"],
    ["Người thân: Lê Thị Giả", "Người thân: [đã ẩn]"],
    ["Thân nhân: Trần Văn Giả", "Thân nhân: [đã ẩn]"],
    ["Người đưa đến: Phạm Thị Giả", "Người đưa đến: [đã ẩn]"],
    ["Người liên hệ: Đặng Văn Giả", "Người liên hệ: [đã ẩn]"],
  ];
  const kinships = [
    "con trai", "con gái", "con", "vợ", "chồng", "mẹ", "bố", "ba", "cha", "anh", "chị", "em", "cháu", "ông", "bà",
  ];
  for (const k of kinships) {
    cases.push([`Người nhà: ${k} Lê Văn Giả đưa đến`, `Người nhà: ${k} [đã ẩn] đưa đến`]);
  }
  for (const [input, expected] of cases) {
    await t.test(`ẩn: ${input}`, () => assert.equal(maskLabeledNames(input), expected));
  }
});

// 2. Các câu lâm sàng/mô tả phải giữ nguyên từng chữ
test("T139 lỗi 3b: giữ nguyên từng chữ các câu không phải tên người", async (t) => {
  const keepLines = [
    "Người nhà: mẹ bị THA",
    "Người nhà: COPD, ĐTĐ",
    "NGƯỜI NHÀ TỪ CHỐI MỔ",
    "Người nhà đưa đến vì đau đầu",
    "Người nhà: mẹ tăng huyết áp, bố đái tháo đường",
  ];
  for (const line of keepLines) {
    await t.test(`giữ: ${line}`, () => assert.equal(maskLabeledNames(line), line));
  }
});

// 3. Kiểm qua exportApprovedCaseDocx ở Mục 2, 4(g), 5, 6 và qua buildPreviewData
test("T139 lỗi 3c: exportApprovedCaseDocx và buildPreviewData ẩn tên người nhà ở Mục 2, 4(g), 5, 6 và giữ câu hợp lệ", async () => {
  const draft = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "(a) Nguyên nhân đến khám & diễn biến",
    "- Người nhà: Nguyễn Văn Giả",
    "- Người nhà: mẹ bị THA",
    "- Người nhà đưa đến vì đau đầu",
    "4/ BỘ TỨ CHUẨN KCB VIỆT Y",
    "(g) Tiền sử, ưu tiên cắt nguy cơ",
    "- Người nhà: con trai Lê Văn Giả đưa đến",
    "- Người nhà: mẹ tăng huyết áp, bố đái tháo đường",
    "5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)",
    "- Thân nhân: Trần Thị Giả cung cấp sổ khám cũ",
    "- Người nhà: COPD, ĐTĐ",
    "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ",
    "- Người liên hệ: Phạm Văn Giả theo dõi tại nhà",
    "- NGƯỜI NHÀ TỪ CHỐI MỔ",
  ].join("\n");

  const preview = buildPreviewData({ mergedDraft: draft, currentCase: CASE_FIXTURE, labItems: [] });
  const previewText = preview.draftLines.join("\n");
  const docText = await exportDocText(draft);

  const leakedNames = [/nguyễn\s+văn\s+giả/i, /lê\s+văn\s+giả/i, /trần\s+thị\s+giả/i, /phạm\s+văn\s+giả/i];
  for (const re of leakedNames) {
    assert.doesNotMatch(previewText, re, `Xem trước lọt tên: ${re}`);
    assert.doesNotMatch(docText, re, `File Word lọt tên: ${re}`);
  }
  const mustKeep = [
    "Người nhà: [đã ẩn]",
    "Người nhà: con trai [đã ẩn] đưa đến",
    "Thân nhân: [đã ẩn] cung cấp sổ khám cũ",
    "Người liên hệ: [đã ẩn] theo dõi tại nhà",
    "Người nhà: mẹ bị THA",
    "Người nhà đưa đến vì đau đầu",
    "Người nhà: mẹ tăng huyết áp, bố đái tháo đường",
    "Người nhà: COPD, ĐTĐ",
    "NGƯỜI NHÀ TỪ CHỐI MỔ",
  ];
  for (const s of mustKeep) {
    assert.ok(previewText.includes(s), `Xem trước thiếu: ${s}`);
    assert.ok(docText.includes(s), `File Word thiếu: ${s}`);
  }
});

// 4. Mục 1: tên người nhà vẫn không lọt và "Người nhà: mẹ bị THA" vẫn in
test("T139 lỗi 3d: ở Mục 1, tên người nhà vẫn không lọt và 'Người nhà: mẹ bị THA' vẫn in", async () => {
  const draft = [
    "1/ THÔNG TIN CÁ NHÂN",
    "  Người nhà: Nguyễn Văn Giả",
    "  Người nhà: con trai Lê Văn Giả",
    "  Người nhà: mẹ bị THA",
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "- Đau đầu nhẹ",
  ].join("\n");

  const preview = buildPreviewData({ mergedDraft: draft, currentCase: CASE_FIXTURE, labItems: [] });
  const previewSec1 = preview.parsedDraft.sec1.join("\n");
  const docText = await exportDocText(draft);

  for (const re of [/nguyễn\s+văn\s+giả/i, /lê\s+văn\s+giả/i]) {
    assert.doesNotMatch(previewSec1, re);
    assert.doesNotMatch(docText, re);
  }
  assert.ok(!docText.includes("Người nhà: [đã ẩn]"));
  assert.ok(!docText.includes("Người nhà: con trai [đã ẩn]"));
  assert.ok(previewSec1.includes("Người nhà: mẹ bị THA"));
  assert.ok(docText.includes("Người nhà: mẹ bị THA"));
});

// 5. Hiệu năng: dòng 60.000 ký tự qua maskLabeledNames dưới 1 giây
test("T139 lỗi 3e hiệu năng: dòng 60.000 ký tự với nhãn người nhà chạy dưới 1 giây", () => {
  const longLines = [
    `Người${" ".repeat(60000)}đau đầu`,
    `Người đưa${" ".repeat(60000)}đau đầu`,
    `${"Người nhà ".repeat(6000)}mẹ bị THA`,
    `${"đau đầu ".repeat(7500)}Người nhà: con trai Lê Văn Giả đưa đến`,
  ];
  const t0 = performance.now();
  const out = longLines.map((line) => maskLabeledNames(line));
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 1000, `quá chậm: ${elapsed.toFixed(1)}ms`);
  assert.ok(out[3].endsWith("Người nhà: con trai [đã ẩn] đưa đến"));
  assert.doesNotMatch(out[3], /Lê Văn Giả/);
});
