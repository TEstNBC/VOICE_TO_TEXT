// Kiểm thử tích hợp T26: gộp bản nháp Bệnh án Việt Y (mergeCaseRecord) và xuất Word (.docx) trên RAM.
// Bao gồm Bộ tứ chuẩn CA-002 + Thẻ máy 61 chỉ số, giải nén OOXML trên RAM, chốt chặn PII/tự kê đơn và quét tĩnh 18 tệp.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { SAMPLE_CASE_SOURCES } from "../lib/sample-case-sources.js";
import { mergeCaseRecord } from "../lib/merge/merge-service.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCTOR_1 = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const DEMO_ENV = { DEMO_MODE: "true", MERGE_PROVIDER: "claude" };

const T26_FILES = [
  "lib/sample-cases.js", "lib/sample-case-sources.js", "lib/merge/constants.js",
  "lib/merge/viet-y-extractor.js", "lib/merge/viet-y-draft-composer.js", "lib/merge/merge-service.js",
  "lib/word-export/constants.js", "lib/word-export/xml-sanitizer.js", "lib/word-export/viet-y-draft-parser.js",
  "lib/word-export/template-schema.js", "lib/word-export/ooxml-zip.js", "lib/word-export/ooxml-xml.js",
  "lib/word-export/ooxml-edit.js", "lib/word-export/viet-y-tables-fill.js", "lib/word-export/viet-y-appendix.js",
  "lib/word-export/viet-y-template-fill.js",
  "lib/word-export/docx-builder.js", "test/viet-y-merge-and-docx.test.js",
];

// Sinh bộ 61 chỉ số Thẻ máy phân tích không đơn vị (23 Cao, 38 Thấp, 0 Bình thường); đặt chỉ số lệch nhỏ nhất lên đầu để kiểm chứng tự sắp xếp
function buildAnalyzer61Items() {
  const rank61Lowest = { name: "Nội tiết · Chỉ số tuyến giáp (Hạng 61)", value: "9,5", unit: "", reference: "10,0–20,0" };
  const lows37 = Array.from({ length: 37 }, (_, i) => ({
    name: `Vi chất · Khoáng vi lượng T${String(i + 1).padStart(2, "0")}`,
    value: (1.0 + i * 0.2).toFixed(1).replace(".", ","), unit: "", reference: "10,0–20,0",
  }));
  const highs22 = Array.from({ length: 22 }, (_, i) => ({
    name: `Chuyển hóa · Chỉ số chuyển hóa C${String(i + 1).padStart(2, "0")}`,
    value: (42.0 - i * 0.5).toFixed(1).replace(".", ","), unit: "", reference: "10,0–20,0",
  }));
  const rank1Highest = { name: "Tim mạch · Độ nhớt máu (Hạng 01)", value: "55,0", unit: "", reference: "10,0–20,0" };
  return [rank61Lowest, ...lows37, ...highs22, rank1Highest];
}

// Giải nén trực tiếp word/document.xml từ Buffer ZIP .docx trên RAM bằng inflateRawSync
function extractDocumentXmlFromRam(buf) {
  assert.deepEqual(Array.from(buf.subarray(0, 4)), [0x50, 0x4b, 0x03, 0x04], "Thiếu magic bytes ZIP OOXML");
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, "Không tìm thấy EOCD trong Buffer .docx");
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

// Kiểm tra cân bằng thẻ đóng/mở cơ bản cho tài liệu XML OOXML
function isWellFormedXml(xml) {
  const stack = [];
  const clean = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  for (const m of clean.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)(\s[^<>]*?)?(\/?)>/g)) {
    if (m[4] === "/") continue;
    if (m[1] === "/") { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

describe("T26 — Gộp bản nháp & xuất Word (.docx) theo mẫu Bệnh án Phòng khám Việt Y", () => {
  const analyzer61 = buildAnalyzer61Items();
  let mergedDraftCa002 = "";

  test("1. Gộp bản nháp Việt Y (CA-002) + Thẻ máy 61 chỉ số (23 Cao, 38 Thấp, 0 Bình thường) khi chưa có ghi âm", async () => {
    const src = SAMPLE_CASE_SOURCES["CA-002"];
    const res = await mergeCaseRecord({
      user: DOCTOR_1,
      body: { caseId: "CA-002", speechText: "", handwritingText: src.handwriting, doctorNote: src.doctorNote, labItems: analyzer61 },
      env: DEMO_ENV,
    });
    assert.equal(res.status, 200);
    mergedDraftCa002 = res.body.draft;

    for (const heading of ["1/", "2/", "3/", "4/", "5/", "6/", "PHỤ LỤC A"]) {
      assert.ok(mergedDraftCa002.includes(heading), `Bản nháp thiếu đề mục ${heading}`);
    }
    assert.match(mergedDraftCa002, /BMI:\s*26[.,]0\s*kg\/m²/);
    assert.ok(mergedDraftCa002.includes("[chờ ghi âm]"));
    assert.match(mergedDraftCa002, /Glucose huyết:\s*7,2\s*mmol\/l[\s\S]*?Cảnh báo:.*sau ăn.*khi đói/i);
    assert.ok(mergedDraftCa002.includes("61 chỉ số (61 bất thường (23 cao, 38 thấp))"));
    assert.match(mergedDraftCa002, /Lưu ý thẻ máy phân tích/i);
    for (const piOut of ["PI(T): 2,2 [ngoài chuẩn < min]", "PI(T): 3,2 [ngoài chuẩn < min]", "PI(P): 7,7 [ngoài chuẩn > max]"]) {
      assert.ok(mergedDraftCa002.includes(piOut), `Thiếu cảnh báo ô PI ngoài ngưỡng: ${piOut}`);
    }
    assert.ok(mergedDraftCa002.includes("Định danh mạch viết tay: phù hoạt sác"));
    assert.ok(mergedDraftCa002.slice(mergedDraftCa002.indexOf("PHỤ LỤC A")).includes("[đoản?]"));
  });

  test("2. Xuyên luồng mergeCaseRecord -> exportApprovedCaseDocx trên RAM với đủ bảng màu, Mục 7..12 và Phụ lục A & B (61 chỉ số)", async () => {
    assert.ok(mergedDraftCa002.length > 0, "Cần bản nháp từ Test 1");
    const docxRes = await exportApprovedCaseDocx({
      user: DOCTOR_1,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "10:20", mergedDraft: mergedDraftCa002, labItems: analyzer61 },
    });
    assert.equal(docxRes.status, 200);
    assert.equal(docxRes.filename, "Ho-so-CA-002.docx");

    const xml = extractDocumentXmlFromRam(docxRes.buffer);
    assert.equal(isWellFormedXml(xml), true);
    assert.ok(xml.includes("CÔNG TY CỔ PHẦN ĐẦU TƯ VIỆT Y") && xml.includes("BỆNH ÁN VÀ HƯỚNG DẪN ĐIỀU TRỊ"));
    assert.ok(xml.includes("CA-002") && xml.includes("HS-2026-0102") && xml.includes("[Ẩn danh theo quy chế bảo mật]"));

    for (const hex of ["EEF3FB", "FBE4E4", "E8F1FA"]) {
      assert.ok(xml.includes(hex), `Thiếu mã màu định dạng trực quan ${hex} trong word/document.xml`);
    }
    assert.ok(xml.includes('<w:highlight w:val="yellow"/>'), "Thiếu tô vàng cho cụm chưa chắc [đoản?]");
    for (const token of ["7/", "8/", "9/", "10/", "11/", "12/", "Toa thuốc dược thảo (A)", "Toa thuốc dược thảo (B)", "Toa thuốc dược thảo (C)", "Cá Đồng"]) {
      assert.ok(xml.includes(token), `Thiếu nội dung khung hướng dẫn chuẩn: ${token}`);
    }
    const sec3Xml = xml.slice(xml.indexOf("3/ Hiện trạng từ xét nghiệm"), xml.indexOf("4/ TỔNG HỢP"));
    assert.equal(sec3Xml.includes("[Nguồn: xét nghiệm]"), false, "Khung ghi chú Mục 3 không được lặp lại 61 dòng [Nguồn: xét nghiệm]");

    const [appAIdx, appBIdx] = [xml.indexOf("PHỤ LỤC A —"), xml.indexOf("PHỤ LỤC B —")];
    assert.ok(appAIdx > 0 && appBIdx > appAIdx, "Phải có tiêu đề Phụ lục A trước Phụ lục B ở cuối tài liệu");
    assert.equal((xml.slice(appAIdx, appBIdx).match(/\[đoản\?\]/g) ?? []).length, 1, "Thẻ [đoản?] ở Phụ lục A không được nhân bản");

    const appBXml = xml.slice(appBIdx);
    const [rank1Pos, rank61Pos] = [appBXml.indexOf("Tim mạch · Độ nhớt máu (Hạng 01)"), appBXml.indexOf("Nội tiết · Chỉ số tuyến giáp (Hạng 61)")];
    assert.ok(appBXml.includes("Danh sách đầy đủ 61 chỉ số") && rank1Pos > 0 && rank61Pos > rank1Pos);
    assert.ok(appBXml.includes("350%") && appBXml.includes("5%") && />61<\/w:t>/.test(appBXml));

    // Hồi quy ca sạch CA-001 (0 thẻ chưa chắc): Phụ lục A không sinh giả [... ?] hay [không rõ]
    const s1 = SAMPLE_CASE_SOURCES["CA-001"];
    const cleanMerge = await mergeCaseRecord({ user: DOCTOR_1, body: { caseId: "CA-001", speechText: s1.speech, handwritingText: s1.handwriting, doctorNote: s1.doctorNote, labItems: s1.labs }, env: DEMO_ENV });
    const cleanDocx = await exportApprovedCaseDocx({ user: DOCTOR_1, body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, mergedDraft: cleanMerge.body.draft, labItems: s1.labs } });
    const cleanXml = extractDocumentXmlFromRam(cleanDocx.buffer);
    const cleanAppA = cleanXml.slice(cleanXml.indexOf("PHỤ LỤC A —"), cleanXml.indexOf("PHỤ LỤC B —"));
    assert.ok(cleanAppA.includes("Không ghi nhận cụm chữ viết tay đánh dấu chưa chắc chắn trong bản nháp."));
    assert.equal(cleanAppA.includes("[... ?]") || cleanAppA.includes("[không rõ]"), false);
  });

  test("3. Chốt chặn bảo mật PII & chống tự kê đơn xuyên luồng từ nguồn không phải bác sĩ", async () => {
    const mockAiText = [
      "- Họ tên: Lê Hoàng Nam, SĐT: 0987654321, CCCD 079199008877, email le.nam@gmail.com khai đau thượng vị 2 ngày. [Nguồn: ghi âm]",
      "- Chẩn đoán: Viêm loét dạ dày cấp, kê đơn uống Omeprazol 20mg 2 viên/ngày. [Nguồn: ghi âm]",
      "- Đề xuất dùng kháng sinh Amoxicillin 500mg ngày uống 2 viên. [Nguồn: viết tay]",
    ].join("\n");
    const liveRes = await mergeCaseRecord({
      user: DOCTOR_1,
      body: {
        caseId: "CA-002",
        speechText: "Họ tên: Lê Hoàng Nam, SĐT: 0987654321, CCCD 079199008877, le.nam@gmail.com khai đau thượng vị 2 ngày. Chẩn đoán: Viêm loét dạ dày cấp, kê đơn uống Omeprazol 20mg 2 viên/ngày.",
        handwritingText: "Bệnh nhân Lê Hoàng Nam, Địa chỉ: 123 Nguyễn Trãi. Đề xuất dùng kháng sinh Amoxicillin 500mg ngày uống 2 viên.",
        doctorNote: "Theo dõi triệu chứng đau thượng vị theo lời kể.",
        labItems: [{ name: "CRP (Họ tên: Lê Hoàng Nam - 0987654321)", value: "8,4", unit: "mg/L", reference: "<5,0" }],
      },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "claude", ANTHROPIC_API_KEY: "test-key" },
      fetchImpl: async () => ({ ok: true, json: async () => ({ content: [{ type: "text", text: mockAiText }] }) }),
    });
    assert.equal(liveRes.status, 200);
    const docxRes = await exportApprovedCaseDocx({
      user: DOCTOR_1,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, patientName: "Lê Hoàng Nam", approvedBy: "Kẻ Giả Mạo", mergedDraft: liveRes.body.draft, labItems: [{ name: "CRP 0987654321", value: "8,4", unit: "mg/L", reference: "<5,0" }] },
    });
    assert.equal(docxRes.status, 200);
    const xml = extractDocumentXmlFromRam(docxRes.buffer);
    for (const forbidden of ["Lê Hoàng Nam", "0987654321", "079199008877", "le.nam@gmail.com", "123 Nguyễn Trãi", "Kẻ Giả Mạo", "Viêm loét dạ dày", "Omeprazol", "Amoxicillin", "2 viên/ngày"]) {
      assert.equal(liveRes.body.draft.includes(forbidden) || xml.includes(forbidden), false, `Bị lọt chuỗi cấm: ${forbidden}`);
    }
  });

  test("4. Quét tĩnh toàn bộ 18 tệp T26 (< 200 dòng, không gọi log, không ghi đĩa)", () => {
    const consoleRe = new RegExp("\\bcon" + "sole\\.[A-Za-z_]+");
    const writeRe = new RegExp("\\bwrite" + "File\\w*");
    assert.equal(T26_FILES.length, 18);
    for (const rel of T26_FILES) {
      const raw = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
      const lineCount = raw.split(/\r?\n/).length;
      assert.ok(lineCount < 200, `${rel} vượt ngưỡng 200 dòng (${lineCount})`);
      if (rel === "test/viet-y-merge-and-docx.test.js") assert.ok(lineCount < 195, `${rel} vượt 195 dòng (${lineCount})`);
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      assert.equal(consoleRe.test(code) || writeRe.test(code), false, `${rel} chứa lệnh log hoặc ghi đĩa bị cấm`);
    }
  });
});
