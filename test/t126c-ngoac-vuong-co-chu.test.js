// Kiểm thử T126 vòng sửa tiếp theo (vòng 2): ngoặc vuông có chữ thật không bị xóa và được tô vàng,
// [BS xác nhận] đứng một mình thì bỏ nhưng đứng cạnh chữ thật thì giữ nguyên và tô vàng,
// dòng "YBS kết luận/nhận định <chữ thêm>: [BS điền]" không bị bỏ cả dòng. Toàn bộ là dữ liệu giả.

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildMedicalRecordDocxBuffer } from "../lib/word-export/docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const CASE = { id: "CA-002", recordCode: "HS-2026-0102", age: 43, gender: "Nữ" };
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
const sec5Notes = (xml) => {
  const end = xml.indexOf(paraOf(xml, "5C40B923"));
  const tblEnd = xml.indexOf("</w:tbl>", xml.indexOf('w14:paraId="638933B1"')) + "</w:tbl>".length;
  return xml.slice(tblEnd, end);
};
const yellowRunsOf = (xml) =>
  [...xml.matchAll(/<w:r>(?:(?!<\/w:r>)[\s\S])*?<w:highlight w:val="yellow"\/>[\s\S]*?<\/w:r>/g)].map((m) => textOf(m[0]));

function isWellFormedXml(xml) {
  const stack = [];
  const clean = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  for (const m of clean.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)(\s[^<>]*?)?(\/?)>/g)) {
    if (m[4] === "/") continue;
    if (m[1] === "/") { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

async function exportXml(mergedDraft) {
  const payload = { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] };
  assert.equal((await exportApprovedCaseDocx({ user: DOCTOR, body: payload })).status, 200);
  const prepared = prepareWordTemplateData({ caseRecord: CASE, doctorUser: DOCTOR, payload });
  const buf = await buildMedicalRecordDocxBuffer(prepared.data);
  const xml = readZipEntries(buf).find((e) => e.name === "word/document.xml").data.toString("utf8");
  assert.equal(isWellFormedXml(xml), true);
  return xml;
}

describe("T126 vòng 2 — ngoặc vuông có chữ thật, [BS xác nhận] và YBS kết luận có thêm chữ", () => {
  test("A1. câu thường: ngoặc vuông có chữ thật giữ nguyên cả ngoặc và tô vàng, không đổi thành ……", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân",
      "- Thuốc [BS điền: amlodipin 5mg] uống tối",
      "- Lưu ý [uống sau ăn] rõ",
    ].join("\n");
    const xml = await exportXml(draft);
    const belowXml = afterPara(xml, "3CEAE458", "1A46CA2E");
    const belowText = textOf(belowXml);
    assert.ok(belowText.includes("Thuốc [BS điền: amlodipin 5mg] uống tối"));
    assert.ok(belowText.includes("Lưu ý [uống sau ăn] rõ"));
    assert.equal(belowText.includes("……"), false);
    assert.deepEqual(yellowRunsOf(belowXml), ["[BS điền: amlodipin 5mg]", "[uống sau ăn]"]);
  });

  test("A2. ô bảng (ô mạch & ô nhiệt): ngoặc vuông có chữ thật giữ nguyên và tô vàng", async () => {
    const draft = [
      "4/ TỔNG HỢP", "(d) Nhiệt lưu",
      "  Trán: [BS điền: 36,6]",
      "5/ NỘI NĂNG SINH HỌC",
      "  Định danh mạch viết tay: [BS điền: phù hoạt]",
    ].join("\n");
    const xml = await exportXml(draft);
    const pTemp = paraOf(xml, "33254030");
    const pPulse = paraOf(xml, "5710399F");
    assert.equal(textOf(pTemp), "[BS điền: 36,6]");
    assert.deepEqual(yellowRunsOf(pTemp), ["[BS điền: 36,6]"]);
    assert.equal(textOf(pPulse), "[BS điền: phù hoạt]");
    assert.deepEqual(yellowRunsOf(pPulse), ["[BS điền: phù hoạt]"]);
  });

  test("A3. mục 4a có T: [BS điền: 128/82]: giữ nguyên số kèm ngoặc và tô vàng, ô Phải [chưa có] vẫn giữ trống", async () => {
    const draft = "4/ TỔNG HỢP\n(a) Áp huyết\n  Áp huyết: T: [BS điền: 128/82] / P: [chưa có] mmHg";
    const xml = await exportXml(draft);
    const p4a = paraOf(xml, "0BEB4B30");
    const sec4aXml = p4a + afterPara(xml, "0BEB4B30", "5CB035E5");
    assert.ok(textOf(sec4aXml).includes("[BS điền: 128/82]"));
    assert.equal(textOf(sec4aXml).includes("[chưa có]"), false);
    assert.deepEqual(yellowRunsOf(sec4aXml), ["[BS điền: 128/82]"]);
  });

  test("A4. cả dòng là ngoặc vuông có chữ thật: không bị xóa, in nguyên và tô vàng; cụm giữ chỗ thừa dấu cách vẫn bỏ", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân",
      "- [BS điền: cao huyết áp 2019]",
      "- [chưa có tiền sử dị ứng]",
      "- [  BS   điền  ]",
      "- (  trống  )",
    ].join("\n");
    const xml = await exportXml(draft);
    const belowXml = afterPara(xml, "3CEAE458", "1A46CA2E");
    const belowText = textOf(belowXml);
    assert.ok(belowText.includes("[BS điền: cao huyết áp 2019]"));
    assert.ok(belowText.includes("[chưa có tiền sử dị ứng]"));
    assert.equal(belowText.includes("……"), false);
    assert.deepEqual(yellowRunsOf(belowXml), ["[BS điền: cao huyết áp 2019]", "[chưa có tiền sử dị ứng]"]);
  });

  test("B1. [BS xác nhận] đứng một mình (cả dòng hoặc cả ô): coi là trống và bỏ", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân",
      "- Đau đầu nhẹ",
      "- [BS xác nhận]",
      "4/ TỔNG HỢP", "(d) Nhiệt lưu",
      "  Trán: [BS xác nhận]",
      "5/ NỘI NĂNG SINH HỌC",
      "  Định danh mạch viết tay: [BS xác nhận]",
    ].join("\n");
    const xml = await exportXml(draft);
    assert.ok(textOf(paraOf(xml, "3CEAE458")).includes("Đau đầu nhẹ"));
    assert.equal(textOf(paraOf(xml, "33254030")), "");
    for (const id of PULSE_ALL) assert.equal(textOf(paraOf(xml, id)), "", id);
    assert.equal(textOf(xml).includes("[BS xác nhận]"), false);
  });

  test("B2. [BS xác nhận] đứng cạnh chữ thật (câu thường & ô bảng): giữ nguyên và tô vàng, không đổi thành ……", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân",
      "- Đo nhiệt 36,5 [BS xác nhận] sáng nay",
      "4/ TỔNG HỢP", "(d) Nhiệt lưu",
      "  Trán: 36,5 [BS xác nhận]",
      "5/ NỘI NĂNG SINH HỌC",
      "  Định danh mạch viết tay: phù hoạt [BS xác nhận]",
    ].join("\n");
    const xml = await exportXml(draft);
    const p2a = paraOf(xml, "3CEAE458");
    const pTemp = paraOf(xml, "33254030");
    const pPulse = paraOf(xml, "5710399F");
    assert.ok(textOf(p2a).includes("Đo nhiệt 36,5 [BS xác nhận] sáng nay"));
    assert.deepEqual(yellowRunsOf(p2a), ["[BS xác nhận]"]);
    assert.equal(textOf(pTemp), "36,5 [BS xác nhận]");
    assert.deepEqual(yellowRunsOf(pTemp), ["[BS xác nhận]"]);
    assert.equal(textOf(pPulse), "phù hoạt [BS xác nhận]");
    assert.deepEqual(yellowRunsOf(pPulse), ["[BS xác nhận]"]);
  });

  test("C. YBS kết luận/nhận định có thêm chữ trước : hoặc = thì giữ dòng và in ……; khớp trọn mới bỏ", async () => {
    const draft = [
      "4/ TỔNG HỢP", "(a) Áp huyết",
      "  YBS kết luận tăng huyết áp độ 1: [BS điền]",
      "  YBS kết luận = [BS điền]",
      "5/ NỘI NĂNG SINH HỌC",
      "  YBS nhận định can khí uất = [BS điền]",
      "  YBS nhận định: [BS điền]",
    ].join("\n");
    const xml = await exportXml(draft);
    const sec4aBelow = textOf(afterPara(xml, "0BEB4B30", "5CB035E5"));
    const sec5Text = textOf(sec5Notes(xml));
    assert.ok(sec4aBelow.includes("YBS kết luận tăng huyết áp độ 1: ……"));
    assert.equal(sec4aBelow.includes("YBS kết luận ="), false);
    assert.ok(sec5Text.includes("YBS nhận định can khí uất = ……"));
    assert.equal(sec5Text.includes("YBS nhận định:"), false);
    assert.equal(textOf(xml).includes("[BS điền]"), false);
  });
});
