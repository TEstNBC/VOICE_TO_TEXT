// Kiểm thử T27: bơm dữ liệu vào chính mẫu Word gốc Việt Y trên RAM (ZIP thuần node:zlib, giữ nguyên thành phần tĩnh).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readZipEntries, writeZipBuffer } from "../lib/word-export/ooxml-zip.js";
import { BADT_TEMPLATE_RELATIVE_PATH } from "../lib/word-export/badt-docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";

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
    const original = readZipEntries(fs.readFileSync(BADT_TEMPLATE_RELATIVE_PATH));
    assert.equal(original.length, 17);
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

  test("3. điền đúng dòng form BADT: mã ca, cân nặng, cụm chưa chắc", async () => {
    const res = await exportApprovedCaseDocx({
      user: DOCTOR,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, mergedDraft: DRAFT, labItems: [] },
    });
    const badtXml = entriesOf(res.buffer).get("word/document.xml").toString("utf8");
    assert.ok(badtXml.includes("CA-002") && badtXml.includes("70") && badtXml.includes("[đoản?]"));
  });
});
