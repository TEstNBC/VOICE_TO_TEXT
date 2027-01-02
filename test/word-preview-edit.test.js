// Test T49 phần B: dữ liệu xem trước của tờ Word giống file tải về. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { BADT_TEMPLATE_RELATIVE_PATH } from "../lib/word-export/badt-docx-builder.js";
import { fillBadtTemplateXml } from "../lib/word-export/badt-fill.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { buildPreviewData, PREVIEW_APPROVED_AT, PREVIEW_DOCTOR_LABEL } from "../lib/word-preview/preview-data.js";

const TEMPLATE = readZipEntries(readFileSync(BADT_TEMPLATE_RELATIVE_PATH)).find((e) => e.name === "word/document.xml").data.toString("utf8");
const CASE = SAMPLE_CASES.find((item) => item.id === "CA-002");
const LABS = CASE.sampleSources.labs;
const compose = (sources = {}) => composeLocalDraft({ caseRecord: CASE, ...sources }).draft;
const FULL = compose({ speechText: CASE.sampleSources.speech, handwritingText: CASE.sampleSources.handwriting, doctorNote: CASE.sampleSources.doctorNote, labItems: LABS });
const EMPTY = compose();
const setBody = (draft, key, text) => replaceEditableBlockInDraft(draft, key, text);

const fill = (draft, labItems = []) => fillBadtTemplateXml(TEMPLATE, buildPreviewData({ mergedDraft: draft, currentCase: CASE, labItems }));
function exportXml(draft, labItems = []) {
  const payload = { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft: toWordSafeDraft(draft), labItems };
  const result = prepareWordTemplateData({ caseRecord: CASE, doctorUser: { name: "BS Demo" }, payload });
  assert.ok(result.ok, result.error);
  return fillBadtTemplateXml(TEMPLATE, result.data);
}
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const wText = (xml) => unesc([...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));

describe("T49 dữ liệu xem trước", () => {
  const cases = {
    "ca đủ nguồn, có xét nghiệm": [FULL, LABS],
    "nháp mẫu trống": [EMPTY, []],
    "chữ tự do, không theo mẫu": ["Đau đầu 2 ngày\nHuyết áp 130/80", LABS],
    "dòng giống tiêu đề": [setBody(setBody(FULL, "sec4a", "5/12 tái khám\nHuyết áp ở nhà 130/80"), "sec2a", "(d) xem\n3/ mất ngủ"), LABS],
    "có thông tin định danh và ký tự lạ": [setBody(FULL, "sec4fg", "Gọi 0912345678 & <b>\u0001 Họ tên: Nguyễn Văn Giả, đau\n\ud800lẻ"), [{ name: "Glucose 0912345678", value: 7.2, unit: "mmol/L", reference: "3,9–6,4", flag: "low" }, null, { name: "x" }]],
    "nháp dài quá giới hạn": [setBody(FULL, "sec4fg", "dòng dài ".repeat(3000)), LABS],
  };
  for (const [name, [draft, labs]] of Object.entries(cases)) {
    test(`${name}: chữ giống file tải về, chỉ khác phần ký`, () => {
      const expected = wText(exportXml(draft, labs)).replace("BS Demo", PREVIEW_DOCTOR_LABEL).replace("Thời điểm xác nhận: 09:30", `Thời điểm xác nhận: ${PREVIEW_APPROVED_AT}`);
      assert.equal(wText(fill(draft, labs)), expected);
    });
  }

  test("nháp rỗng, thiếu tham số không lỗi", () => {
    assert.ok(fillBadtTemplateXml(TEMPLATE, buildPreviewData()).includes("Không đính kèm phiếu xét nghiệm"));
    assert.deepEqual(buildPreviewData({ mergedDraft: null, labItems: "x" }).draftLines, []);
  });

  test("cây import chạy được ở trình duyệt", () => {
    const seen = new Set();
    const visit = (file) => {
      if (seen.has(file)) return;
      seen.add(file);
      const code = readFileSync(file, "utf8");
      assert.doesNotMatch(code, /from\s+["']node:|import\(|process\.env|\bBuffer\b/, file);
      for (const m of code.matchAll(/from\s+["'](\.[^"']+)["']/g)) visit(path.resolve(path.dirname(file), m[1]));
    };
    ["preview-data", "edit-regions", "badt-edit-regions", "write-draft-block"].forEach((name) => visit(path.resolve(`lib/word-preview/${name}.js`)));
    assert.ok(seen.size > 10);
  });
});
