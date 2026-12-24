// Test T49 phần B: dữ liệu xem trước, khung sửa và ô số đo của tờ Word. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { WORD_EXPORT_DISCLAIMER } from "../lib/word-export/constants.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { prepareWordTemplateData } from "../lib/word-export/template-schema.js";
import { fillPiTable, fillTemperatureTable } from "../lib/word-export/viet-y-tables-fill.js";
import { fillVietYTemplateXml } from "../lib/word-export/viet-y-template-fill.js";
import { attachEditRegions, MEASURE_CELLS, PREVIEW_DISCLAIMER } from "../lib/word-preview/edit-regions.js";
import { readMeasureCell, writeMeasureCell } from "../lib/word-preview/measure-cells.js";
import { buildPreviewData, PREVIEW_APPROVED_AT, PREVIEW_DOCTOR_LABEL } from "../lib/word-preview/preview-data.js";
import { buildSheetModel } from "../lib/word-preview/sheet-model.js";

const zip = new Map(readZipEntries(readFileSync("assets/templates/viet-y-benh-an-mau.docx")).map((e) => [e.name, e.data.toString("utf8")]));
const TEMPLATE = zip.get("word/document.xml");
const CASE = SAMPLE_CASES.find((item) => item.id === "CA-002");
const LABS = CASE.sampleSources.labs;
const compose = (sources = {}) => composeLocalDraft({ caseRecord: CASE, ...sources }).draft;
const FULL = compose({ speechText: CASE.sampleSources.speech, handwritingText: CASE.sampleSources.handwriting, doctorNote: CASE.sampleSources.doctorNote, labItems: LABS });
const EMPTY = compose();
const bodyOf = (draft, key) => extractEditableBlocksFromDraft(draft).blocks[key];
const setBody = (draft, key, text) => replaceEditableBlockInDraft(draft, key, text);
const cellBy = (rowKey, field) => Object.values(MEASURE_CELLS).find((c) => c.rowKey === rowKey && c.field === field);

const fill = (draft, labItems = []) => fillVietYTemplateXml(TEMPLATE, buildPreviewData({ mergedDraft: draft, currentCase: CASE, labItems }));
function exportXml(draft, labItems = []) {
  const payload = { workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft: toWordSafeDraft(draft), labItems };
  const result = prepareWordTemplateData({ caseRecord: CASE, doctorUser: { name: "BS Demo" }, payload });
  assert.ok(result.ok, result.error);
  return fillVietYTemplateXml(TEMPLATE, result.data);
}
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const wText = (xml) => unesc([...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
function cellText(xml, paraId) {
  const at = xml.indexOf(`w14:paraId="${paraId}"`);
  return wText(xml.slice(at, xml.indexOf("</w:p>", at)));
}
const cellTexts = (xml) => Object.fromEntries(Object.keys(MEASURE_CELLS).map((id) => [id, cellText(xml, id)]));

// Bộ chuyển nhỏ XML -> Block theo hợp đồng, độc lập với phần A
function toBlocks(xml) {
  const blocks = [];
  let depth = 0;
  let start = 0;
  const body = xml.slice(xml.indexOf("<w:body>"));
  for (const m of body.matchAll(/<w:(tbl|p)(?: [^>]*)?>|<\/w:(tbl|p)>/g)) {
    if (m[1]) {
      if (depth === 0) start = m.index;
      depth += 1;
    } else if ((depth -= 1) === 0) {
      const part = body.slice(start, m.index);
      const paraId = m[2] === "p" ? part.match(/^<w:p [^>]*w14:paraId="(\w+)"/)?.[1] : undefined;
      const text = wText(part);
      blocks.push(m[2] === "p" ? { type: "p", paraId, style: {}, inlines: text ? [{ type: "text", text, style: {} }] : [] } : { type: "table", text, rows: [] });
    }
  }
  return blocks;
}
const realBlocks = (xml) => buildSheetModel({ documentXml: xml, stylesXml: zip.get("word/styles.xml"), numberingXml: zip.get("word/numbering.xml") }).blocks;
const flatten = (blocks) => blocks.flatMap((b) => (b.type === "draft" ? b.blocks : [b]));
const textOf = (b) => (b.inlines ?? []).map((i) => i.text ?? "").join("");
const draftsOf = (blocks) => Object.fromEntries(blocks.filter((b) => b.type === "draft").map((b) => [b.key, b]));
const regionText = (block) => block.blocks.map(textOf).join("\n");
const ALL_KEYS = Object.keys(extractEditableBlocksFromDraft(EMPTY).blocks);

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
    assert.ok(fillVietYTemplateXml(TEMPLATE, buildPreviewData()).includes("Không đính kèm phiếu xét nghiệm"));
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
    ["preview-data", "edit-regions", "measure-cells"].forEach((name) => visit(path.resolve(`lib/word-preview/${name}.js`)));
    assert.ok(seen.size > 10);
  });
});

for (const [name, convert] of [["bộ chuyển trong test", toBlocks], ["buildSheetModel", realBlocks]]) {
  describe(`T49 khung sửa (${name})`, () => {
    const attach = (draft, labs = []) => attachEditRegions(convert(fill(draft, labs)), draft);

    test("mọi ô của nháp có đúng một khối; không mất, không đảo đoạn, không sửa đầu vào", () => {
      for (const draft of [FULL, EMPTY]) {
        const input = convert(fill(draft, LABS));
        const copy = structuredClone(input);
        const out = attachEditRegions(input, draft);
        assert.deepEqual(input, copy);
        assert.deepEqual(out.filter((b) => b.type === "draft").map((b) => b.key).sort(), [...ALL_KEYS].sort());
        const restore = (b) => (textOf(b) === PREVIEW_DISCLAIMER ? { ...b, inlines: [{ ...b.inlines[0], text: WORD_EXPORT_DISCLAIMER }] } : b);
        assert.deepEqual(flatten(out).map(restore), input);
      }
    });

    test("chữ của ô nào nằm trong khối của ô đó", () => {
      let draft = FULL;
      const keys = ALL_KEYS.filter((key) => !["sec4d", "sec4e", "appendixA"].includes(key));
      for (const key of keys) draft = setBody(draft, key, `Dòng một ${key}\nDòng hai ${key}`);
      const drafts = draftsOf(attach(draft, LABS));
      for (const key of keys) {
        assert.equal(drafts[key].isEmpty, false, key);
        for (const other of keys) assert.equal(`${regionText(drafts[key])}\n`.includes(`Dòng hai ${other}\n`), other === key, `${key} / ${other}`);
      }
    });

    test("ô trống vẫn có khối tại đúng neo", () => {
      let draft = FULL;
      for (const key of ALL_KEYS) draft = setBody(draft, key, "");
      const out = attach(draft);
      const drafts = draftsOf(out);
      for (const key of ALL_KEYS.filter((k) => k !== "appendixA")) assert.equal(drafts[key].isEmpty, true, key);
      const next = (key, step) => out[out.indexOf(drafts[key]) + step];
      assert.equal(next("sec1", 1).paraId, "22E16BA2");
      assert.equal(next("sec2a", -1).paraId, "3CEAE458");
      assert.equal(next("sec3", -1).paraId, "74EA97E4");
      assert.equal(next("sec4d", -1).type, "table");
      assert.equal(next("sec4e", -1).type, "table");
      assert.equal(next("sec4f", -1).paraId, "4843392F");
      assert.equal(next("sec4fg", -1).paraId, "55F5A587");
      assert.equal(next("sec5", 1).paraId, "5C40B923");
      assert.equal(next("sec6", -1).paraId, "3A0B5B57");
    });

    test("tách 4f và 4g khi chỉ một ô có chữ, hoặc không truyền nháp", () => {
      const onlyF = draftsOf(attach(setBody(setBody(FULL, "sec4fg", ""), "sec4f", "Đã tiêm 3 mũi")));
      assert.match(regionText(onlyF.sec4f), /Đã tiêm 3 mũi/);
      assert.equal(onlyF.sec4fg.isEmpty, true);
      const onlyG = draftsOf(attach(setBody(FULL, "sec4f", "")));
      assert.equal(onlyG.sec4f.isEmpty, true);
      assert.match(regionText(onlyG.sec4fg), /Ưu tiên cắt nguy cơ/);
      const noDraft = draftsOf(attachEditRegions(convert(fill(FULL))));
      assert.deepEqual(Object.keys(noDraft).sort(), [...ALL_KEYS].sort());
    });

    test("dòng gõ giống tiêu đề khung hay phụ lục không bị gom nhầm", () => {
      const fake = "BẢN NHÁP · MỤC 2b · ĐỀ NGHỊ CỦA BỆNH NHÂN\n– PHỤ LỤC B — BẢNG TOÀN BỘ\n5/12 tái khám\n(d) xem";
      const drafts = draftsOf(attach(setBody(FULL, "sec2a", fake), LABS));
      for (const line of ["BẢN NHÁP · MỤC 2b", "5/12 tái khám", "(d) xem"]) assert.ok(regionText(drafts.sec2a).includes(line), line);
      assert.match(regionText(drafts.sec2b), /BS điền/);
      assert.match(regionText(drafts.appendixA), /^PHỤ LỤC A/);
    });

    test("4d: khung tham chiếu và dòng gõ tự do có chỗ sửa", () => {
      const reference = "  Tham chiếu: trán 36,5–36,9";
      const drafts = draftsOf(attach(setBody(FULL, "sec4d", `${bodyOf(FULL, "sec4d")}\n${reference}\nBác sĩ ghi thêm`)));
      assert.match(regionText(drafts.sec4d), /Tham chiếu: trán/);
      assert.deepEqual(drafts.sec4d.hiddenLines, ["Bác sĩ ghi thêm"]);
      assert.equal(draftsOf(attach(FULL)).sec4d.hiddenLines, undefined);
      assert.equal(draftsOf(attach(FULL)).sec4e.hiddenLines, undefined);
    });

    test("không ghi như đã ký; nháp không theo mẫu thì khung chỉ xem", () => {
      const out = attach(FULL, LABS);
      assert.ok(!flatten(out).some((b) => /đã được bác sĩ kiểm tra/.test(textOf(b))));
      const free = attach("Đau đầu 2 ngày").filter((b) => b.type === "draft");
      assert.deepEqual(free.map((b) => [b.key, b.title.slice(0, 6)]), [[null, "MỤC 2a"]]);
      assert.deepEqual(attach("").filter((b) => b.type === "draft"), []);
    });
  });
}

describe("T49 ô số đo", () => {
  test("MEASURE_CELLS khớp ô của bản xuất Word", () => {
    const ids = Object.keys(MEASURE_CELLS);
    assert.equal(ids.length, 43);
    const tempRows = ["head", "palm", "sole"].map((key) => ({ key, tempRaw: `${key}-temp` }));
    const piKeys = [...new Set(Object.values(MEASURE_CELLS).filter((c) => c.blockKey === "sec4e").map((c) => c.rowKey))];
    const piRows = piKeys.map((key) => ({ key, ...Object.fromEntries(["piLeft", "piRight", "prLeft", "prRight", "wave"].map((f) => [f, `${key}-${f}`])) }));
    const xml = fillPiTable(fillTemperatureTable(TEMPLATE, tempRows), piRows);
    for (const id of ids) assert.equal(cellText(xml, id), `${MEASURE_CELLS[id].rowKey}-${MEASURE_CELLS[id].field}`);
  });

  const starts = { "ca đủ nguồn": FULL, "nháp mẫu trống": EMPTY, "ô 4d, 4e bị xóa trắng": setBody(setBody(FULL, "sec4d", ""), "sec4e", "") };
  for (const [name, start] of Object.entries(starts)) {
    test(`${name}: ghi -> đọc -> điền Word đủ 43 ô, ô khác không đổi, xóa thì về trống`, () => {
      const before = cellTexts(fill(start));
      const isBlank = (text) => ["[trống]", "[chưa có trong nguồn]"].includes(text);
      Object.entries(MEASURE_CELLS).forEach(([id, cell], i) => {
        const value = cell.field === "temp" ? "36,2" : cell.field === "wave" ? "đều nhẹ" : `${(i % 9) + 1},5`;
        const next = writeMeasureCell(start, cell, value);
        assert.equal(readMeasureCell(next, cell), value, cell.label);
        const after = cellTexts(fill(next));
        assert.ok(after[id].includes(value), `${cell.label}: ${after[id]}`);
        for (const other of Object.keys(before)) {
          if (other !== id && !(isBlank(before[other]) && isBlank(after[other]))) assert.equal(after[other], before[other], `${cell.label} -> ${other}`);
        }
        const blocks = extractEditableBlocksFromDraft(next).blocks;
        for (const key of ALL_KEYS) if (key !== cell.blockKey) assert.equal(blocks[key], bodyOf(start, key));
        const cleared = writeMeasureCell(next, cell, "  ");
        assert.equal(readMeasureCell(cleared, cell), "");
        assert.ok(isBlank(cellText(fill(cleared), id)));
      });
    });
  }

  test("điền lần lượt cả 43 ô thì giữ đủ mọi số", () => {
    let draft = EMPTY;
    const values = Object.entries(MEASURE_CELLS).map(([id, cell], i) => [id, cell, cell.field === "temp" ? `36,${i}` : cell.field === "wave" ? `đều ${i}` : `${i},5`]);
    for (const [, cell, value] of values) draft = writeMeasureCell(draft, cell, value);
    const xml = fill(draft);
    for (const [id, cell, value] of values) {
      assert.equal(readMeasureCell(draft, cell), value);
      assert.ok(cellText(xml, id).includes(value), cell.label);
    }
    for (const [, cell] of values) draft = writeMeasureCell(draft, cell, "");
    assert.equal(draft, EMPTY); // về đúng bản ghép ban đầu
  });

  test("nhận xét đổi theo ngưỡng, ghi chú và nhãn nguồn giữ nguyên", () => {
    const head = cellBy("head", "temp");
    const line = (draft) => bodyOf(draft, "sec4d").split("\n")[0];
    assert.equal(line(FULL), "  Trán (36,50–36,90°C): 36,3°C | ngoài chuẩn (< min) (thiếu nhiệt)");
    for (const [value, flag] of [["36,7", "trong chuẩn"], ["36.5", "trong chuẩn"], ["36,9", "trong chuẩn"], ["37,2", "ngoài chuẩn (> max)"], ["36,49", "ngoài chuẩn (< min)"]]) {
      assert.equal(line(writeMeasureCell(FULL, head, value)), `  Trán (36,50–36,90°C): ${value}°C | ${flag} (thiếu nhiệt)`);
    }
    assert.equal(line(writeMeasureCell(FULL, head, "")), "  Trán (36,50–36,90°C): [chưa có trong nguồn] | (thiếu nhiệt)");
    const pi = cellBy("phoi", "piLeft");
    const piLine = (draft) => bodyOf(draft, "sec4e").split("\n")[0];
    assert.equal(piLine(writeMeasureCell(FULL, pi, "3,5")), "  Phổi (Tay >3,5–<9): PI(T): 3,5 [ngoài chuẩn < min] | PI(P): 5,8");
    assert.equal(piLine(writeMeasureCell(FULL, pi, "4,2")), "  Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 5,8");
    assert.equal(piLine(writeMeasureCell(FULL, pi, "9")), "  Phổi (Tay >3,5–<9): PI(T): 9 [ngoài chuẩn > max] | PI(P): 5,8");
    assert.equal(piLine(writeMeasureCell(FULL, cellBy("phoi", "wave"), "đều")), "  Phổi (Tay >3,5–<9): PI(T): 2,2 [ngoài chuẩn < min] | PI(P): 5,8 | PR(T): (trống) | PR(P): (trống) | Sóng: đều");
    // Bản ghép có thể ra dòng có Sóng mà thiếu PR; đọc theo nhãn, ghi lại thì đủ cột
    const noPr = setBody(FULL, "sec4e", "  Phổi (Tay >3,5–<9): PI(T): 4 | PI(P): 5 | Sóng: đều");
    assert.deepEqual(["prLeft", "wave"].map((field) => readMeasureCell(noPr, cellBy("phoi", field))), ["", "đều"]);
    assert.match(piLine(writeMeasureCell(noPr, pi, "6")), /PI\(T\): 6 \| PI\(P\): 5 \| PR\(T\): \(trống\) \| PR\(P\): \(trống\) \| Sóng: đều$/);
    const sourced = setBody(FULL, "sec4e", "- Phổi (N.cái) | 2,2 | 5,8 | 80 | 82 | đều | ghi thêm [Nguồn: viết tay]");
    assert.match(piLine(writeMeasureCell(sourced, pi, "4")), /^- Phổi \(N\.cái\): PI\(T\): 4 \| 5,8 \| 80 \| 82 \| đều \| ghi thêm \[Nguồn: viết tay\]$/);
  });

  test("chữ lạ không làm hỏng dòng, không lấn ô khác", () => {
    const nasty = ["36|7", "36\n7\r\n8", "36,7)(", "[Nguồn: a", "a]b[c", "[ngoài chuẩn", "PI(P): 9", "Tham chiếu: 5", "5/ X", "(e) X", "chân lạnh, tay", "xem mật, thận", "PHỤ LỤC A", "[4,2?]", "──", "$1 $&", "Lòng bàn chân: 40", "1/ THÔNG TIN"];
    for (const start of [FULL, EMPTY]) {
      const before = cellTexts(fill(start));
      for (const [at, value] of nasty.entries()) {
        // Mỗi chữ lạ thử trên 6 ô rải đều, dịch dần để cả bảng đều được thử
        for (const [id, cell] of Object.entries(MEASURE_CELLS).filter((_, i) => i % 8 === at % 8)) {
          const next = writeMeasureCell(start, cell, value);
          const read = readMeasureCell(next, cell);
          assert.equal(writeMeasureCell(next, cell, read), next, `${value} @ ${cell.label}`);
          const after = cellTexts(fill(next));
          for (const other of Object.keys(before)) {
            if (other !== id && !/^\[(trống|chưa)/.test(before[other])) assert.equal(after[other], before[other], `"${value}" @ ${cell.label} -> ${MEASURE_CELLS[other].label}`);
            if (other !== id && /^\[(trống|chưa)/.test(before[other])) assert.match(after[other], /^\[(trống|chưa)/, `"${value}" @ ${cell.label} -> ${MEASURE_CELLS[other].label}`);
          }
          const blocks = extractEditableBlocksFromDraft(next).blocks;
          for (const key of ALL_KEYS) if (key !== cell.blockKey) assert.equal(blocks[key], bodyOf(start, key), `${value} ${key}`);
          assert.equal(writeMeasureCell(writeMeasureCell(next, cell, "1"), cell, "").includes("undefined"), false);
        }
      }
    }
    assert.equal(readMeasureCell(writeMeasureCell(FULL, cellBy("phoi", "piLeft"), "[4,2?]"), cellBy("phoi", "piLeft")), "[4,2?]");
  });

  test("câu bác sĩ gõ tự do được giữ, số đo vẫn vào đúng ô", () => {
    const free = ["Thận yếu, xem lại", "Ghi chú: bàn tay lạnh", "PI Phổi T: 2,2 | P: 5,8; Đại tràng T: 3,2 | P: 6,5"];
    const draft = setBody(setBody(FULL, "sec4e", `${free[0]}\n${free[2]}\n${bodyOf(FULL, "sec4e")}`), "sec4d", `${free[1]}\n${bodyOf(FULL, "sec4d")}`);
    for (const [rowKey, field] of [["than", "piLeft"], ["phoi", "prLeft"], ["palm", "temp"], ["daitrang", "piRight"]]) {
      const cell = cellBy(rowKey, field);
      const id = Object.keys(MEASURE_CELLS).find((key) => MEASURE_CELLS[key] === cell);
      const next = writeMeasureCell(draft, cell, "36,1");
      for (const line of free) assert.ok(next.includes(line), line);
      assert.equal(readMeasureCell(next, cell), "36,1");
      assert.ok(cellText(fill(next), id).includes("36,1"), rowKey);
    }
  });

  test("gõ từng phím đọc lại đúng chữ vừa gõ; nháp trống giữ nguyên", () => {
    const cell = cellBy("sole", "temp");
    let draft = EMPTY;
    for (const typed of ["3", "36", "36,", "36,1"]) {
      draft = writeMeasureCell(draft, cell, typed);
      assert.equal(readMeasureCell(draft, cell), typed);
    }
    for (const blank of ["", null, undefined, "Chữ tự do"]) {
      assert.equal(readMeasureCell(blank, cell), "");
      assert.equal(writeMeasureCell(blank, cell, "36"), blank ?? "");
    }
    assert.equal(writeMeasureCell(FULL, cell, readMeasureCell(FULL, cell)), FULL);
  });
});
