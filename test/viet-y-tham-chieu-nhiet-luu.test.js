// Test T43 phần B: tham chiếu nhiệt lưu (mục 4d) hiện trên tờ mẫu và trong file Word. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { describe, test } from "node:test";
import { pathToFileURL } from "node:url";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";

const LABEL = "Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ";
const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const compose = (handwritingText) => composeVietYDraft({ caseRecord: { id: "CA-002" }, handwritingText });
const parse = (draft) => parseDraftForVietYTemplate(draft.split("\n"));
const WITH_REF = compose("Trán: 36,6 (tham chiếu)\nTrán: 37,2\nBàn chân: 35,8 (tham chiếu)");
const withoutRef = (draft) => draft.split("\n").filter((l) => !l.includes(LABEL)).join("\n");

async function documentXml(mergedDraft) {
  const body = { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] };
  const res = await exportApprovedCaseDocx({ user: DOCTOR, body });
  assert.equal(res.status, 200);
  return readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
}
const textOf = (xml) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");

// Dịch JSX bằng SWC có sẵn của Next rồi render thật ra HTML (không thêm thư viện)
async function renderTables(props) {
  const require = createRequire(import.meta.url);
  const { loadBindings, transform } = require("next/dist/build/swc");
  await loadBindings();
  const source = fs.readFileSync("components/doctor/viet-y-word-tables.js", "utf8");
  const { code } = await transform(source, { jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "automatic" } }, target: "es2022" } });
  const linked = code
    .replace(/"react\/jsx-runtime"/g, JSON.stringify(pathToFileURL(require.resolve("react/jsx-runtime")).href))
    .replace(/"@\/lib\/labs\/lab-priority"/g, JSON.stringify(pathToFileURL("lib/labs/lab-priority.js").href));
  const mod = await import(`data:text/javascript;base64,${Buffer.from(linked).toString("base64")}`);
  const { createElement } = require("react");
  return require("react-dom/server").renderToStaticMarkup(createElement(mod.WordThermalAndPiTables, props));
}

describe("T43-B: parser", () => {
  test("tách dòng tham chiếu nhiệt lưu, giữ số đo", () => {
    const parsed = parse(WITH_REF);
    assert.equal(parsed.tempReferenceLines.length, 2);
    assert.ok(parsed.tempReferenceLines.every((l) => l.startsWith(LABEL)));
    assert.deepEqual(parsed.tempRows, parse(withoutRef(WITH_REF)).tempRows);
  });

  test("không còn dòng số đo thì tham chiếu vẫn không thành số đo", () => {
    const draft = ["4/ TỔNG HỢP", "(d) Nhiệt lưu chuẩn 3 vùng", `  ${LABEL}Trán 36,6 °C; Lòng bàn tay P 36,2 °C; Lòng bàn chân 35,8 °C`].join("\n");
    const parsed = parse(draft);
    assert.ok(parsed.tempRows.every((r) => r.isEmpty && r.tempRaw === "[trống]"));
    assert.equal(parsed.tempReferenceLines.length, 1);
  });

  test("chỉ lấy tham chiếu của mục 4d", () => {
    assert.deepEqual(parse(compose("SpO2: 95% (tham chiếu)")).tempReferenceLines, []);
    assert.deepEqual(parse(`${LABEL}Trán 36,6 °C`).tempReferenceLines, []);
  });
});

describe("T43-B: file Word", () => {
  test("có dòng tham chiếu trong nội dung, ngay sau bảng nhiệt, ngoài các ô số đo", async () => {
    const xml = await documentXml(WITH_REF);
    const lines = parse(WITH_REF).tempReferenceLines;
    for (const line of lines) assert.equal(textOf(xml).split(line).length, 2, line);
    const valueCell = xml.indexOf('w14:paraId="3970DBBA"');
    const at = xml.indexOf("THAM CHIẾU NHIỆT LƯU");
    assert.ok(at > xml.indexOf("</w:tbl>", valueCell) && at < xml.indexOf('w14:paraId="5FABB27B"'));
  });

  test("ngoài khung tham chiếu, nội dung y hệt bản không có tham chiếu", async () => {
    const [a, b] = [await documentXml(WITH_REF), await documentXml(withoutRef(WITH_REF))];
    assert.ok(!b.includes("THAM CHIẾU NHIỆT LƯU") && !textOf(b).includes(LABEL));
    const end = a.indexOf('<w:p w14:paraId="5FABB27B"');
    const start = a.lastIndexOf("</w:tbl>", end) + "</w:tbl>".length;
    const endB = b.indexOf('<w:p w14:paraId="5FABB27B"');
    const startB = b.lastIndexOf("</w:tbl>", endB) + "</w:tbl>".length;
    // T45: khi có khung tham chiếu, bảng nhiệt được đưa từ bảng nổi về trong dòng (chỉ khác đúng thẻ tblpPr này)
    const at = b.lastIndexOf("<w:tblpPr", startB);
    const inlineHead = b.slice(0, at) + b.slice(b.indexOf("/>", at) + 2, startB);
    assert.equal(a.slice(0, start) + a.slice(end), inlineHead + b.slice(endB));
  });
});

describe("T43-B: màn hình", () => {
  test("hiện dưới bảng nhiệt, ngoài vùng cuộn ngang và tự xuống dòng", async () => {
    const parsed = parse(WITH_REF);
    const html = await renderTables({ tempRows: parsed.tempRows, piRows: parsed.piRows, tempReferenceLines: parsed.tempReferenceLines });
    for (const line of parsed.tempReferenceLines) assert.equal(html.split(line).length, 2, line);
    assert.match(html, /<\/table><\/div><div class="[^"]*break-words[^"]*"><p>Tham chiếu/);
  });

  test("không có tham chiếu thì HTML y hệt khi không truyền gì", async () => {
    const { tempRows, piRows } = parse(withoutRef(WITH_REF));
    const html = await renderTables({ tempRows, piRows, tempReferenceLines: [] });
    assert.equal(html, await renderTables({ tempRows, piRows }));
    assert.ok(!html.includes("break-words"));
  });

  test("tờ mẫu truyền dòng tham chiếu xuống bảng", () => {
    const sheet = fs.readFileSync("components/doctor/viet-y-word-sheet.js", "utf8");
    assert.match(sheet, /tempReferenceLines=\{parsed\.tempReferenceLines\}/);
  });
});

describe("T43-B: sửa rồi lưu ngược", () => {
  test("sửa ô 4d không làm mất hay nhân đôi dòng tham chiếu", () => {
    const body = extractEditableBlocksFromDraft(WITH_REF).blocks.sec4d;
    let draft = replaceEditableBlockInDraft(WITH_REF, "sec4d", body);
    assert.equal(draft, WITH_REF);
    draft = replaceEditableBlockInDraft(draft, "sec4d", body.replace("37,2", "36,7"));
    draft = replaceEditableBlockInDraft(draft, "sec4d", extractEditableBlocksFromDraft(draft).blocks.sec4d);
    assert.deepEqual(parse(draft).tempReferenceLines, parse(WITH_REF).tempReferenceLines);
    assert.ok(parse(draft).tempRows[0].tempRaw.includes("36,7"));
  });
});

describe("T43 — bác sĩ sửa tay dòng tham chiếu", () => {
  test("đổi dấu đầu dòng vẫn không thành số đo", () => {
    for (const line of ["+ Tham chiếu ghi trong nguồn: Trán 36.6°C", "– Tham chiếu ghi trong nguồn: Trán 36.6°C", "Tham chiếu: Trán 36.6°C"]) {
      const draft = ["4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE", "(d) Nhiệt lưu chuẩn 3 vùng", line, "(e) PI 8 kinh"];
      const parsed = parseDraftForVietYTemplate(draft);
      assert.deepEqual(parsed.tempReferenceLines.length, 1, line);
      assert.doesNotMatch(JSON.stringify(parsed.tempRows), /36[.,]6(?!\d)/, line);
    }
  });
});
