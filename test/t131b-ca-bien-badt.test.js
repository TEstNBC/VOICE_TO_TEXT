// Kiểm thử T131b: ca biên khi xuất file Word theo form BADT mới. Chỉ dùng dữ liệu giả mã ca CA-001.
// Test viết theo docs/giao-viec/t131-word-form-badt-moi.md; đỏ nghĩa là code chưa đúng yêu cầu, không sửa test cho xanh.

import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { BADT_TEMPLATE_RELATIVE_PATH } from "../lib/word-export/badt-docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y" };
const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", department: "Nội tổng quát", room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới" };
const TPL = readZipEntries(fs.readFileSync(BADT_TEMPLATE_RELATIVE_PATH)).find((e) => e.name === "word/document.xml").data.toString("utf8");

const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const textOf = (xml) => unesc([...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
const paraStart = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  assert.ok(at >= 0, `Thiếu neo ${id}`);
  return xml.lastIndexOf("<w:p ", at);
};
const paraOf = (xml, id) => { const s = paraStart(xml, id); return xml.slice(s, xml.indexOf("</w:p>", s) + 6); };
const between = (xml, a, b) => textOf(xml.slice(paraStart(xml, a), paraStart(xml, b)));
const in41 = (xml) => between(xml, "2803DEC9", "3683E066"); // vùng A.IV 4.1
const yellow = (xml) => [...xml.matchAll(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g)].filter((m) => m[0].includes('w:val="yellow"')).map((m) => textOf(m[0]));
const sec4 = (...lines) => ["4/ TỔNG HỢP", ...lines].join("\n");

// Kiểm mọi thẻ mở/đóng cân nhau
function assertBalanced(xml) {
  const stack = [];
  for (const m of xml.replace(/<\?[\s\S]*?\?>/g, "").matchAll(/<(\/?)([\w:.-]+)(?:\s[^<>]*?)?(\/?)>/g)) {
    if (m[3]) continue;
    if (m[1]) assert.equal(stack.pop(), m[2]); else stack.push(m[2]);
  }
  assert.equal(stack.length, 0);
}

const callExport = (mergedDraft, caseRecord = CA, labItems = []) => exportApprovedCaseDocx({
  user: DOCTOR,
  getCaseFn: () => ({ status: 200, body: { case: caseRecord } }),
  body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft, labItems },
});

async function exportXml(...args) {
  const res = await callExport(...args);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
  assertBalanced(xml);
  return xml;
}

describe("T131b: nháp đầy đủ từ composeVietYDraft", () => {
  test("số đo, tiền sử, hành chính vào đúng vùng và không rò chữ giữ chỗ", async () => {
    const draft = composeVietYDraft({
      caseRecord: CA,
      speechText: "Đau lưng. Cân nặng 52 kg, cao 1,58 m.",
      handwritingText: "HA T: 118/76, P: 120/78. SpO2 98%. Trán 36,7. Lòng bàn tay 36,2. Lòng bàn chân 35,9. Glucose 6,4 mmol/l. pH nước tiểu 6,2",
      bulletDraft: "- Đau lưng 3 ngày. [Nguồn: ghi âm]\n- Ngủ kém. [Nguồn: ghi âm]\n- Từng viêm dạ dày. [Nguồn: bác sĩ]",
    });
    const xml = await exportXml(draft);
    for (const s of ["T 118/76 – P 120/78 mmHg", "SpO2: 98%", "Thể trọng: 52 kg – Chiều cao: 1,58 m", "6,4 mmol/l", "trán 36,7°C; lòng bàn tay 36,2°C; lòng bàn chân 35,9°C"]) assert.ok(in41(xml).includes(s), s);
    assert.ok(between(xml, "450DA9D5", "0676DC9A").includes("Đau lưng 3 ngày."));
    assert.ok(between(xml, "0676DC9A", "18F9BBAA").includes("Ngủ kém."));
    for (const [a, b] of [["18F9BBAA", "57A31FB2"], ["72FD39C0", "779D69DE"]]) assert.ok(between(xml, a, b).includes("Từng viêm dạ dày."));
    assert.ok(textOf(paraOf(xml, "5A48A45C")).includes("= 6,2 (7,00-7,45)"));
    for (const bad of ["[chưa có", "[BS điền", "[chờ ghi âm]", "[Nguồn:", "Chưa ghi nhận bảng PI"]) assert.equal(textOf(xml).includes(bad), false, bad);
  });
});

// Mỗi dòng dưới đây là chữ thật của bác sĩ, không tách được thành số: phải còn trong file.
// Dòng mở đầu bằng "Huyết áp"/"pH"/"Glucose" mà không có ":" do bộ đọc nháp dùng chung bỏ, kiểm ở việc sửa bộ đọc nháp.
describe("T131b: dòng chữ thật ở 4a–4e không được mất", () => {
  const cases = [
    ["4a", "(a) Áp huyết", "Nhịp tim không đều khi gắng sức"],
    ["4c", "(c) Glucose", "Que thử hết hạn, cần đo lại"],
    ["4d", "(d) Nhiệt lưu", "Nhiệt độ phòng khám 26 độ"],
    ["4d", "(d) Nhiệt lưu", "Bàn chân lạnh, tê về đêm"],
    ["4d", "(d) Nhiệt lưu", "Trán vã mồ hôi"],
    ["4e", "(e) Bảng PI", "Sóng nhỏ khó đọc"],
    ["4e", "(e) Bảng PI", "Máy báo nhiễu khi đo thận"],
  ];
  for (const [sec, head, line] of cases) {
    test(`${sec}: "${line}"`, async () => {
      assert.ok(textOf(await exportXml(sec4(head, `  ${line}`))).includes(line), "Dòng bị mất khỏi file Word");
    });
  }

  test('4d: hai dòng cùng vùng bàn tay (36,2 và 36,0) đều còn số', async () => {
    const text = in41(await exportXml(sec4("(d) Nhiệt lưu", "  Lòng bàn tay: 36,2°C", "  Lòng bàn tay trái: 36,0°C")));
    assert.ok(text.includes("36,2") && text.includes("36,0"), text.match(/- Nhiệt lưu[\s\S]*?- PI/)?.[0]);
  });
});

describe("T131b: một tay, số có '?', glucose", () => {
  test("chỉ tay phải có số: tay trái ghi …… ở cả 4.1 và B.V.1 (a)", async () => {
    const xml = await exportXml(sec4("(a) Áp huyết", "  Áp huyết: T: [chưa có] / P: 120/78 mmHg | Nhịp tim: T: [chưa có] / P: 74 l/p"));
    assert.ok(in41(xml).includes("+ Huyết áp: T …… – P 120/78 mmHg") && in41(xml).includes("+ Nhịp tim: T …… – P 74 lần/phút"));
    assert.ok(textOf(paraOf(xml, "4F390A30")).includes("T …… - P 120/78 mm/Hg – nhịp tim = T …… / P 74 nh/ph"));
  });

  test("số có '?' còn nguyên và được tô vàng", async () => {
    const xml = await exportXml(sec4("(a) Áp huyết", "  Áp huyết: T: 118/76? / P: 120/78 mmHg | SpO2: 97?%", "(b) pH", "  pH nước bọt: 6,8?", "(c) Glucose", "  Glucose huyết: 6,4? mmol/L", "(d) Nhiệt lưu", "  Trán: 36,7?°C", "(e) Bảng PI", "  Phổi: PI(T): 4,2? | PI(P): 4,5"));
    const marks = yellow(xml);
    for (const num of ["118/76?", "97?", "6,8?", "6,4?", "36,7?", "4,2?"]) assert.ok(marks.some((t) => t.startsWith(num)), `${num} không tô vàng; có: ${marks.join(" | ")}`);
  });

  test("glucose nhiều giá trị, nhiều đơn vị: in đủ, không quy đổi", async () => {
    const xml = await exportXml(sec4("(c) Glucose", "  Glucose huyết: 6,4 mmol/L (khi đói); 132 mg/dL (sau ăn 2 giờ); 7,1 mmol/L (buổi chiều)"));
    for (const area of [in41(xml), textOf(paraOf(xml, "2FD63DDB"))]) {
      for (const re of [/6,4 mmol\/l \(khi đói\)/i, /132 mg\/dl \(sau ăn 2 giờ\)/i, /7,1 mmol\/l \(buổi chiều\)/i]) assert.match(area, re);
    }
  });

  test('glucose "không phải lúc đói": B.V.1 (c) không được ghi "test khi đói"', async () => {
    const xml = await exportXml(sec4("(c) Glucose", "  Glucose huyết: 7,1 mmol/L (không phải lúc đói)"));
    assert.equal(textOf(paraOf(xml, "2FD63DDB")).includes("test khi đói"), false, textOf(paraOf(xml, "2FD63DDB")));
  });
});

describe("T131b: trẻ em, thiếu tuổi và giới", () => {
  test("bé 8 tháng nặng 7800 g: không ghi sai đơn vị 'g kg', tuổi giữ '8 tháng'", async () => {
    const xml = await exportXml("1/ THÔNG TIN\nGiới tính: Nữ | Tuổi: 8 tháng | Cân nặng: 7800 g | Chiều cao: 70 cm\n2/ HIỆN TRẠNG\n- Ho", { id: "CA-001" });
    assert.ok(textOf(paraOf(xml, "1F150B82")).includes("8 tháng") && textOf(paraOf(xml, "7E594522")).includes("70 cm"));
    assert.equal(textOf(paraOf(xml, "7E594522")).includes("g kg"), false, textOf(paraOf(xml, "7E594522")));
    assert.equal(textOf(paraOf(xml, "4D98CB53")).includes("tháng tuổi"), true);
  });

  test("không có tuổi, giới: không đoán, không còn 'BN nam' hay 'xx tuổi', I.2 và I.3 giữ nguyên form", async () => {
    const xml = await exportXml("2/ HIỆN TRẠNG\n- Ho khan", { id: "CA-001" });
    assert.ok(!textOf(paraOf(xml, "4D98CB53")).includes("BN nam") && !textOf(xml).includes("xx tuổi"));
    for (const id of ["1F150B82", "056743BC"]) assert.equal(paraOf(xml, id), paraOf(TPL, id), id);
  });
});

describe("T131b: kích thước, ký tự đặc biệt, nháp rỗng", () => {
  test("nháp khoảng 11.000 ký tự: còn đủ mọi dòng", async () => {
    const lines = Array.from({ length: 150 }, (_, i) => `- Dòng ${i + 1}# ${"đau mỏi vai gáy ".repeat(4)}`.trim());
    const draft = `2/ HIỆN TRẠNG\n(a) Nguyên nhân\n${lines.join("\n")}`;
    assert.ok(draft.length > 10500 && draft.length < 12000, `Độ dài ${draft.length}`);
    const text = textOf(await exportXml(draft));
    for (let i = 1; i <= 150; i += 1) assert.ok(text.includes(`Dòng ${i}#`), `Mất dòng ${i}`);
  });

  test('ký tự & < > " được thoát đúng trong mọi mục', async () => {
    const odd = 'A & B < 5 > 3 "khó ngủ"';
    const xml = await exportXml(`2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- ${odd} một\n4/ TỔNG HỢP\n(g) Tiền sử\n- ${odd} hai\n5/ MẠCH\n- ${odd} ba\n6/ ĐỊNH HƯỚNG\n- ${odd} bốn`);
    for (const tail of ["một", "hai", "ba", "bốn"]) assert.ok(textOf(xml).includes(`${odd} ${tail}`), tail);
    assert.equal(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;)/.test(xml), false);
  });

  test("61 xét nghiệm: đủ 61 ở Phụ lục B, B.V.2 chỉ có chỉ số cao/thấp", async () => {
    const labs = Array.from({ length: 61 }, (_, i) => ({ name: `ChỉSố${i + 1}#`, value: i < 20 ? "9" : "4", unit: "mmol/L", reference: "3-5" }));
    const xml = await exportXml("2/ HIỆN TRẠNG\n- Ho", CA, labs);
    const appendixB = textOf(xml).split("PHỤ LỤC B — ")[1] ?? "";
    for (let i = 1; i <= 61; i += 1) assert.ok(appendixB.includes(`ChỉSố${i}#`), `Thiếu chỉ số ${i}`);
    assert.equal((between(xml, "7E03CDDB", "72FD39C0").match(/ChỉSố\d+#/g) ?? []).length, 20);
  });

  test("nháp rỗng hoặc chỉ có khoảng trắng: trả 400, không tạo file", async () => {
    for (const empty of ["", "  \n \n"]) {
      const res = await callExport(empty);
      assert.equal(res.status, 400);
      assert.equal(res.buffer, undefined);
    }
  });
});
