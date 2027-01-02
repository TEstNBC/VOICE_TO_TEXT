// Kiểm thử T131d: các luật 'không mất chữ' của T126 áp dụng cho form BADT mới. Chỉ dùng dữ liệu giả CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y" };
const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", department: "Nội tổng quát", room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới" };

const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const textOf = (xml) => unesc([...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
const paraStart = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  assert.ok(at >= 0, `Thiếu neo ${id}`);
  return xml.lastIndexOf("<w:p ", at);
};
const paraOf = (xml, id) => { const s = paraStart(xml, id); return xml.slice(s, xml.indexOf("</w:p>", s) + 6); };
const between = (xml, a, b) => textOf(xml.slice(paraStart(xml, a), paraStart(xml, b)));

async function exportXml(mergedDraft, labItems = []) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    getCaseFn: () => ({ status: 200, body: { case: CA } }),
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft, labItems },
  });
  assert.equal(res.status, 200);
  return readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
}
const yellow = (xml) => [...xml.matchAll(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g)].filter((m) => m[0].includes('w:val="yellow"')).map((m) => textOf(m[0]));
const IN_2A = ["2/ HIỆN TRẠNG", "(a) Nguyên nhân"];
const PULSE = "5/ NỘI NĂNG SINH HỌC";

// Các ca của t126b, t126c nay kiểm trên chính file bác sĩ tải về (form BADT)
describe("T131: lớp bảo vệ T126 áp dụng cho form BADT", () => {
  test("chữ giữ chỗ cuối câu thay bằng ……, phần chữ thật còn ở A.I, A.V.1, B.VI", async () => {
    const line = "- Phát hiện cao huyết áp 2019, thuốc đang dùng: [BS điền]";
    const xml = await exportXml([...IN_2A, line, "3/ XÉT NGHIỆM", line, "6/ ĐỊNH HƯỚNG", line].join("\n"));
    for (const [a, b] of [["450DA9D5", "0676DC9A"], ["0DD5EF0B", "63403DEE"], ["4D98CB53", "79BD1DF8"]]) {
      assert.ok(between(xml, a, b).includes("Phát hiện cao huyết áp 2019, thuốc đang dùng: ……"), a);
    }
    assert.equal(textOf(xml).includes("[BS điền]"), false);
  });

  test("nhãn máy sinh kèm chữ giữ chỗ bị bỏ", async () => {
    const text = textOf(await exportXml([...IN_2A, "- Đau đầu nhẹ 2 ngày", "  Ghi âm hội thoại: [chờ ghi âm]", "6/ ĐỊNH HƯỚNG", "  (0) Ưu tiên cắt nguy cơ: [BS điền]"].join("\n")));
    assert.ok(text.includes("Đau đầu nhẹ 2 ngày"));
    for (const bad of ["Ghi âm hội thoại", "[chờ ghi âm]", "(0) Ưu tiên cắt nguy cơ"]) assert.equal(text.includes(bad), false, bad);
  });

  test("mạch: in đủ mọi dòng thật vào B.IV.2, bỏ dòng giữ chỗ", async () => {
    const xml = await exportXml([PULSE, "  Định danh mạch viết tay: [BS điền]", "  Định danh mạch viết tay: phù hoạt", "  Định danh mạch viết tay: trầm tế bên phải"].join("\n"));
    const area = between(xml, "0FB99F1E", "4A8FE6F9");
    for (const word of ["phù hoạt", "trầm tế bên phải"]) assert.equal(area.split(word).length, 2, word);
    assert.equal(textOf(xml).includes("[BS điền]"), false);
  });

  test('mạch "không có" và "—" là dữ liệu, vẫn in', async () => {
    for (const val of ["không có", "—"]) {
      const xml = await exportXml(`${PULSE}\n  Định danh mạch viết tay: ${val}`);
      assert.ok(between(xml, "0FB99F1E", "4A8FE6F9").includes(`Định danh mạch viết tay: ${val}`), val);
    }
  });

  test("ngoặc vuông có chữ thật giữ nguyên và tô vàng ở mọi mục", async () => {
    const xml = await exportXml([
      ...IN_2A, "- Thuốc [BS điền: amlodipin 5mg] uống tối", "- [chưa có tiền sử dị ứng]", "- [  BS   điền  ]",
      "4/ TỔNG HỢP", "(a) Áp huyết", "  Áp huyết: T: [BS điền: 128/82] / P: [chưa có] mmHg",
      "(d) Nhiệt lưu", "  Trán: [BS điền: 36,6]", PULSE, "  Định danh mạch viết tay: [BS điền: phù hoạt]",
    ].join("\n"));
    const marks = yellow(xml);
    for (const mark of ["[BS điền: amlodipin 5mg]", "[chưa có tiền sử dị ứng]", "[BS điền: 128/82]", "[BS điền: 36,6]", "[BS điền: phù hoạt]"]) assert.ok(marks.includes(mark), mark);
    for (const bad of ["[chưa có]", "[  BS   điền  ]"]) assert.equal(textOf(xml).includes(bad), false, bad);
  });

  test("[BS xác nhận] đứng một mình thì bỏ, đứng cạnh chữ thật thì giữ và tô vàng", async () => {
    const alone = await exportXml([...IN_2A, "- Ho", "- [BS xác nhận]", PULSE, "  Định danh mạch viết tay: [BS xác nhận]"].join("\n"));
    assert.equal(textOf(alone).includes("[BS xác nhận]"), false);
    const beside = await exportXml([...IN_2A, "- Đo nhiệt 36,5 [BS xác nhận] sáng nay", "4/ TỔNG HỢP", "(d) Nhiệt lưu", "  Trán: 36,5 [BS xác nhận]"].join("\n"));
    assert.ok(textOf(beside).includes("Đo nhiệt 36,5 [BS xác nhận] sáng nay"));
    assert.ok(between(beside, "2803DEC9", "3683E066").includes("36,5 [BS xác nhận]"));
    assert.ok(yellow(beside).includes("[BS xác nhận]"));
  });

  test("YBS có chữ thêm thì giữ chữ và in ……; nhãn trống (dấu : hoặc =) thì bỏ", async () => {
    const text = textOf(await exportXml([
      "4/ TỔNG HỢP", "(a) Áp huyết", "  YBS kết luận tăng huyết áp độ 1: [BS điền]", "  YBS kết luận = [BS điền]",
      PULSE, "  YBS nhận định can khí uất = [BS điền]", "  YBS nhận định: [BS điền]",
    ].join("\n")));
    assert.ok(text.includes("YBS kết luận tăng huyết áp độ 1: ……"));
    assert.ok(text.includes("YBS nhận định can khí uất = ……"));
    assert.equal(text.split("YBS kết luận =").length, 2, "chỉ còn câu in sẵn của form ở B.V.1 (b)");
    assert.equal(text.includes("YBS nhận định:"), false);
  });

  test('"(trống)" và mảnh "—" của dòng Phiên khám không lọt ra Word', async () => {
    const text = textOf(await exportXml(["1/ THÔNG TIN CÁ NHÂN", "  Phiên khám: Khám · — · — · Chuyên khoa: —", "2/ HIỆN TRẠNG", PULSE, "  Định danh mạch viết tay: (trống)"].join("\n")));
    assert.ok(text.includes("Phiên khám: Khám"));
    for (const bad of ["(trống)", "· —", "Chuyên khoa: —"]) assert.equal(text.includes(bad), false, bad);
  });
});
