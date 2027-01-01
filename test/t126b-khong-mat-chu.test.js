// Kiểm thử T126 vòng sửa (vòng 3): file Word tải về không mất chữ khi cuối dòng là chữ giữ chỗ,
// in đủ mọi dòng mạch Mục 5 và thay chữ giữ chỗ giữa câu bằng "……". Toàn bộ dữ liệu là dữ liệu giả.

import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { buildMedicalRecordDocxBuffer } from "../lib/word-export/docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";

const TEMPLATE_XML = readZipEntries(fs.readFileSync("assets/templates/viet-y-benh-an-mau.docx"))
  .find((e) => e.name === "word/document.xml")
  .data.toString("utf8");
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
// Vùng ghi chú thêm của Mục 5: nằm ngay sau bảng Lục bộ (sau ô cuối 638933B1) và trước tiêu đề Mục 6 (5C40B923)
const sec5Notes = (xml) => {
  const end = xml.indexOf(paraOf(xml, "5C40B923"));
  const tblEnd = xml.indexOf("</w:tbl>", xml.indexOf('w14:paraId="638933B1"')) + "</w:tbl>".length;
  return xml.slice(tblEnd, end);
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

async function exportXml(mergedDraft) {
  const payload = { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] };
  assert.equal((await exportApprovedCaseDocx({ user: DOCTOR, body: payload })).status, 200);
  const prepared = prepareWordTemplateData({ caseRecord: CASE, doctorUser: DOCTOR, payload });
  const buf = await buildMedicalRecordDocxBuffer(prepared.data);
  const xml = readZipEntries(buf).find((e) => e.name === "word/document.xml").data.toString("utf8");
  assert.equal(isWellFormedXml(xml), true);
  return xml;
}

describe("T126 vòng sửa — file Word tải về không mất chữ", () => {
  test("1. câu có chữ giữ chỗ ở cuối (Mục 2a, 3, 6): giữ phần chữ thật, thay [BS điền] bằng ……", async () => {
    const line = "- Phát hiện cao huyết áp 2019, thuốc đang dùng: [BS điền]";
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân", line,
      "3/ HIỆN TRẠNG TỪ XÉT NGHIỆM", line,
      "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ", line,
    ].join("\n");
    const xml = await exportXml(draft);
    const regions = [
      ["Mục 2a", textOf(paraOf(xml, "3CEAE458"))],
      ["Mục 3", textOf(afterPara(xml, "74EA97E4", "0BEB4B30"))],
      ["Mục 6", textOf(afterPara(xml, "3A0B5B57", "60BBFA76"))],
    ];
    for (const [name, content] of regions) {
      assert.ok(content.includes("cao huyết áp 2019"), `${name} bị mất chữ`);
      assert.ok(content.includes("Phát hiện cao huyết áp 2019, thuốc đang dùng: ……"), `${name} thiếu ……`);
      assert.equal(content.includes("[BS điền]"), false, `${name} vẫn còn [BS điền]`);
    }
  });

  test("2. nhãn do code sinh ra kèm chữ giữ chỗ vẫn bị bỏ (Ghi âm hội thoại, (0) Ưu tiên cắt nguy cơ)", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân",
      "- Đau đầu nhẹ 2 ngày [Nguồn: ghi âm]",
      "  Ghi âm hội thoại: [chờ ghi âm]",
      "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ",
      "  (0) Ưu tiên cắt nguy cơ: [BS điền]",
    ].join("\n");
    const xml = await exportXml(draft);
    const body = textOf(xml);
    assert.ok(body.includes("Đau đầu nhẹ 2 ngày"));
    for (const dropped of ["Ghi âm hội thoại", "(0) Ưu tiên cắt nguy cơ", "[chờ ghi âm]", "[BS điền]"]) {
      assert.equal(body.includes(dropped), false, `Không được in: ${dropped}`);
    }
  });

  test("3. hai dòng mạch thật: dòng đầu vào ô mạch, dòng sau in nguyên ở dưới, mỗi ý đúng một lần", async () => {
    const draft = [
      "5/ NỘI NĂNG SINH HỌC",
      "  Định danh mạch viết tay: phù hoạt",
      "  Định danh mạch viết tay: trầm tế bên phải",
    ].join("\n");
    const xml = await exportXml(draft);
    assert.equal(textOf(paraOf(xml, "5710399F")), "phù hoạt");
    for (const id of PULSE_ALL.slice(1)) assert.equal(textOf(paraOf(xml, id)), "", id);
    const notes = textOf(sec5Notes(xml));
    assert.ok(notes.includes("Định danh mạch viết tay: trầm tế bên phải"));
    const allText = textOf(xml);
    assert.equal(allText.split("phù hoạt").length, 2);
    assert.equal(allText.split("trầm tế bên phải").length, 2);
  });

  test("4. dòng mạch đầu là [BS điền], dòng hai là trầm tế: trầm tế vào ô mạch, bỏ dòng trống", async () => {
    const draft = [
      "5/ NỘI NĂNG SINH HỌC",
      "  Định danh mạch viết tay: [BS điền]",
      "  Định danh mạch viết tay: trầm tế",
    ].join("\n");
    const xml = await exportXml(draft);
    assert.equal(textOf(paraOf(xml, "5710399F")), "trầm tế");
    for (const id of PULSE_ALL.slice(1)) assert.equal(textOf(paraOf(xml, id)), "", id);
    assert.equal(textOf(xml).includes("[BS điền]"), false);
    assert.equal(textOf(xml).split("trầm tế").length, 2);
  });

  test("5. Định danh mạch viết tay: không có (và —): ô mạch trống, vẫn in nguyên dòng ở dưới", async () => {
    for (const val of ["không có", "—"]) {
      const xml = await exportXml(`5/ NỘI NĂNG SINH HỌC\n  Định danh mạch viết tay: ${val}`);
      for (const id of PULSE_ALL) assert.equal(textOf(paraOf(xml, id)), "", `${val}:${id}`);
      assert.ok(textOf(sec5Notes(xml)).includes(`Định danh mạch viết tay: ${val}`), val);
    }
  });

  test("6. chữ giữ chỗ giữa câu thay bằng ……; [không rõ] và [35,9?] giữ nguyên và vẫn tô vàng", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân",
      "- Mạch: trái [BS điền], phải phù",
      "- Vùng đau [không rõ], đo nhiệt [35,9?] sáng nay",
    ].join("\n");
    const xml = await exportXml(draft);
    const belowXml = afterPara(xml, "3CEAE458", "1A46CA2E");
    const belowText = textOf(belowXml);
    assert.ok(belowText.includes("Mạch: trái ……, phải phù"));
    assert.equal(belowText.includes("[BS điền]"), false);
    assert.ok(belowText.includes("[không rõ]") && belowText.includes("[35,9?]"));
    const highlighted = [...belowXml.matchAll(/<w:r>(?:(?!<\/w:r>)[\s\S])*?<w:highlight w:val="yellow"\/>[\s\S]*?<\/w:r>/g)]
      .map((m) => textOf(m[0]));
    assert.deepEqual(highlighted, ["[không rõ]", "[35,9?]"]);
  });

  test("7. huyết áp T: 128/82 / P: [chưa có]: điền ô Trái, giữ chỗ trống ô Phải, không in câu thừa dưới", async () => {
    const draft = "4/ TỔNG HỢP\n(a) Áp huyết\n  Áp huyết: T: 128/82 / P: [chưa có] mmHg | Nhịp tim: [chưa có trong nguồn] | SpO2: [chưa có trong nguồn]";
    const xml = await exportXml(draft);
    assert.match(textOf(paraOf(xml, "0BEB4B30")), /Áp Huyết \[T\s*128\/82\s*\/\s*P……\/\s*mm\/Hg/);
    assert.equal(textOf(afterPara(xml, "0BEB4B30", "5CB035E5")), "");
  });

  test("8. nháp trống từ composeVietYDraft: không thêm …… so với mẫu, không có ngoặc vuông giữ chỗ", async () => {
    const draft = composeVietYDraft({ caseRecord: { id: "CA-002", recordCode: "HS-2026-0102" } });
    const xml = await exportXml(draft);
    const countEllipsis = (s) => (s.match(/……/g) ?? []).length;
    assert.equal(countEllipsis(textOf(xml)), countEllipsis(textOf(TEMPLATE_XML)));
    // Kiểm tra các vùng điền động không tự sinh "……"
    for (const part of [textOf(afterPara(xml, "3CEAE458", "1A46CA2E")), textOf(sec5Notes(xml)), textOf(afterPara(xml, "3A0B5B57", "60BBFA76"))]) {
      assert.equal(part.includes("……"), false);
    }
    const withoutNameCell = xml.replace(paraOf(xml, "11734588"), "");
    for (const bad of ["[trống]", "[BS điền]", "[BS xác nhận]", "[chưa có", "[chờ ghi âm]", "(trống)"]) {
      assert.equal(withoutNameCell.includes(bad), false, `Còn chữ giữ chỗ: ${bad}`);
    }
  });

  test("9. ký tự & và < ở Mục 2a và ô mạch: XML thoát thành &amp;, &lt;, không có & trần", async () => {
    const draft = [
      "2/ HIỆN TRẠNG", "(a) Nguyên nhân",
      "- Đau đầu < 3 ngày & hay mệt: [BS điền]",
      "5/ NỘI NĂNG SINH HỌC",
      "  Định danh mạch viết tay: phù & hoạt < yếu",
    ].join("\n");
    const xml = await exportXml(draft);
    const p2a = paraOf(xml, "3CEAE458");
    const pPulse = paraOf(xml, "5710399F");
    assert.ok(p2a.includes("&lt;") && p2a.includes("&amp;") && textOf(p2a).includes("……"));
    assert.ok(pPulse.includes("&amp;") && pPulse.includes("&lt;"));
    assert.equal(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/.test(xml), false);
  });
});
