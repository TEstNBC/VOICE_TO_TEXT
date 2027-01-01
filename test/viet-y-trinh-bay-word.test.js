// Test T52b: lỗi trình bày trong file Word (bảng PI, trang trắng, BMI, ô thể trọng, ô chưa có). Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { buildMedicalRecordDocxBuffer } from "../lib/word-export/docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const documentOf = (buf) => readZipEntries(buf).find((e) => e.name === "word/document.xml").data.toString("utf8");
const TEMPLATE_XML = documentOf(fs.readFileSync("assets/templates/viet-y-benh-an-mau.docx"));

// T131: exportApprovedCaseDocx chuyển sang form BADT mới; test trình bày bảng mẫu cũ giữ qua buildMedicalRecordDocxBuffer
async function exportXml(mergedDraft) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  const prepared = prepareWordTemplateData({
    caseRecord: { id: "CA-002", recordCode: "HS-2026-0102", age: 43, gender: "Nữ" },
    doctorUser: DOCTOR,
    payload: { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] },
  });
  return documentOf(await buildMedicalRecordDocxBuffer(prepared.data));
}
const compose = (handwritingText) => composeVietYDraft({ caseRecord: { id: "CA-002", age: 43, gender: "Nữ" }, handwritingText });
const textOf = (xml) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
const paraOf = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  return xml.slice(xml.lastIndexOf("<w:p ", at), xml.indexOf("</w:p>", at) + 6);
};
const sec1 = (line) => `1/ THÔNG TIN CÁ NHÂN\n  ${line}`;
const EMPTY = compose("Đau đầu, mất ngủ 2 tuần");

describe("T52b — bảng PI", () => {
  test("nằm trong dòng, giữa tiêu đề (e) và đoạn (f)", async () => {
    const xml = await exportXml(EMPTY);
    const start = xml.lastIndexOf("<w:tbl>", xml.indexOf('w14:paraId="3CE86C37"'));
    assert.doesNotMatch(xml.slice(start, xml.indexOf("</w:tblPr>", start)), /tblpPr/);
    assert.ok(start > xml.indexOf('w14:paraId="5FABB27B"') && start < xml.indexOf('w14:paraId="4843392F"'));
  });

  test("tiêu đề (e) và các hàng được giữ liền nhau, không cắt đôi bảng", async () => {
    const xml = await exportXml(EMPTY);
    assert.match(paraOf(xml, "5FABB27B"), /<w:keepNext\/>/);
    assert.match(paraOf(xml, "3CE86C37"), /<w:keepNext\/>/);
  });
});

describe("T52b — trang xác nhận", () => {
  test("ngắt trang gắn vào tiêu đề, không còn đoạn ngắt trang riêng hay đoạn rỗng trước đó", async () => {
    const xml = await exportXml(EMPTY);
    const at = xml.indexOf("XÁC NHẬN RÀ SOÁT");
    const title = xml.lastIndexOf("<w:p>", at);
    assert.match(xml.slice(title, at), /<w:pageBreakBefore\/>/);
    const before = xml.slice(0, title);
    assert.ok(!before.slice(before.indexOf('w14:paraId="5401CF76"')).includes('<w:br w:type="page"/>'));
    assert.ok(textOf(before.slice(before.lastIndexOf("<w:p "))).startsWith("Kiêng cữ"));
  });

  test("toàn bộ chữ của mẫu từ Mục 7/ đến hết vẫn còn nguyên", async () => {
    const xml = await exportXml(EMPTY);
    const tail = textOf(TEMPLATE_XML.slice(TEMPLATE_XML.indexOf('<w:p w14:paraId="60BBFA76"')));
    assert.ok(textOf(xml).includes(tail));
  });
});

describe("T52b — BMI, thể trọng, ô chưa có", () => {
  test("bản nháp ghi BMI dấu phẩy", () => {
    assert.match(compose("Chiều cao: 1,70 m\nCân nặng: 66,5 kg"), /BMI: 23,0 kg\/m²/);
  });

  test("Word ghi BMI dấu phẩy, kể cả từ nháp cũ dùng dấu chấm", async () => {
    for (const value of ["23,0", "23.0"]) {
      const xml = await exportXml(sec1(`Cân nặng: 66,5 kg | BMI: ${value} kg/m²`));
      assert.ok(textOf(paraOf(xml, "0F2344E3")).includes("(BMI 23,0 kg/m²)"), value);
    }
  });

  test("không có cân nặng: giữ ô mẫu, không in [BS điền] và không tô vàng (T126 final)", async () => {
    for (const draft of [EMPTY, sec1("Cân nặng: (trống)"), sec1("Giới tính: Nữ")]) {
      const para = paraOf(await exportXml(draft), "0F2344E3");
      assert.equal(textOf(para).includes("[BS điền]"), false);
      assert.doesNotMatch(para, /<w:highlight w:val="yellow"\/>/);
    }
  });

  test("ô chưa có số: để trống, không in [chưa có trong nguồn] hay tô vàng (T126 final)", async () => {
    const xml = await exportXml(EMPTY);
    const para = paraOf(xml, "33254030");
    assert.equal(textOf(para), "");
    assert.doesNotMatch(para, /<w:highlight w:val="yellow"\/>/);
    const tc = xml.lastIndexOf("<w:tc>", xml.indexOf('w14:paraId="33254030"'));
    assert.doesNotMatch(xml.slice(tc, xml.indexOf("</w:tcPr>", tc)), /w:fill="FFF3CD"/);
  });
});
