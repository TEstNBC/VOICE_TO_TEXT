// Kiểm thử T131c: chữ và số của bác sĩ không được mất, không in sai đơn vị trên form BADT. Chỉ dùng dữ liệu giả CA-001.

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

describe("T131c: 4.1 giữ đủ chữ và số của từng dòng", () => {
  // [tên ca, tiêu đề mục, các dòng nháp, các mảnh phải còn ở vùng 4.1]
  const cases = [
    ["nhiệt hai tay", TEMP, ["Lòng bàn tay trái: 36,0°C", "Lòng bàn tay phải: 36,4°C"], ["trái", "phải", "36,0", "36,4"]],
    ["đo lại lần hai", TEMP, ["Trán: 36,7°C", "Trán: 37,4°C (đo lại 10h)"], ["36,7", "37,4°C (đo lại 10h)"]],
    ["không có dấu hai chấm", TEMP, ["Trán 36,7°C"], ["36,7"]],
    ["câu chữ đứng trước số", TEMP, ["Lòng bàn chân trái lạnh hơn phải", "Lòng bàn chân: 35,2°C"], ["Lòng bàn chân trái lạnh hơn phải", "35,2"]],
    ["ghi chú trong ngoặc", TEMP, ["Trán: 37,4°C | ngoài chuẩn (sốt nhẹ, hẹn đo lại)"], ["37,4", "sốt nhẹ, hẹn đo lại"]],
    ["không có số, có ghi chú", TEMP, ["Trán (36,50–36,90°C): [trống] | máy hỏng"], ["máy hỏng"]],
    ["ba vùng một dòng", TEMP, ["Trán: 36,7; Lòng bàn tay: 36,2; Lòng bàn chân: 35,9"], ["Trán: 36,7; Lòng bàn tay: 36,2; Lòng bàn chân: 35,9"]],
    ["kinh có chữ", PI, ["Thận yếu, chưa đo được"], ["Thận yếu, chưa đo được"]],
    ["PI viết tắt", PI, ["Phổi 4,2/4,5"], ["4,2", "4,5"]],
    ["hai lần đo một kinh", PI, ["Phổi: PI(T): 4,2 | PI(P): 4,5", "Phổi: PI(T): 5,2 | PI(P): 5,5"], ["4,2", "4,5", "5,2", "5,5"]],
    ["đuôi ghi chú PI", PI, ["Phổi: PI(T): 4,2 | PI(P): 4,5 | đo lại sau ăn"], ["4,2", "4,5", "đo lại sau ăn"]],
  ];
  for (const [name, head, lines, parts] of cases) {
    test(name, async () => {
      const text = in41(await exportXml(sec4(head, ...lines.map((l) => `  ${l}`))));
      for (const part of parts) assert.ok(text.includes(part), `Mất "${part}"`);
    });
  }

  test("ba vùng trên một dòng không làm số của trán đứng ở chỗ lòng bàn tay", async () => {
    const text = in41(await exportXml(sec4(TEMP, "  Trán: 36,7; Lòng bàn tay: 36,2; Lòng bàn chân: 35,9")));
    assert.equal(/lòng bàn tay (?:Trán: )?36,7/.test(text), false);
  });

  test("số không phải °C, kg: in nguyên văn, không ghép thêm đơn vị", async () => {
    const xml = await exportXml(["1/ THÔNG TIN CÁ NHÂN", "  Cân nặng: 114 lb", "4/ TỔNG HỢP", TEMP, "  Trán: 98,6°F", "  Lòng bàn tay: ấm"].join("\n"));
    const text = textOf(xml);
    assert.ok(text.includes("114 lb") && text.includes("98,6°F") && /Lòng bàn tay: ấm/i.test(text));
    for (const bad of ["lb kg", "°F°C", "ấm°C"]) assert.equal(text.includes(bad), false, bad);
  });
});

describe("T131c: glucose", () => {
  const cell = async (line) => textOf(paraOf(await exportXml(sec4("(c) Glucose", `  Glucose huyết: ${line}`)), "2FD63DDB"));

  test('chỉ ghi "test khi đói" khi mọi số đều đo lúc đói', async () => {
    assert.ok((await cell("6,1 mmol/l (khi đói)")).includes("Việt Y test khi đói"));
    for (const line of ["9,8 mmol/l (sau ăn 2 giờ); 6,1 mmol/l (khi đói)", "6,4 mmol/l (chưa đo lúc đói)", "6,4 mmol/l"]) {
      assert.equal((await cell(line)).includes("Việt Y test khi đói"), false, line);
    }
  });

  test("hai đơn vị trên một dòng: không vừa báo trống vừa có số", async () => {
    const text = await cell("132 mg/dL / 7,3 mmol/l");
    assert.ok(text.includes("132") && text.includes("7,3"));
    assert.equal(text.includes("…… mmol/l"), false);
  });
});

describe("T131c: Mục 1, 2b, 3", () => {
  test("bác sĩ sửa Mục 1 khác hồ sơ: chữ sửa vẫn còn dù là một phần của giá trị cũ", async () => {
    const text = textOf(await exportXml("1/ THÔNG TIN CÁ NHÂN\n  Tuổi: 5 tuổi | Giới tính: Nam\n2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- Ho"));
    assert.ok(text.includes("Tuổi: 5 tuổi"));
  });

  test("dòng trùng đúng giá trị đã điền thì không in lặp", async () => {
    const text = textOf(await exportXml("1/ THÔNG TIN CÁ NHÂN\n  Tuổi: 58 tuổi | Giới tính: Nam\n2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- Ho"));
    assert.equal(text.includes("Tuổi: 58 tuổi"), false);
  });

  test("2b: bỏ nhãn mục trước chữ đề nghị", async () => {
    const text = textOf(await exportXml("2/ HIỆN TRẠNG\n(a) Nguyên nhân\n- Ho\n(b) Đề nghị: ngủ ngon"));
    assert.ok(text.includes("BN đề nghị: ngủ ngon"));
  });

  test("Mục 3: ghi chú bác sĩ viết sau câu Tổng quan vẫn còn", async () => {
    const labs = [{ name: "ALT", value: "80", unit: "U/L", reference: "0-40" }];
    const text = textOf(await exportXml("2/ HIỆN TRẠNG\n- Ho\n3/ XÉT NGHIỆM\n  Tổng quan: 1 chỉ số, BS thấy men gan tăng", labs));
    assert.ok(text.includes("BS thấy men gan tăng"));
  });
});
