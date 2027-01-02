// Kiểm thử T131e: số nhiệt đúng vùng, chữ viết thêm cạnh số đo không mất. Chỉ dùng dữ liệu giả CA-001.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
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
const in41 = (xml) => between(xml, "2803DEC9", "3683E066"); // vùng A.IV 4.1
const sec4 = (...lines) => ["4/ TỔNG HỢP", ...lines].join("\n");

async function exportXml(mergedDraft, labItems = []) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    getCaseFn: () => ({ status: 200, body: { case: CA } }),
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft, labItems },
  });
  assert.equal(res.status, 200);
  return readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
}

const TEMP = "(d) Nhiệt lưu";
const PI = "(e) Bảng PI";
const temp41 = (xml) => textOf(paraOf(xml, "37080170"));
const tempB5 = (xml) => textOf(paraOf(xml, "490FCBA1"));

describe("T131e: số nhiệt đứng đúng vùng", () => {
  test("nháp từ chữ viết tay: ghi chú của bàn tay nhắc bàn chân, bàn chân vẫn nhận 35,1", async () => {
    const draft = composeVietYDraft({ caseRecord: CA, handwritingText: "Trán 36,8. Lòng bàn tay 36,2 (bàn chân lạnh hơn). Lòng bàn chân 35,1." });
    const xml = await exportXml(draft);
    for (const text of [temp41(xml), tempB5(xml)]) {
      assert.match(text, /trán 36,8°C/);
      assert.match(text, /lòng bàn tay 36,2°C/);
      assert.match(text, /lòng bàn chân 35,1°C/);
    }
    assert.ok(in41(xml).includes("bàn chân lạnh hơn"));
  });

  test("ghi chú của trán nhắc bàn tay: bàn tay nhận số của mình", async () => {
    const xml = await exportXml(sec4(TEMP, "  Trán: 36,8°C | bàn tay ấm", "  Lòng bàn tay: 36,2°C"));
    for (const text of [temp41(xml), tempB5(xml)]) assert.match(text, /lòng bàn tay 36,2°C/);
  });

  test("đầu ngón tay, đầu ngón chân không phải trán hay lòng bàn chân: chỉ in nguyên văn", async () => {
    const xml = await exportXml(sec4(TEMP, "  Đầu ngón tay: 33,1°C", "  Đầu ngón chân: 32,4°C"));
    for (const num of ["33,1", "32,4"]) {
      assert.equal(temp41(xml).includes(num) || tempB5(xml).includes(num), false, num);
      assert.ok(in41(xml).includes(num), num);
    }
  });

  test("nháp thường: mỗi số nhiệt in đúng một lần ở 4.1, không lộ cờ máy", async () => {
    const draft = composeVietYDraft({ caseRecord: CA, handwritingText: "Trán 36,7. Lòng bàn tay 36,2. Lòng bàn chân 35,1." });
    const text = in41(await exportXml(draft));
    for (const num of ["36,7", "36,2", "35,1"]) assert.equal(text.split(num).length, 2, num);
    for (const bad of ["trong chuẩn", "ngoài chuẩn", "min"]) assert.equal(text.includes(bad), false, bad);
  });
});

describe("T131e: chữ viết thêm cạnh số đo vẫn còn", () => {
  const cases = [
    [TEMP, "Trán: 37,4 [ngoài chuẩn, hẹn đo lại 10h]", ["37,4", "hẹn đo lại 10h"]],
    [TEMP, "Trán: | 36,7 | sốt nhẹ", ["36,7", "sốt nhẹ"]],
    [TEMP, "Trán = 36,7 | 37,4", ["36,7", "37,4"]],
    [TEMP, "Trán: 36,6 | trong chuẩn | vừa uống trà nóng", ["36,6", "vừa uống trà nóng"]],
    [PI, "Thận: PI(T): 3,1 [ngoài chuẩn, máy lỗi] | PI(P): 3,3", ["3,1", "3,3", "máy lỗi"]],
    [PI, "Phổi (Tay trái run, đo lại): PI(T): 4,1 | PI(P): 4,4", ["4,1", "4,4", "trái run, đo lại"]],
  ];
  for (const [head, line, parts] of cases) {
    test(line, async () => {
      const text = in41(await exportXml(sec4(head, `  ${line}`)));
      for (const part of parts) assert.ok(text.includes(part), `Mất "${part}"`);
    });
  }

  test("ghi chú nhiệt không in kèm cờ 'trong chuẩn' hay dấu …… thừa", async () => {
    assert.equal(temp41(await exportXml(sec4(TEMP, "  Trán: 36,6 | trong chuẩn | vừa uống trà nóng"))).includes("trong chuẩn"), false);
    assert.equal(in41(await exportXml(sec4(TEMP, "  Lòng bàn tay: 36,2 | [trống] | tay ẩm"))).includes("(……"), false);
  });
});

describe("T131e: glucose và 2b", () => {
  const cell = async (line) => textOf(paraOf(await exportXml(sec4("(c) Glucose", `  Glucose huyết: ${line}`)), "2FD63DDB"));

  test("đơn vị chỉ nằm trong ngoặc vẫn được in", async () => {
    assert.match(await cell("118 (mg/dL, chưa quy đổi)"), /118 mg\/dl/i);
  });

  test("nhãn khi đói chỉ bật khi ghi chắc chắn", async () => {
    assert.ok((await cell("6,1 mmol/l (lúc đói)")).includes("test khi đói"));
    for (const ctx of ["(khi đói?)", "(chẳng rõ khi đói hay no)", "(sau khi đói ăn bánh)"]) assert.equal((await cell(`6,1 mmol/l ${ctx}`)).includes("test khi đói"), false, ctx);
  });

  test("2b: không lặp nhãn đề nghị", async () => {
    for (const label of ["2b/ Đề nghị:", "(b) Đề nghị / Quý BN quan tâm (ưu tiên):"]) {
      const text = textOf(await exportXml(`2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- Ho\n${label} bớt tê`));
      assert.ok(text.includes("BN đề nghị: bớt tê"), label);
    }
  });
});
