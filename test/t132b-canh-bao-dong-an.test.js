// Kiểm thử T132b: dòng bác sĩ gõ mà không in được ra Word phải có cảnh báo trên tờ giấy; mẫu cũ không dựng thành tờ thiếu chữ.
// Chỉ dùng dữ liệu giả mã ca CA-001.

import assert from "node:assert/strict";
import fs from "node:fs";
import { before, describe, test } from "node:test";
import { buildPaperModel } from "../components/doctor/word-paper-model.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { getBadtTemplateParts } from "../lib/word-preview/template-parts.js";
import { writeDraftBlock } from "../lib/word-preview/write-draft-block.js";

const CA = { id: "CA-001", recordCode: "HS-2026-0101", age: 58, gender: "Nam", visitTime: "08:30" };
const textOf = (b) => (b.inlines ?? []).map((i) => (i.type === "text" ? i.text : "")).join("");
let parts;
let base;

const model = (mergedDraft, template = parts) => buildPaperModel({ template, mergedDraft, currentCase: CA, labItems: [] });
const boxOf = (draft, key) => model(draft).blocks.find((b) => b.type === "draft" && b.key === key);
const allText = (m) => JSON.stringify(m.blocks);

before(async () => {
  parts = await getBadtTemplateParts();
  base = composeVietYDraft({ caseRecord: CA, handwritingText: "Trán 36,7. Lòng bàn tay 36,2. Lòng bàn chân 35,1." });
});

describe("T132b: không dòng nào của 4d, 4e biến mất trong im lặng", () => {
  for (const [key, line] of [
    ["sec4d", "Nhiệt lưu thấp hơn hôm qua"], ["sec4d", "Bảng nhiệt đo lại chiều nay"], ["sec4d", "Chuẩn III đo lại"],
    ["sec4e", "Bảng PI đo lại chiều nay"], ["sec4e", "Lưu lượng thẩm thấu giảm"],
  ]) {
    test(`${key}: "${line}" hiện trên tờ hoặc nằm trong cảnh báo`, () => {
      const draft = writeDraftBlock(base, key, `  ${line}`).nextDraft;
      const box = boxOf(draft, key);
      const inBox = box.blocks.some((b) => textOf(b).includes(line));
      const warned = (box.hiddenLines ?? []).some((l) => l.includes(line));
      assert.ok(inBox || warned, "Dòng biến mất không cảnh báo");
      if (warned) assert.match(box.title, /có 1 dòng không in đủ ra Word/);
    });
  }

  test('gõ lại tiêu đề "(d)" trong khung 4d: dòng không in được nên khung phải báo', () => {
    const box = boxOf(writeDraftBlock(base, "sec4d", "  Trán: 36,7°C\n  (d)").nextDraft, "sec4d");
    assert.equal(box.hiddenLines.length, 1);
    assert.match(box.title, /có 1 dòng không in đủ ra Word/);
  });

  test("nháp thường và dòng đã hiện trong khung thì không cảnh báo thừa", () => {
    for (const draft of [base, writeDraftBlock(base, "sec4d", "  Trán: 36,7°C\n\n  Nhiệt phòng 36,8\n  Bàn chân lạnh").nextDraft]) {
      for (const key of ["sec4d", "sec4e"]) assert.equal(boxOf(draft, key).hiddenLines?.length ?? 0, 0, key);
    }
  });
});

describe("T132b: mẫu cũ, thứ tự (f)(g), chữ hướng dẫn", () => {
  test("mẫu không phải form BADT: trả null để hiện thông báo lỗi, không dựng tờ thiếu chữ", async () => {
    const parts = await getBadtTemplateParts();
    assert.equal(model(base, { ...parts, documentXml: parts.documentXml.replaceAll("37080170", "00000000") }), null);
    assert.ok(model(base));
  });

  test("địa chỉ tải mẫu đổi theo form mới để không dùng bản trình duyệt còn giữ", () => {
    assert.match(fs.readFileSync("hooks/use-word-template.js", "utf8"), /"\/api\/mau-word\?v=badt"/);
  });

  test("(g) đứng trước (f): mỗi khung vẫn hiện đúng chữ của mình", () => {
    const draft = ["4/ TỔNG HỢP", "(g) Tiền sử, ưu tiên cắt nguy cơ", "- Tiền sử viêm dạ dày", "- Dị ứng tôm", "(f) Tiêm chủng / F0", "  Đã tiêm 3 mũi"].join("\n");
    const m = model(draft);
    const text = (key) => JSON.stringify(m.blocks.find((b) => b.type === "draft" && b.key === key));
    assert.ok(text("sec4f").includes("Đã tiêm 3 mũi") && !text("sec4f").includes("dạ dày"));
    assert.ok(text("sec4fg").includes("viêm dạ dày") && text("sec4fg").includes("Dị ứng tôm") && !text("sec4fg").includes("3 mũi"));
    assert.ok(allText(m).includes("Đã tiêm 3 mũi"));
  });

  test("thanh công cụ không còn nhắc ô số đo", () => {
    assert.equal(fs.readFileSync("components/doctor/word-paper-toolbar.js", "utf8").includes("ô số đo"), false);
  });
});
