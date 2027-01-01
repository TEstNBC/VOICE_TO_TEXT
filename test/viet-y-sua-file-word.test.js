// Test T45: sửa file Word xuất ra (mạch lý, khung tham chiếu nhiệt, ghi chú nhiệt, ngày, chiều cao, cảnh báo Mục 7). Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { buildMedicalRecordDocxBuffer } from "../lib/word-export/docx-builder.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { GUIDANCE_WARNING } from "../lib/word-export/viet-y-template-fill.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const documentOf = (buf) => readZipEntries(buf).find((e) => e.name === "word/document.xml").data.toString("utf8");
const TEMPLATE_XML = documentOf(fs.readFileSync("assets/templates/viet-y-benh-an-mau.docx"));

// T131: exportApprovedCaseDocx xuất form BADT mới; test bảng Lục bộ / bảng nhiệt mẫu cũ kiểm qua buildMedicalRecordDocxBuffer
async function exportXml(mergedDraft) {
  const body = { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] };
  assert.equal((await exportApprovedCaseDocx({ user: DOCTOR, body })).status, 200);
  const prepared = prepareWordTemplateData({
    caseRecord: { id: "CA-001", visitTime: "08:30", age: 42, gender: "Nam" },
    doctorUser: DOCTOR,
    payload: body,
  });
  return documentOf(await buildMedicalRecordDocxBuffer(prepared.data));
}
const compose = (handwritingText) => composeVietYDraft({ caseRecord: { id: "CA-001", visitTime: "08:30", age: 42, gender: "Nam" }, handwritingText });
const FULL = compose("Chiều cao: 1,70 m\nTrán: 37,2\nTrán: 36,6 (tham chiếu)\nMạch: phù hoạt");
const EMPTY = compose("Đau đầu, mất ngủ 2 tuần");

const paraOf = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  return xml.slice(xml.lastIndexOf("<w:p ", at), xml.indexOf("</w:p>", at) + 6);
};
const textOf = (xml) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
const cellText = (xml, id) => textOf(paraOf(xml, id));
const tableOf = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  return xml.slice(xml.lastIndexOf("<w:tbl>", at), xml.indexOf("</w:tbl>", at) + 8);
};

const PULSE_SIDES = ["5710399F", "47A2CC59"];
const PULSE_POSITIONS = ["368380E5", "2242ABBD", "4037AC5D", "33F23B9E", "51209852", "638933B1"];
const PULSE_HINTS = ["18DD1E68", "75E446A2", "5176A04C", "495A047D", "1D6B1B89", "310C0E5E", "4EF06FBB", "368FFD72"];

describe("T45 — mạch lý (chế độ final T126)", () => {
  test("không có dữ liệu: cả 8 ô để trống, không giữ chữ mẫu, giữ nhãn và chữ gợi ý", async () => {
    const xml = await exportXml(EMPTY);
    for (const id of [...PULSE_SIDES, ...PULSE_POSITIONS]) {
      assert.equal(cellText(xml, id), "", id);
      assert.doesNotMatch(paraOf(xml, id), /<w:highlight w:val="yellow"\/>/, id);
    }
    for (const id of PULSE_HINTS) assert.equal(paraOf(xml, id), paraOf(TEMPLATE_XML, id), id);
  });

  test("có dữ liệu: ô Trái điền mạch, ô Phải và 6 ô thốn/quan/xích để trống", async () => {
    const xml = await exportXml(FULL);
    assert.equal(cellText(xml, "5710399F"), "phù hoạt");
    assert.equal(cellText(xml, "47A2CC59"), "");
    for (const id of PULSE_POSITIONS) assert.equal(cellText(xml, id), "", id);
  });

  const sec5 = (value) => `5/ NỘI NĂNG SINH HỌC\n  Định danh mạch viết tay: ${value}`;
  test("chỗ trống viết kiểu khác vẫn để trống ô", async () => {
    for (const value of ["không có", "—", "(trống)", "[chưa có trong nguồn]", "[BS điền]"]) {
      assert.equal(cellText(await exportXml(sec5(value)), "5710399F"), "", value);
    }
  });

  test("mạch thật có chữ 'chưa có' ở giữa không bị bỏ", async () => {
    assert.equal(cellText(await exportXml(sec5("phù hoạt, chưa có lực")), "5710399F"), "phù hoạt, chưa có lực");
  });
});

describe("T45 — tham chiếu nhiệt (chế độ final T126)", () => {
  test("có tham chiếu: bảng nhiệt nằm trong dòng, đoạn tham chiếu chữ thường nằm ngay sau bảng", async () => {
    const xml = await exportXml(FULL);
    assert.doesNotMatch(tableOf(xml, "33254030"), /tblpPr/);
    assert.equal(xml.includes("BẢN NHÁP ·"), false);
    const body = xml.indexOf("Tham chiếu ghi trong nguồn");
    assert.ok(body > xml.indexOf("</w:tbl>", xml.indexOf('w14:paraId="3970DBBA"')));
    assert.ok(body < xml.indexOf('w14:paraId="5FABB27B"'));
    assert.doesNotMatch(tableOf(xml, "3CE86C37"), /tblpPr/); // T52b: bảng PI cũng nằm trong dòng
  });

  test("không có tham chiếu: không chèn đoạn tham chiếu, bảng nhiệt giữ kiểu của mẫu", async () => {
    const xml = await exportXml(EMPTY);
    assert.ok(!xml.includes("Tham chiếu ghi trong nguồn"));
    assert.match(tableOf(xml, "33254030"), /tblpPr/);
  });
});

describe("T45 — ghi chú trong bảng nhiệt (chế độ final T126)", () => {
  const NOTE_CELLS = ["5224E41D", "7C1AA961", "53278725"];

  test("có ghi chú: đủ chữ thường (không tiền tố NHÁP:) và không còn thụt lề âm làm cắt chữ", async () => {
    const para = paraOf(await exportXml(FULL), "5224E41D");
    assert.ok(textOf(para).endsWith(" ngoài chuẩn (&gt; max)"), textOf(para));
    assert.equal(textOf(para).includes("NHÁP:"), false);
    assert.doesNotMatch(para, /w:right="-/);
    assert.match(para, /<w:ind w:right="0"\/>/);
  });

  test("không có ghi chú: ô nhận xét y hệt mẫu", async () => {
    const xml = await exportXml(EMPTY);
    for (const id of NOTE_CELLS) assert.equal(paraOf(xml, id), paraOf(TEMPLATE_XML, id), id);
  });
});

describe("T45 — ngày và chiều cao (chế độ final T126)", () => {
  const sec1 = (line) => `1/ THÔNG TIN CÁ NHÂN\n  ${line}`;

  test("không có dữ liệu: không in [BS điền], không lấy giờ khám, xóa chữ mẫu 1m ở ô chiều cao", async () => {
    const xml = await exportXml(EMPTY);
    assert.equal(cellText(xml, "11EA31B8"), "");
    assert.equal(cellText(xml, "2BF7F6C7").includes("[BS điền]"), false);
    for (const id of ["2BF7F6C7", "11EA31B8"]) {
      assert.doesNotMatch(paraOf(xml, id), /<w:highlight w:val="yellow"\/>/, id);
    }
  });

  test("có dữ liệu thật thì điền", async () => {
    const xml = await exportXml(sec1("Ngày khám: 24/12/2026 | Chiều cao: 1,70 m"));
    assert.equal(cellText(xml, "2BF7F6C7"), "24/12/2026");
    assert.equal(cellText(xml, "11EA31B8"), "1,70 m");
  });

  test("giờ khám ghi vào dòng Ngày khám không được tính là ngày", async () => {
    for (const value of ["08:30", "08.30", "7-8 giờ"]) {
      assert.equal(cellText(await exportXml(sec1(`Ngày khám: ${value}`)), "2BF7F6C7").includes(value), false, value);
    }
  });
});

describe("T45 — cảnh báo Mục 7", () => {
  for (const [name, draft] of [["đủ dữ liệu", FULL], ["thiếu dữ liệu", EMPTY]]) {
    test(`${name}: một dòng cảnh báo ngay trên Mục 7/, phần từ Mục 7/ đến hết mẫu giữ nguyên`, async () => {
      const xml = await exportXml(draft);
      assert.equal(textOf(xml).split(GUIDANCE_WARNING).length, 2);
      const from = (x) => x.indexOf('<w:p w14:paraId="60BBFA76"');
      // T52b: đoạn rỗng ở cuối mẫu bị bỏ (gây trang trắng); so đến hết đoạn có chữ cuối cùng
      const lastText = TEMPLATE_XML.indexOf("</w:p>", TEMPLATE_XML.indexOf('w14:paraId="5401CF76"')) + 6;
      const tail = TEMPLATE_XML.slice(from(TEMPLATE_XML), lastText);
      assert.ok(xml.slice(from(xml)).startsWith(tail));
      const before = xml.slice(xml.lastIndexOf("<w:p>", from(xml)), from(xml));
      assert.equal(textOf(before), GUIDANCE_WARNING);
      assert.match(before, /<w:highlight w:val="yellow"\/>/);
    });
  }
});
