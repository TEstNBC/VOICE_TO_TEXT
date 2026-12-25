// Test T53: nhãn phụ lục "chưa chắc" không hiện tên người (màn hình, bản nháp, file Word). Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractUncertainOcrItems } from "../lib/ocr/uncertain-markers.js";
import { PI_MERIDIANS, TEMP_ZONES } from "../lib/word-export/constants.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const labels = (text) => extractUncertainOcrItems(text).map((item) => item.contextLabel);

const NAMED = [
  "Chị Lan: [12?]", "BN Trần Văn Bình: [12?]", "chị lan: [12?]", "tran van binh: [12?]", "Thu Lan | [12?]",
  "Lan nhịp tim: [84?]", "Nhịp tim chị Lan: [84?]", "Nhịp tim (chị Lan): [84?]", "Lan: nhịp tim [84?]",
  "HA của Bình: [84?]", "Phổi (Lan): [12?]", "Mật (Thu Lan): [12?]", "Cơ tim (chị Tâm): [12?]", "HA (nằm, Lan): [12?]",
  "Đường huyết lúc đói Lan: [12?]", "Chẩn đoán của Lan: [12?]", "Lan HA T 8h30: [12?]", "Lan Đ.tràng (N.trỏ): [12?]", "Ha Lan: [12?]", "Ha t: [12?]", "Tiền sử chị Lan: [84?]", "1/ Trần Văn Bình: [12?]", "- (viết tay) Cô Thu Lan: [12?]", "Ha: [12?]",
];

describe("T53 nhãn chữ lạ thành Dòng N", () => {
  for (const text of NAMED) test(text, () => assert.deepEqual(labels(text), ["Dòng 1"]));

  test("tên đứng trước nhãn thật chỉ còn nhãn thật", () => {
    assert.deepEqual(labels("Trần Văn Bình: 1 | Nhịp tim: [84?]"), ["Nhịp tim"]);
    assert.deepEqual(labels("Chị Lan: HA T: 120/80, mạch: [84?]"), ["mạch"]);
  });
});

describe("T53 nhãn thật của phiếu vẫn hiện", () => {
  const KEPT = [
    ...PI_MERIDIANS.map((item) => item.label), ...TEMP_ZONES.map((item) => item.label),
    "Phổi (Ngón cái)", "Can tỳ (Ngón cái)", "Creatinine", "Phế (Phổi)", "Cơ tim (Tâm)", "Đại trường (đ.tràng)", "Tâm bào (TB)", "Mật (Đởm)",
    "HA (lần 2)", "HA (nằm)", "HA (ngồi)", "HA (đứng)", "Nhịp tim (lần/phút)", "Mạch (l/p)", "Cân nặng (kg)", "Chiều cao (cm)", "Glucose (mg/dL)",
    "Đường huyết lúc đói", "Đường huyết sau ăn", "Đường huyết mao mạch", "SGOT", "SGPT", "AST (SGOT)", "HDL-C", "LDL-C", "Ure", "Urea",
    "Cholesterol TP", "HbA1C", "NEU", "LYM", "MONO", "EOS", "BASO", "Hb", "RDW", "MPV", "LEU", "NIT", "URO", "PRO", "BLO", "SG", "KET", "BIL", "GLU",
    "Chẩn đoán", "Kết luận", "Lời dặn", "HCH", "Nước tiểu", "Nước bọt", "Vòng bụng", "Tỳ", "Bàng quang", "Tiểu trường", "Tam tiêu",
    "Ha T", "Ha T/P", "HA T 8h30", "Cao", "Lý do khám", "Tiền sử", "Triệu chứng kèm", "Lưỡi", "Sóng", "Ghi chú", "Ngày khám", "Mạch", "HA Tay T", "HA T/P",
    "Áp huyết", "pH nước tiểu", "Glucose huyết", "Biểu đồ bộ mạch Trái", "1/ Tóm lược bệnh chứng", "Cơ tim",
    "Lòng bàn chân (35,70–36,00°C)", "WBC", "Bạch cầu (WBC)", "HbA1c", "Cholesterol toàn phần",
  ];
  for (const label of KEPT) test(label, () => assert.deepEqual(labels(`${label}: [12?]`), [label]));

  test("nhãn có dấu chấm / gạch chéo không bị cắt khi đứng sau nhãn khác", () => {
    assert.deepEqual(labels("Cơ tim: 4,2; Đ.tràng (N.trỏ): [12?]"), ["Đ.tràng (N.trỏ)"]);
    assert.deepEqual(labels("HA T: 120/80, nhịp tim (lần/phút): [84?]"), ["HA T · nhịp tim (lần/phút)"]);
  });

  test("chuỗi rất dài không làm chậm", () => {
    const started = Date.now();
    for (const piece of ["HA", "Nhịp tim ", " ", "(1 ", "(", "Đ.", "HA 1h "]) labels(`${piece.repeat(20000)}: [12?]`);
    assert.ok(Date.now() - started < 2000);
  });
});

describe("T53 bản nháp và file Word không có tên trong nhãn", () => {
  const draft = composeVietYDraft({
    caseRecord: { id: "CA-001", visitTime: "08:30", age: 42, gender: "Nam" },
    handwritingText: "Chị Lan: [12?]\nBN Trần Văn Bình: [13?]\nLan nhịp tim: [84?]",
  });
  const NAME_RE = /Lan|Trần Văn Bình/;

  test("phụ lục A của bản nháp và phần phân tích", () => {
    const appendix = draft.slice(draft.indexOf("PHỤ LỤC A"));
    assert.match(appendix, /Dòng \d: \[12\?\]/);
    assert.doesNotMatch(appendix, NAME_RE);
    for (const item of parseDraftForVietYTemplate(draft.split("\n")).uncertainItems) assert.doesNotMatch(item.contextLabel, NAME_RE);
  });

  test("file Word", async () => {
    const body = { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft: draft, labItems: [] };
    const res = await exportApprovedCaseDocx({ user: { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo" }, body });
    assert.equal(res.status, 200);
    const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
    const text = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(" ");
    assert.doesNotMatch(text.slice(text.indexOf("PHỤ LỤC A"), text.indexOf("PHỤ LỤC B")), NAME_RE);
    assert.doesNotMatch(text, NAME_RE);
  });
});
