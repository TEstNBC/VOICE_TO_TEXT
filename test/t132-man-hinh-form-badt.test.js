// Kiểm thử T132: tờ Word trên màn hình dùng form BADT mới, giữ nguyên hành vi xuất final T131.
// Chỉ dùng dữ liệu giả mã ca CA-001; kiểm đủ 6 nhóm theo brief T132.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { before, describe, test } from "node:test";
import { buildPaperModel } from "../components/doctor/word-paper-model.js";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { createEmptyMeasures, makeMeasure, setMeasure } from "../lib/measures/measures-state.js";
import { fillBadtTemplateXml } from "../lib/word-export/badt-fill.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { PREVIEW_DISCLAIMER } from "../lib/word-preview/badt-edit-regions.js";
import { buildSheetModel } from "../lib/word-preview/sheet-model.js";
import { getBadtTemplateParts } from "../lib/word-preview/template-parts.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

// Hash SHA-256 chụp từ fillBadtTemplateXml; cập nhật T140 sau khi bỏ năm 2026 ở đoạn 4A360197 (Ngày: ……/……/……)
const T131_FINAL_SHA256 = "620cd731df31e1ce11ddb22d8b275e3883a11432424f2d01c69b8accb095905e";
const T140_FINAL_SHA256 = "377e86d059e3b42a8e3712e3299bb6f163802300da3620a7b7e50efe7b9ebde5";
const CA_001 = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", department: "Nội tổng quát", room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới" };
const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const LABS = [
  { name: "Glucose máu", value: "7,4", unit: "mmol/L", reference: "3,9–6,4" },
  { name: "Kali", value: "3,1", unit: "mmol/L", reference: "3,5–5,0" },
  { name: "Creatinin", value: "82", unit: "µmol/L", reference: "62–106" },
];
const SAMPLE_DRAFT = [
  "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)", "  Mã ca khám: CA-001 | Mã hồ sơ: HS-2026-0101",
  "  Phiên khám: Khám mới · Phòng 01 · 08:30 · Chuyên khoa: Nội tổng quát", "  Ngày khám: 02/01/2027",
  "  Giới tính: Nam | Tuổi: 58 tuổi | Năm sinh: 1969 | Nghề nghiệp: Kỹ sư cơ khí [Nguồn: ghi âm]",
  "  Chiều cao: 1,58 m | Cân nặng: 52 kg | BMI: 20,8 kg/m²",
  "2/ HIỆN TRẠNG", "(a) Nguyên nhân đến khám", "- Đau mỏi vai gáy 5 ngày. [Nguồn: ghi âm]", "- Tê nhẹ [không rõ] hai bàn tay về sáng. [Nguồn: viết tay]",
  "(b) Đề nghị của bệnh nhân", "  Cải thiện giấc ngủ và giảm đau vai [Nguồn: ghi âm]",
  "(c) Bảng Stick", "  Stick (12): đau đầu; Stick (25): khó ngủ [Nguồn: viết tay]",
  "3/ HIỆN TRẠNG XÉT NGHIỆM", "  Lưu ý phiếu xét nghiệm ngoại viện sáng nay. [Nguồn: bác sĩ]",
  "4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE", "(a) Áp huyết",
  "  Áp huyết: T: 118/76 / P: 120/78 mmHg | Nhịp tim: T: 72 / P: 74 l/p | SpO2: 98% [Nguồn: viết tay]",
  "  YBS kết luận: Theo dõi huyết áp buổi sáng [Nguồn: bác sĩ]",
  "(b) pH nước tiểu & nước bọt", "  pH nước tiểu: 6,2 | pH nước bọt: 7,1 [Nguồn: viết tay]", "  YBS kết luận: Nước tiểu hơi toan [Nguồn: bác sĩ]",
  "(c) Glucose huyết", "  Glucose huyết: 6,4 mmol/l (khi đói); 132 mg/dL (sau ăn 2 giờ) [Nguồn: viết tay]", "  YBS kết luận: Đường huyết ổn [Nguồn: bác sĩ]",
  "(d) Nhiệt lưu chuẩn 3 vùng",
  "  Trán (36,50–36,90°C): 36,7°C | trong chuẩn [Nguồn: viết tay]",
  "  Lòng bàn tay (36,00–36,40°C): 36,2°C | trong chuẩn [Nguồn: viết tay]",
  "  Lòng bàn chân (35,70–36,00°C): 35,9°C | trong chuẩn [Nguồn: viết tay]",
  "  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): Trán 36,6°C",
  "(e) Lưu lượng thẩm thấu PI 8 kinh",
  "  Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 4,5 | PR(T): 70 | PR(P): 72 | Sóng: đều [Nguồn: viết tay]",
  "  Can tỳ (Chân >2,5–<7): PI(T): 3,0 | PI(P): 3,4 [Nguồn: viết tay]",
  "(f) Tiêm chủng / F0", "  Đã tiêm 3 mũi vaccine. [Nguồn: ghi âm]",
  "(g) Tiền sử, ưu tiên cắt nguy cơ & ghi chú bác sĩ", "- Tiền sử viêm dạ dày năm 2022. [Nguồn: bác sĩ]",
  "  Ưu tiên cắt nguy cơ: Ổn định huyết áp và làm ấm chi dưới [Nguồn: bác sĩ]",
  "5/ NỘI NĂNG — MẠCH LÝ", "  Định danh mạch viết tay: mạch trầm huyền, bộ xích nhược [Nguồn: viết tay]",
  "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ", "  Ôn thông kinh lạc, điều hòa khí huyết. [Nguồn: bác sĩ]",
  "PHỤ LỤC A — CHỖ CHỮ VIẾT TAY AI ĐỌC CHƯA CHẮC", "  [không rõ]",
].join("\n");

const EDIT_KEYS = ["sec1", "sec2a", "sec2b", "sec2c", "sec3", "sec4a", "sec4b", "sec4c", "sec4d", "sec4e", "sec4f", "sec4fg", "sec5", "sec6"];
// [khóa ô, paraId tiêu đề trước, paraId tiêu đề sau] trên form BADT mới
const BOUNDS = [
  ["sec1", "2595F26C", "76CA717E"], ["sec2a", "450DA9D5", "0676DC9A"], ["sec2b", "450DA9D5", "0676DC9A"],
  ["sec2c", "0676DC9A", "18F9BBAA"], ["sec4f", "18F9BBAA", "17FCC876"], ["sec4fg", "18F9BBAA", "17FCC876"],
  ["sec4a", "7C525A25", "7E594522"], ["sec4c", "41BE27C1", "37080170"], ["sec4d", "37080170", "492BF5DC"],
  ["sec4e", "492BF5DC", "3683E066"], ["sec3", "0DD5EF0B", "63403DEE"], ["sec5", "0FB99F1E", "4A8FE6F9"],
  ["sec4b", "5A48A45C", "2FD63DDB"], ["sec6", "4D98CB53", "79BD1DF8"],
];

const pText = (b) => (b?.inlines ?? []).map((i) => (i.type === "text" && !i.isMarker ? i.text : "")).join("");
const boxText = (b) => (b?.blocks ?? []).map(pText).join("\n");
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const xmlText = (xml) => unesc([...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
const draftsByKey = (blocks) => Object.fromEntries(blocks.filter((b) => b.type === "draft" && b.key).map((b) => [b.key, b]));

let badtParts;
function finalXml(mergedDraft, labItems = LABS) {
  const res = prepareWordTemplateData({
    caseRecord: CA_001, doctorUser: DOCTOR,
    payload: { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft: toWordSafeDraft(mergedDraft), labItems },
  });
  assert.equal(res.ok, true, res.error);
  return fillBadtTemplateXml(badtParts.documentXml, res.data);
}

before(async () => {
  badtParts = await getBadtTemplateParts();
  assert.equal(await getBadtTemplateParts(), badtParts);
});

describe("T132 — tờ Word trên màn hình dùng form BADT mới", () => {
  test("1. Mỗi khóa ô có đúng 1 khung giữa hai tiêu đề form; nháp trống vẫn đủ khung bấm sửa; không gom nhầm PI/YBS", () => {
    const emptyComposed = composeLocalDraft({ caseRecord: CA_001 }).draft;
    let blankBodies = SAMPLE_DRAFT;
    for (const key of EDIT_KEYS) blankBodies = writeDraftBlock(blankBodies, key, "").nextDraft;

    for (const draft of [SAMPLE_DRAFT, emptyComposed, blankBodies]) {
      const model = buildPaperModel({ template: badtParts, mergedDraft: draft, currentCase: CA_001, labItems: LABS });
      assert.ok(model);
      const draftBlocks = model.blocks.filter((b) => b.type === "draft");
      assert.deepEqual(draftBlocks.map((b) => b.key).sort(), [...EDIT_KEYS, "appendixA"].sort());
      assert.equal(draftBlocks.find((b) => b.key === "appendixA").viewOnly, true);
      for (const key of EDIT_KEYS) assert.equal(model.places.drafts.has(key), true, key);
      for (const [key, beforeId, afterId] of BOUNDS) {
        const [iBefore, iBox, iAfter] = [
          model.blocks.findIndex((b) => b.paraId === beforeId),
          model.blocks.findIndex((b) => b.type === "draft" && b.key === key),
          model.blocks.findIndex((b) => b.paraId === afterId),
        ];
        assert.ok(iBefore >= 0 && iBox > iBefore && iAfter > iBox, `${key}: ${iBefore} < ${iBox} < ${iAfter}`);
      }
      assert.ok(model.blocks.findIndex((b) => b.key === "sec2a") < model.blocks.findIndex((b) => b.key === "sec2b"));
      assert.ok(model.blocks.findIndex((b) => b.key === "sec4f") < model.blocks.findIndex((b) => b.key === "sec4fg"));
    }

    const blankMap = draftsByKey(buildPaperModel({ template: badtParts, mergedDraft: blankBodies, currentCase: CA_001, labItems: [] }).blocks);
    for (const key of EDIT_KEYS) assert.equal(blankMap[key].isEmpty, true, key);

    const fullModel = buildPaperModel({ template: badtParts, mergedDraft: SAMPLE_DRAFT, currentCase: CA_001, labItems: LABS });
    const fullMap = draftsByKey(fullModel.blocks);
    assert.ok(boxText(fullMap.sec2a).includes("[Nguồn: ghi âm]") && boxText(fullMap.sec4f).includes("Đã tiêm 3 mũi") && !boxText(fullMap.sec4f).includes("viêm dạ dày"));
    assert.ok(!boxText(fullMap.sec4e).includes("+ Tay (chuẩn PI") && !boxText(fullMap.sec4e).includes("+ Chân (chuẩn PI"));
    const outsideTexts = fullModel.blocks.filter((b) => b.type === "p").map(pText);
    assert.ok(outsideTexts.some((t) => t.includes("+ Tay (chuẩn PI")) && outsideTexts.some((t) => t.includes("Theo dõi huyết áp buổi sáng")));
    assert.ok(outsideTexts.includes(PREVIEW_DISCLAIMER));
  });

  test("2. Sửa từng khung bằng writeDraftBlock rồi dựng lại: chữ mới vào đúng khung, khung khác không đổi, có trong final", () => {
    const baseMap = draftsByKey(buildPaperModel({ template: badtParts, mergedDraft: SAMPLE_DRAFT, currentCase: CA_001, labItems: LABS }).blocks);
    for (const key of EDIT_KEYS) {
      const marker = `Chữ bác sĩ sửa riêng ${key}`;
      const { nextDraft } = writeDraftBlock(SAMPLE_DRAFT, key, `  ${marker} [Nguồn: bác sĩ]`);
      const nextMap = draftsByKey(buildPaperModel({ template: badtParts, mergedDraft: nextDraft, currentCase: CA_001, labItems: LABS }).blocks);
      assert.ok(boxText(nextMap[key]).includes(`${marker} [Nguồn: bác sĩ]`), key);
      for (const other of EDIT_KEYS) {
        if (other !== key) assert.deepEqual(nextMap[other], baseMap[other], `${key} làm đổi ${other}`);
      }
      const downloaded = xmlText(finalXml(nextDraft));
      assert.ok(downloaded.includes(marker) && !downloaded.includes("[Nguồn:"), `${key} thiếu trong final`);
    }
  });

  test("3. Bác sĩ gõ 'BẢN NHÁP · MỤC 2b' trong ô khác (kể cả khi 2b có chữ hoặc trống): không gom nhầm", () => {
    const decoy = "  BẢN NHÁP · MỤC 2b\n  BẢN NHÁP · MỤC 2b · ĐỀ NGHỊ CỦA BỆNH NHÂN [Nguồn: bác sĩ]";
    const d1 = writeDraftBlock(SAMPLE_DRAFT, "sec2a", decoy).nextDraft;
    const m1 = draftsByKey(buildPaperModel({ template: badtParts, mergedDraft: d1, currentCase: CA_001, labItems: [] }).blocks);
    assert.ok(boxText(m1.sec2a).includes("BẢN NHÁP · MỤC 2b") && !boxText(m1.sec2b).includes("BẢN NHÁP · MỤC 2b · ĐỀ NGHỊ CỦA BỆNH NHÂN [Nguồn:"));
    assert.ok(boxText(m1.sec2b).includes("Cải thiện giấc ngủ"));

    const d2 = writeDraftBlock(d1, "sec2b", "").nextDraft;
    const m2 = draftsByKey(buildPaperModel({ template: badtParts, mergedDraft: d2, currentCase: CA_001, labItems: [] }).blocks);
    assert.ok(boxText(m2.sec2a).includes("BẢN NHÁP · MỤC 2b") && m2.sec2b.isEmpty === true);
  });

  test("4. Chế độ final giữ nguyên từng ký tự XML so với T131 (khớp SHA-256 ghi cứng)", () => {
    const res = prepareWordTemplateData({
      caseRecord: CA_001, doctorUser: DOCTOR,
      payload: { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:45", mergedDraft: SAMPLE_DRAFT, labItems: LABS },
    });
    assert.equal(res.ok, true);
    const xmlDefault = fillBadtTemplateXml(badtParts.documentXml, res.data);
    const xmlExplicit = fillBadtTemplateXml(badtParts.documentXml, res.data, { mode: "final" });
    assert.equal(xmlDefault, xmlExplicit);
    assert.equal(createHash("sha256").update(xmlDefault, "utf8").digest("hex"), T140_FINAL_SHA256);
    assert.equal(createHash("sha256").update(xmlDefault.replace("Ngày: ……/……/……", "Ngày: ……/……/2026"), "utf8").digest("hex"), T131_FINAL_SHA256);
  });

  test("5. Nháp thiếu tiêu đề mục: khung chuyển sang chỉ xem (key: null), không ném lỗi", () => {
    const freeModel = buildPaperModel({ template: badtParts, mergedDraft: "Đau đầu nhẹ 2 ngày [Nguồn: ghi âm]", currentCase: CA_001, labItems: [] });
    const freeDrafts = freeModel.blocks.filter((b) => b.type === "draft");
    assert.equal(freeDrafts.length, 1);
    assert.equal(freeDrafts[0].key, null);
    assert.ok(boxText(freeDrafts[0]).includes("Đau đầu nhẹ 2 ngày"));
    assert.deepEqual(buildPaperModel({ template: badtParts, mergedDraft: "", currentCase: CA_001, labItems: [] }).blocks.filter((b) => b.type === "draft"), []);
  });

  test("6. Số ở 4.1 và B.V.1 trên màn hình (kể cả qua khối Số đo T127) bằng đúng số trong file tải về", () => {
    const entries = [[["bp", "left", "sys"], 128], [["bp", "left", "dia"], 82], [["spo2"], 97], [["thermals", "forehead"], 36.8]];
    const measures = entries.reduce((acc, [at, value]) => setMeasure(acc, at, makeMeasure(value)), createEmptyMeasures());
    const t127Draft = composeLocalDraft({ caseRecord: CA_001, speechText: "Mệt 2 ngày.", measures }).draft;
    assert.ok(["128/82", "97", "36,8"].every((value) => t127Draft.includes(value)));
    const vitalsIds = ["348DA4CF", "38F876DC", "7C525A25", "7E594522", "41BE27C1", "37080170", "492BF5DC", "4F390A30", "5A48A45C", "2FD63DDB", "490FCBA1", "056743BC", "1F150B82", "4D98CB53"];

    for (const draft of [SAMPLE_DRAFT, t127Draft]) {
      const screenBlocks = buildPaperModel({ template: badtParts, mergedDraft: draft, currentCase: CA_001, labItems: LABS }).blocks;
      const finalBlocks = buildSheetModel({ ...badtParts, documentXml: finalXml(draft) }).blocks;
      const allParas = (list) => list.flatMap((b) => (b.type === "table" ? b.rows.flatMap((r) => r.cells).flatMap((c) => allParas(c.blocks)) : b.type === "p" ? [b] : []));
      const [sMap, fMap] = [allParas(screenBlocks), allParas(finalBlocks)].map((ps) => Object.fromEntries(ps.filter((p) => p.paraId).map((p) => [p.paraId, pText(p)])));
      for (const id of vitalsIds) assert.equal(sMap[id], fMap[id], id);
    }
    assert.ok(["lib/word-preview/template-parts.js", "lib/word-export/badt-fill.js", "lib/word-export/badt-history.js", "lib/word-export/badt-admin.js", "lib/word-preview/badt-edit-regions.js", "components/doctor/word-paper-model.js", "test/t132-man-hinh-form-badt.test.js"].every((f) => fs.readFileSync(f, "utf8").split(/\r?\n/).length < 200));
  });
});
