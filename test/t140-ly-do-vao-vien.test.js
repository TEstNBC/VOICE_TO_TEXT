// Kiểm thử T140: A.I "Lý do vào viện" phải là lời bệnh nhân và dòng ngày dưới ảnh không còn năm 2026.
// Chỉ dùng dữ liệu giả mã ca CA-001; phủ mọi dòng bảng brief T140 qua cả hàm thuần lẫn exportApprovedCaseDocx.

import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, test } from "node:test";
import { buildPaperModel } from "../components/doctor/word-paper-model.js";
import { BADT_TEMPLATE_RELATIVE_PATH } from "../lib/word-export/badt-docx-builder.js";
import { pickVisitReason } from "../lib/word-export/badt-visit-reason.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { getBadtTemplateParts } from "../lib/word-preview/template-parts.js";

const TPL_XML = readZipEntries(fs.readFileSync(BADT_TEMPLATE_RELATIVE_PATH))
  .find((e) => e.name === "word/document.xml").data.toString("utf8");
const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const CA_001 = { id: "CA-001", recordCode: "HS-2027-0101", age: 52, gender: "Nam", department: "Nội tổng quát", room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới" };

const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const textOf = (xml) => unesc([...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
const paraOf = (xml, id) => {
  const at = xml.indexOf(`w14:paraId="${id}"`);
  assert.ok(at >= 0, `Thiếu neo ${id}`);
  return xml.slice(xml.lastIndexOf("<w:p ", at), xml.indexOf("</w:p>", at) + 6);
};
const between = (xml, startId, endId) => {
  const [s, e] = [xml.indexOf(paraOf(xml, startId)), xml.indexOf(paraOf(xml, endId))];
  assert.ok(s >= 0 && e > s, `Vùng ${startId} -> ${endId} sai thứ tự`);
  return xml.slice(s, e);
};
const pText = (b) => (b?.inlines ?? []).map((i) => (i.type === "text" && !i.isMarker ? i.text : "")).join("");
const allPreviewParas = (blocks) => blocks.flatMap((b) => (
  b.type === "table" ? b.rows.flatMap((r) => r.cells).flatMap((c) => allPreviewParas(c.blocks))
    : b.type === "draft" ? allPreviewParas(b.blocks ?? [])
      : b.type === "p" ? [b] : []
));
const countOf = (haystack, needle) => (needle ? haystack.split(needle).length - 1 : 0);

function makeDraft(sec2aLines, { sec2bLines = [], sec2cLines = [] } = {}) {
  return [
    "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)", "  Mã ca khám: CA-001 | Mã hồ sơ: HS-2027-0101",
    "  Ngày khám: 02/01/2027", "  Giới tính: Nam | Tuổi: 52 tuổi | Năm sinh: 1975",
    "2/ HIỆN TRẠNG", "(a) Nguyên nhân đến khám", ...sec2aLines.map((l) => `- ${l} [Nguồn: ghi âm]`),
    ...(sec2bLines.length > 0 ? ["(b) Đề nghị của bệnh nhân", ...sec2bLines.map((l) => `  ${l} [Nguồn: ghi âm]`)] : []),
    ...(sec2cLines.length > 0 ? ["(c) Bảng Stick", ...sec2cLines.map((l) => `  ${l} [Nguồn: viết tay]`)] : []),
  ].join("\n");
}

async function exportXml(mergedDraft) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    getCaseFn: () => ({ status: 200, body: { case: CA_001 } }),
    body: { caseId: CA_001.id, workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15", mergedDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  return readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
}

describe("T140 — Lý do vào viện là lời bệnh nhân và bỏ năm 2026 dưới ảnh", () => {
  test("1. pickVisitReason phủ đủ bảng brief và các ca biên về nhãn, lời chào, lời mời, câu hỏi", () => {
    const cases = [
      [["[Người nói 1]: Chào anh.", "Hôm nay anh đến khám vì sao?", "[Người nói 2]: Dạ tôi đau đầu 3 ngày nay.", "Ngủ kém."],
        { reason: "Dạ tôi đau đầu 3 ngày nay.", rest: ["[Người nói 1]: Chào anh.", "Hôm nay anh đến khám vì sao?", "Ngủ kém."] }],
      [["Bác sĩ: Chào chị, mời chị ngồi.", "Chị bị sao ạ", "Bệnh nhân: Tôi ho."],
        { reason: "Tôi ho.", rest: ["Bác sĩ: Chào chị, mời chị ngồi.", "Chị bị sao ạ"] }],
      [["Bác sĩ: Huyết áp tay trái 128 trên 82.", "Mạch 78.", "Bệnh nhân: Tôi chóng mặt."],
        { reason: "Tôi chóng mặt.", rest: ["Bác sĩ: Huyết áp tay trái 128 trên 82.", "Mạch 78."] }],
      [["BS: Chào anh.", "Anh thấy trong người thế nào", "BN: Đau lưng 4 ngày."],
        { reason: "Đau lưng 4 ngày.", rest: ["BS: Chào anh.", "Anh thấy trong người thế nào"] }],
      [["Chào bác sĩ, tôi đau đầu 3 ngày nay."], { reason: "Chào bác sĩ, tôi đau đầu 3 ngày nay.", rest: [] }],
      [["Người bệnh cho biết ho khan khoảng 3 ngày nay."], { reason: "Người bệnh cho biết ho khan khoảng 3 ngày nay.", rest: [] }],
      [["Bệnh nhân đau đầu 3 ngày."], { reason: "Bệnh nhân đau đầu 3 ngày.", rest: [] }],
      [["[Người nói 1]: Tôi ho khan 3 ngày."], { reason: "Tôi ho khan 3 ngày.", rest: [] }],
      [["[Người nói 1]: Xin chào bác sĩ.", "[Người nói 2]: Mời chị ngồi.", "[Người nói 1]: Dạ chào bác sĩ ạ.", "[Người nói 1]: Tôi mất ngủ 1 tuần."],
        { reason: "Tôi mất ngủ 1 tuần.", rest: ["[Người nói 1]: Xin chào bác sĩ.", "[Người nói 2]: Mời chị ngồi.", "[Người nói 1]: Dạ chào bác sĩ ạ."] }],
      [["Bác sĩ: Chào anh.", "Hôm nay anh đến khám vì sao?"], { reason: "", rest: ["Bác sĩ: Chào anh.", "Hôm nay anh đến khám vì sao?"] }],
    ];
    for (const [input, expected] of cases) assert.deepEqual(pickVisitReason(input), expected);
  });

  test("2. exportApprovedCaseDocx phủ mọi dòng bảng brief và giữ cách in 2b, 2c", async () => {
    const tableCases = [
      {
        lines: ["[Người nói 1]: Chào anh.", "Hôm nay anh đến khám vì sao?", "[Người nói 2]: Dạ tôi đau đầu 3 ngày nay.", "Ngủ kém."],
        reason: "Dạ tôi đau đầu 3 ngày nay.",
        rest: ["[Người nói 1]: Chào anh.", "Hôm nay anh đến khám vì sao?", "Ngủ kém."],
      },
      { lines: ["Bác sĩ: Chào chị, mời chị ngồi.", "Chị bị sao ạ", "Bệnh nhân: Tôi ho."], reason: "Tôi ho.", rest: ["Bác sĩ: Chào chị, mời chị ngồi.", "Chị bị sao ạ"] },
      { lines: ["Bác sĩ: Huyết áp tay trái 128 trên 82.", "Mạch 78.", "Bệnh nhân: Tôi chóng mặt."], reason: "Tôi chóng mặt.", rest: ["Bác sĩ: Huyết áp tay trái 128 trên 82.", "Mạch 78."] },
      { lines: ["Chào bác sĩ, tôi đau đầu 3 ngày nay."], reason: "Chào bác sĩ, tôi đau đầu 3 ngày nay.", rest: [] },
      { lines: ["Người bệnh cho biết ho khan khoảng 3 ngày nay."], reason: "Người bệnh cho biết ho khan khoảng 3 ngày nay.", rest: [] },
    ];
    for (const item of tableCases) {
      const xml = await exportXml(makeDraft(item.lines, { sec2bLines: ["Giảm đau đầu"], sec2cLines: ["Stick (12): đau đầu"] }));
      assert.equal(textOf(paraOf(xml, "38393A1B")), item.reason);
      assert.ok(textOf(between(xml, "450DA9D5", "0676DC9A")).includes("BN đề nghị: Giảm đau đầu"));
      const a2 = textOf(between(xml, "0676DC9A", "18F9BBAA"));
      assert.ok(a2.includes("Stick (12): đau đầu"));
      for (const line of item.rest) assert.ok(a2.includes(line), `Thiếu ở A.II: ${line}`);
    }

    // Chỉ có lời bác sĩ / câu hỏi: không có 2b thì A.I giữ nguyên form trống; có 2b thì A.I chỉ có BN đề nghị
    const doctorOnly = ["Bác sĩ: Chào anh.", "Mời anh ngồi.", "Hôm nay anh đến khám vì sao?"];
    const xmlBlank = await exportXml(makeDraft(doctorOnly));
    assert.equal(paraOf(xmlBlank, "38393A1B"), paraOf(TPL_XML, "38393A1B"));
    const a2Blank = textOf(between(xmlBlank, "0676DC9A", "18F9BBAA"));
    for (const line of doctorOnly) assert.ok(a2Blank.includes(line), line);

    const xmlWith2b = await exportXml(makeDraft(doctorOnly, { sec2bLines: ["Kiểm tra tổng quát"] }));
    assert.equal(textOf(paraOf(xmlWith2b, "38393A1B")), "BN đề nghị: Kiểm tra tổng quát");
    const a2With2b = textOf(between(xmlWith2b, "0676DC9A", "18F9BBAA"));
    for (const line of doctorOnly) assert.ok(a2With2b.includes(line), line);
  });

  test("3. Không mất chữ, không in hai lần cho Mục 2a nhiều dòng (đúng thứ tự và nguyên văn nhãn)", async () => {
    const lines = [
      "[Người nói 1]: Chào anh.", "Hôm nay anh đến khám vì sao?", "Bác sĩ: Mời anh ngồi nghỉ một chút.",
      "Huyết áp đo lúc sáng thế nào", "[Người nói 2]: Dạ tôi đau đầu 3 ngày nay.", "Đau nhiều vùng thái dương phải.",
      "Ngủ kém, hay tỉnh giấc giữa đêm.", "Bác sĩ: Anh có chóng mặt không?", "Bệnh nhân: Thỉnh thoảng hơi choáng khi đứng dậy.",
    ];
    const xml = await exportXml(makeDraft(lines));
    const [a1, a2, chosen] = [textOf(between(xml, "450DA9D5", "0676DC9A")), textOf(between(xml, "0676DC9A", "18F9BBAA")), "Dạ tôi đau đầu 3 ngày nay."];

    assert.equal(countOf(a1, chosen), 1);
    assert.equal(a1.includes("[Người nói 2]:"), false);
    assert.equal(countOf(a2, chosen), 0);

    let lastPos = -1;
    for (const line of lines.filter((_, idx) => idx !== 4)) {
      assert.equal(countOf(a1, line), 0, `Không được lặp ở A.I: ${line}`);
      assert.equal(countOf(a2, line), 1, `Phải có đúng 1 lần ở A.II: ${line}`);
      const pos = a2.indexOf(line);
      assert.ok(pos > lastPos, `Sai thứ tự ở A.II: ${line}`);
      lastPos = pos;
    }
  });

  test("4. Dòng ngày dưới ảnh (4A360197) đổi thành Ngày: ……/……/…… ở cả file Word và tờ xem trước, giữ định dạng gốc", async () => {
    const tplPara = paraOf(TPL_XML, "4A360197");
    assert.ok(textOf(tplPara).includes("2026"), "File mẫu gốc phải giữ nguyên, không bị sửa");

    const draft = makeDraft(["Ho khan 3 ngày."]);
    const xml = await exportXml(draft);
    const outPara = paraOf(xml, "4A360197");
    assert.equal(outPara, tplPara.replace("Ngày: ……/……/2026", "Ngày: ……/……/……"));
    assert.ok(textOf(outPara).includes("Hình ảnh bệnh nhân") && textOf(outPara).includes("Ngày: ……/……/……"));
    assert.equal(textOf(xml).includes("……/2026"), false);

    const parts = await getBadtTemplateParts();
    const model = buildPaperModel({ template: parts, mergedDraft: draft, currentCase: CA_001, labItems: [] });
    assert.ok(model);
    const previewParas = allPreviewParas(model.blocks);
    const datePara = previewParas.find((p) => p.paraId === "4A360197");
    assert.ok(datePara && pText(datePara).includes("Hình ảnh bệnh nhân") && pText(datePara).includes("Ngày: ……/……/……"));
    assert.equal(previewParas.some((p) => pText(p).includes("……/2026")), false);

    for (const file of ["lib/word-export/badt-visit-reason.js", "lib/word-export/badt-history.js", "lib/word-export/badt-admin.js", "test/t140-ly-do-vao-vien.test.js"]) {
      assert.ok(fs.readFileSync(file, "utf8").split(/\r?\n/).length < 200, `${file} vượt 200 dòng`);
    }
  });

  test("5. Vòng 2: bỏ từ đệm, nhận nhãn người khác/NVYT, lọc lời chào/mời và chạy dưới 1 giây với dòng 60.000 ký tự", () => {
    for (const f of ["Dạ.", "Vâng ạ.", "Dạ vâng ạ.", "Ừ.", "Ờ.", "Rồi.", "Dạ rồi ạ.", "Alo."]) {
      assert.deepEqual(pickVisitReason([f, "Tôi đau đầu."]), { reason: "Tôi đau đầu.", rest: [f] });
    }
    for (const keep of ["Dạ đau đầu.", "Rồi tôi bị ngã.", "Bác sĩ cũ nói tôi bị viêm gan.", "Bác sĩ cũ dặn: uống nhiều nước.", "Ngồi lâu là đau lưng.", "Anh ngồi lâu bị tê chân.", "Nằm xuống là chóng mặt."]) {
      assert.deepEqual(pickVisitReason([keep]), { reason: keep, rest: [] });
    }
    assert.deepEqual(pickVisitReason(["Bác sĩ: Anh đau đâu?", "Bệnh nhân: Dạ.", "Tôi đau đầu."]), { reason: "Tôi đau đầu.", rest: ["Bác sĩ: Anh đau đâu?", "Bệnh nhân: Dạ."] });
    assert.deepEqual(pickVisitReason(["[Người nói 1]: Dạ.", "[Người nói 2]: Tôi đau đầu 3 ngày nay."]), { reason: "Tôi đau đầu 3 ngày nay.", rest: ["[Người nói 1]: Dạ."] });
    for (const lbl of ["NB:", "Bệnh nhân nữ:", "Bệnh nhân nam:"]) {
      assert.deepEqual(pickVisitReason(["Bác sĩ: Chào anh.", "Mạch: 78", "Huyết áp: 128/82", `${lbl} Tôi chóng mặt.`]), { reason: "Tôi chóng mặt.", rest: ["Bác sĩ: Chào anh.", "Mạch: 78", "Huyết áp: 128/82"] });
    }
    for (const lbl of ["Người nhà (vợ):", "Mẹ bệnh nhân:", "Mẹ:", "Bố:", "Ba:", "Vợ:", "Chồng:", "Con:", "Con trai:", "Con gái:"]) {
      assert.deepEqual(pickVisitReason(["Bác sĩ: Cháu sao rồi.", `${lbl} Cháu sốt 3 ngày.`]), { reason: `${lbl} Cháu sốt 3 ngày.`, rest: ["Bác sĩ: Cháu sao rồi."] });
    }
    assert.deepEqual(pickVisitReason(["Bác sĩ: Đo dấu hiệu sinh tồn.", "Mạch: 78", "Huyết áp: 128/82"]), { reason: "", rest: ["Bác sĩ: Đo dấu hiệu sinh tồn.", "Mạch: 78", "Huyết áp: 128/82"] });
    for (const staff of ["Bác sỹ:", "BS.:", "Bác sĩ Giả:", "BS Giả:", "Bác sĩ Trần Thị Minh Giả:", "Điều dưỡng:", "Y sĩ:", "Y tá:"]) {
      assert.deepEqual(pickVisitReason([`${staff} Chào anh.`, "Anh đau lâu chưa", "NB: Đau bụng 2 ngày."]), { reason: "Đau bụng 2 ngày.", rest: [`${staff} Chào anh.`, "Anh đau lâu chưa"] });
    }
    for (const g of ["Mời bác ngồi ghế này.", "Mời chị ngồi xuống đây ạ.", "Anh ngồi đây.", "Chào hai bác.", "Chào anh Ba.", "Bác sĩ chào chị.", "Ừ chào em.", "Rồi, mời anh.", "Hello bác sĩ."]) {
      assert.deepEqual(pickVisitReason([g, "Tôi ho khan."]), { reason: "Tôi ho khan.", rest: [g] });
    }
    const t0 = performance.now();
    const longLines = ["Dạ, ".repeat(15000), `${"dạ ".repeat(20000)}đau đầu.`, `Chào anh ${"ạ ".repeat(30000)}đau đầu.`, "Đau âm ỉ ".repeat(7000).trim()];
    assert.equal(pickVisitReason([longLines[0], "Ho khan."]).reason, "Ho khan.");
    for (const line of longLines.slice(1)) assert.equal(pickVisitReason([line]).reason, line);
    assert.ok(performance.now() - t0 < 1000, "Xử lý dòng 60.000 ký tự vượt quá 1 giây");
  });
});
