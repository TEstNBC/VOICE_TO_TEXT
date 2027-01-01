// Kiểm thử T27: bơm dữ liệu vào chính mẫu Word gốc Việt Y trên RAM (ZIP thuần node:zlib, giữ nguyên thành phần tĩnh).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readZipEntries, writeZipBuffer } from "../lib/word-export/ooxml-zip.js";
import { buildMedicalRecordDocxBuffer } from "../lib/word-export/docx-builder.js";
import { BADT_TEMPLATE_RELATIVE_PATH } from "../lib/word-export/badt-docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { setParaText, shadeCellOfPara } from "../lib/word-export/ooxml-edit.js";

const TEMPLATE = "assets/templates/viet-y-benh-an-mau.docx";
const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const DRAFT = [
  "1/ THÔNG TIN CÁ NHÂN",
  "- Thể trọng: 70 kg | Chiều cao: 1,70 m [Nguồn: viết tay]",
  "4/ TỔNG HỢP",
  "(e) Lưu lượng thẩm thấu máu nuôi tế bào PI 8 kinh",
  "  Phổi (Tay >3,5–<9): PI(T): 2,2 | PI(P): 5,8 | PR(T): 84 | PR(P): 84 | Sóng: [đoản?]",
].join("\n");

const entriesOf = (buf) => new Map(readZipEntries(buf).map((e) => [e.name, e.data]));

describe("T27 — điền trực tiếp mẫu Word gốc Việt Y", () => {
  test("1. ooxml-zip: đọc rồi ghi lại giữ nguyên tên, thứ tự và nội dung từng thành phần", () => {
    const original = readZipEntries(fs.readFileSync(TEMPLATE));
    assert.equal(original.length, 34);
    const again = readZipEntries(writeZipBuffer(original));
    assert.deepEqual(again.map((e) => e.name), original.map((e) => e.name));
    for (const [i, e] of original.entries()) assert.ok(e.data.equals(again[i].data), e.name);
  });

  test("2. file xuất giữ nguyên thành phần tĩnh (header/footer/styles/media) và phần C của form BADT mới", async () => {
    const res = await exportApprovedCaseDocx({
      user: DOCTOR,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft: DRAFT, labItems: [] },
    });
    assert.equal(res.status, 200);
    const out = entriesOf(res.buffer);
    const tpl = entriesOf(fs.readFileSync(BADT_TEMPLATE_RELATIVE_PATH));
    for (const [name, data] of tpl.entries()) {
      if (name === "word/document.xml") continue;
      assert.ok(out.get(name)?.equals(data), `${name} bị thay đổi`);
    }
    const [outXml, tplXml] = [out.get("word/document.xml").toString("utf8"), tpl.get("word/document.xml").toString("utf8")];
    const from = tplXml.indexOf('<w:p w14:paraId="056D1390"');
    const lastText = tplXml.indexOf("</w:p>", tplXml.indexOf('w14:paraId="6BED698B"')) + 6;
    assert.ok(outXml.includes(tplXml.slice(from, lastText)), "Phần C gốc bị sửa");
  });

  test("3. điền đúng ô mẫu cũ (buildMedicalRecordDocxBuffer) và đúng dòng form BADT mới (exportApprovedCaseDocx)", async () => {
    const res = await exportApprovedCaseDocx({
      user: DOCTOR,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, mergedDraft: DRAFT, labItems: [] },
    });
    const badtXml = entriesOf(res.buffer).get("word/document.xml").toString("utf8");
    assert.ok(badtXml.includes("CA-002") && badtXml.includes("70") && badtXml.includes("[đoản?]"));

    const prepared = prepareWordTemplateData({
      caseRecord: { id: "CA-002", recordCode: "HS-2026-0102", age: 43, gender: "Nữ" },
      doctorUser: DOCTOR,
      payload: { workflowStatus: "approved", approvalConfirmed: true, mergedDraft: DRAFT, labItems: [] },
    });
    const xml = entriesOf(await buildMedicalRecordDocxBuffer(prepared.data)).get("word/document.xml").toString("utf8");
    assert.ok(xml.includes("[Ẩn danh theo quy chế bảo mật] · Mã ca CA-002"));
    assert.ok(xml.includes("70 kg (BMI 24,2)"));
    const cellFill = (paraId) => {
      const at = xml.indexOf(`w14:paraId="${paraId}"`);
      const tc = xml.lastIndexOf("<w:tc>", at);
      return xml.slice(tc, at).match(/w:fill="(\w+)"/)?.[1];
    };
    assert.equal(cellFill("3CE86C37"), "FBE4E4"); // PI(T) Phổi 2,2 < 3,5
    assert.equal(cellFill("7364FE04"), "FFF3CD"); // ô sóng chưa chắc [đoản?]
    assert.equal(cellFill("6B36C480"), undefined); // T126: Dạ dày chưa có số -> để trống, không tô vàng
  });

  test("4. setParaText / shadeCellOfPara: neo không tồn tại thì giữ nguyên XML; ký tự đặc biệt được thoát", () => {
    const xml = '<w:tbl><w:tr><w:tc><w:tcPr><w:tcW w:w="1" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p w14:paraId="AAAA0001"><w:pPr><w:rPr/></w:pPr></w:p></w:tc></w:tr></w:tbl>';
    assert.equal(setParaText(xml, "ZZZZ", "x"), xml);
    const set = setParaText(xml, "AAAA0001", "a < b & c");
    assert.ok(set.includes("a &lt; b &amp; c"));
    const shaded = shadeCellOfPara(set, "AAAA0001", "FBE4E4");
    assert.ok(shaded.indexOf('w:fill="FBE4E4"') < shaded.indexOf("<w:vAlign"), "<w:shd> phải đứng trước <w:vAlign>");
  });
});
