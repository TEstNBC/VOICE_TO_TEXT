// Kiểm thử T126d: bộ đọc nháp không bỏ dòng có chữ thật, không lọt tên người. Chỉ dùng dữ liệu giả CA-001.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y" };
const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", visitTime: "08:30" };
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

async function exportText(mergedDraft, labItems = []) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    getCaseFn: () => ({ status: 200, body: { case: CA } }),
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft, labItems },
  });
  assert.equal(res.status, 200);
  const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
  return unesc([...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
}
const sec4 = (...lines) => ["2/ HIỆN TRẠNG", "(a) Nguyên nhân", "- Ho", "4/ TỔNG HỢP", ...lines].join("\n");

describe("T126d: dòng mở đầu bằng từ khoá tiểu mục vẫn là chữ thật", () => {
  const cases = [
    ["(a) Áp huyết", "Huyết áp khó đo do tay run", "khó đo do tay run"],
    ["(a) Áp huyết", "Huyết áp 130/80 mmHg", "130/80"],
    ["(b) pH", "pH nước tiểu đục, chưa đo được", "đục, chưa đo được"],
    ["(c) Glucose", "Glucose đo lại vào buổi chiều", "đo lại vào buổi chiều"],
    ["(d) Nhiệt lưu", "Nhiệt lưu thấp hơn hôm qua", "thấp hơn hôm qua"],
    ["(e) Bảng PI", "Bảng PI đo lại chiều nay", "đo lại chiều nay"],
    ["(g) Tiền sử", "Tiền sử viêm dạ dày 2022", "viêm dạ dày 2022"],
    ["", "(a) Huyết áp 128/82 mmHg tay trái", "128/82"],
  ];
  for (const [head, line, kept] of cases) {
    test(line, async () => assert.ok((await exportText(sec4(head, `  ${line}`))).includes(kept)));
  }

  test("tiêu đề thật của mẫu không bị in thành nội dung", async () => {
    const text = await exportText(composeVietYDraft({ caseRecord: CA, bulletDraft: "- Ho [Nguồn: ghi âm]" }));
    for (const bad of ["(a) Áp huyết – Nhịp tim", "(d) Nhiệt lưu chuẩn 3 vùng", "(g) Tiền sử, ưu tiên", "HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN", "(b) Đề nghị"]) assert.equal(text.includes(bad), false, bad);
  });
});

describe("T126d: ngoặc [BS điền: <chữ thật>]", () => {
  const cases = [
    [sec4("(a) Áp huyết", "  YBS kết luận: [BS điền: theo dõi huyết áp]"), "theo dõi huyết áp"],
    ["5/ MẠCH LÝ\n  Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): thốn trái phù [BS điền]", "thốn trái phù"],
    ["5/ MẠCH LÝ\n  Bảng Lục bộ: [BS điền: thốn trái phù]", "thốn trái phù"],
    ["6/ ĐỊNH HƯỚNG\n  (1)–(10) Định hướng & chỉ định điều trị: [BS điền: tập thở mỗi sáng]", "tập thở mỗi sáng"],
  ];
  for (const [draft, kept] of cases) test(kept, async () => assert.ok((await exportText(draft)).includes(kept), draft));

  test("ngoặc giữ chỗ trống vẫn bỏ cả dòng", async () => {
    const text = await exportText([sec4("(a) Áp huyết", "  YBS kết luận: [BS điền]"), "5/ MẠCH LÝ", "  Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]", "6/ ĐỊNH HƯỚNG", "  (1)–(10) Định hướng & chỉ định điều trị: [BS điền khi duyệt & xuất Word]"].join("\n"));
    for (const bad of ["YBS kết luận: ", "Bảng Lục bộ", "(1)–(10)", "[BS điền"]) assert.equal(text.includes(bad), false, bad);
  });
});

describe("T126d: nhiệt, xét nghiệm, tên người", () => {
  test("ba vùng nhiệt trên một dòng: không vùng nào nhận số của vùng khác", () => {
    const rows = parseDraftForVietYTemplate(sec4("(d) Nhiệt lưu", "  Trán: 36,7; Lòng bàn tay: 36,2; Lòng bàn chân: 35,9").split("\n")).tempRows;
    for (const [key, num] of [["head", "36,7"], ["palm", "36,2"], ["sole", "35,9"]]) {
      const raw = rows.find((r) => r.key === key).tempRaw;
      assert.ok(raw === "[trống]" || raw.replace(/\s*°\s*C$/i, "") === num, `${key}: ${raw}`);
    }
  });

  test("dòng [Nguồn: xét nghiệm]: in khi không có chỉ số đính kèm, bỏ khi đã có bảng", async () => {
    const draft = "2/ HIỆN TRẠNG\n- Ho\n3/ XÉT NGHIỆM\n- Ferritin 12 ng/mL thấp [Nguồn: xét nghiệm]";
    assert.ok((await exportText(draft)).includes("Ferritin 12 ng/mL thấp"));
    const withLabs = await exportText(draft, [{ name: "Kali", value: "3,1", unit: "mmol/L", reference: "3,5-5,0" }]);
    assert.equal(withLabs.includes("Ferritin 12 ng/mL thấp"), false);
  });

  test("tên người ở Mục 1 không lọt ra file, câu kể bệnh vẫn còn", async () => {
    const text = await exportText("1/ THÔNG TIN CÁ NHÂN\n  Họ tên Nguyễn Văn Giả\n  Người nhà: Lê Thị Giả\n  Người nhà kể bệnh nhân ngủ ít\n2/ HIỆN TRẠNG\n- Ho");
    for (const bad of ["Nguyễn Văn Giả", "Lê Thị Giả"]) assert.equal(text.includes(bad), false, bad);
    assert.ok(text.includes("kể bệnh nhân ngủ ít"));
  });
});

// Hash chụp từ code trước khi sửa: nháp do hệ thống sinh ra phải đọc ra kết quả giống hệt
describe("T126d: nháp do hệ thống sinh ra đọc giống hệt trước khi sửa", () => {
  const hash = (draft) => {
    const p = parseDraftForVietYTemplate(draft.split("\n"));
    const keys = ["sec1", "sec2a", "sec2b", "sec2c", "sec3Notes", "sec4a", "sec4b", "sec4c", "sec4dLines", "sec4eLines", "sec4fg", "sec5", "sec6", "metrics", "tempReferenceLines", "tempRows", "piRows", "uncertainItems"];
    return createHash("sha256").update(JSON.stringify(keys.map((k) => p[k]))).digest("hex").slice(0, 16);
  };
  const DRAFTS = {
    trong: { caseRecord: CA },
    thuong: { caseRecord: CA, speechText: "Đau lưng. Cân nặng 52 kg, cao 1,58 m.", bulletDraft: "- Đau lưng 3 ngày. [Nguồn: ghi âm]\n- Từng viêm dạ dày. [Nguồn: bác sĩ]" },
    soDo: { caseRecord: CA, handwritingText: "HA T: 118/76, P: 120/78. SpO2 98%. Trán 36,7. Lòng bàn tay 36,2. Lòng bàn chân [35,9?]. Glucose 131 mg/dL. pH nước tiểu 6,2. Mạch: trầm [không rõ]" },
  };
  const EXPECTED = { trong: "393f5a6d15a47df5", thuong: "9742f2df3f065916", soDo: "85b7c7f14b5c35df" };
  for (const [name, input] of Object.entries(DRAFTS)) test(name, () => assert.equal(hash(composeVietYDraft(input)), EXPECTED[name]));
});
