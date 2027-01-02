// Kiểm thử T136: huyết áp nghe được từ lời nói chỉ làm đề xuất, không tự vào Mục 4(a) hay cảnh báo xung đột.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { findMeasureConflicts } from "../lib/measures/conflicts.js";
import { makeMeasure, setMeasure } from "../lib/measures/measures-state.js";
import { buildSpokenSuggestions } from "../lib/measures/spoken-suggestions.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { parseVietYPhieu } from "../lib/merge/viet-y-phieu-parser.js";

const extractSection = (draft, startMarker, endMarker) => {
  const from = draft.indexOf(startMarker);
  const to = endMarker ? draft.indexOf(endMarker, from) : draft.length;
  return from >= 0 ? draft.slice(from, to >= 0 ? to : draft.length) : "";
};

describe("T136 — huyết áp nghe được không tự vào bệnh án", () => {
  it("1. Ba câu trong bảng: chưa xác nhận thì 4a trống, chỉ hiện đề xuất đúng khi có nói rõ tay", () => {
    const cases = [
      { speechText: "huyết áp tay trái 128/82", expectedDisplay: ["128/82 mmHg"], forbidden: ["128/82"] },
      { speechText: "huyết áp 128/82", expectedDisplay: [], forbidden: ["128/82"] },
      { speechText: "tay trái 130/85, huyết áp tay trái 128/82", expectedDisplay: ["128/82 mmHg"], forbidden: ["130/85", "128/82"] },
    ];
    for (const c of cases) {
      const suggestions = buildSpokenSuggestions(c.speechText, null);
      assert.deepEqual(suggestions.map((s) => s.display), c.expectedDisplay);

      const extracted = extractVietYClinicalData({ speechText: c.speechText });
      assert.equal(extracted.boTuChuan.bpLeft, "");
      assert.equal(extracted.boTuChuan.bpRight, "");
      assert.equal(extracted.boTuChuan.bpGeneral, "");

      const { draft } = composeLocalDraft({ speechText: c.speechText });
      const sec4a = extractSection(draft, "(a) Áp huyết", "(b) pH");
      assert.ok(sec4a.includes("Áp huyết: [chưa có trong nguồn]"), `4a phải trống cho "${c.speechText}"`);
      for (const bad of c.forbidden) assert.ok(!sec4a.includes(bad), `4a không được chứa ${bad}`);
    }
  });

  it("2. Chữ viết tay hoặc ghi chú bác sĩ có HA tay trái 128/82 vẫn vào 4a; parseVietYPhieu bỏ huyết áp từ entries nguồn ghi âm", () => {
    for (const input of [{ handwritingText: "HA tay trái 128/82" }, { doctorNote: "HA tay trái 128/82" }]) {
      const { draft } = composeLocalDraft(input);
      const sec4a = extractSection(draft, "(a) Áp huyết", "(b) pH");
      assert.match(sec4a, /Áp huyết: T: 128\/82 \/ P: \[chưa có\] mmHg/);
    }

    const fromSpeechPhieu = parseVietYPhieu({
      combinedText: "- Tay trái: 128/82 | Nhịp tim: 76",
      entries: [{ source: "ghi âm", text: "- Tay trái: 128/82 | Nhịp tim: 76" }],
      guard: (t) => t,
    });
    assert.equal(fromSpeechPhieu.vitals.bpLeft, "");
    assert.equal(fromSpeechPhieu.vitals.bpRight, "");
    assert.equal(fromSpeechPhieu.vitals.hrLeft, "76");

    const mixedPhieu = parseVietYPhieu({
      maskedHandwriting: "- Tay trái: 128/82",
      combinedText: "- Tay trái: 128/82\n- Tay phải: 150/90",
      entries: [
        { source: "viết tay", text: "- Tay trái: 128/82" },
        { source: "ghi âm", text: "- Tay phải: 150/90" },
        { source: "bác sĩ", text: "" },
      ],
      guard: (t) => t,
    });
    assert.equal(mixedPhieu.vitals.bpLeft, "128/82");
    assert.equal(mixedPhieu.vitals.bpRight, "");
  });

  it("3. Lời nói 150/90 cùng ghi chú 128/82 thì 4a lấy 128/82 và không lẫn 150/90", () => {
    const general = composeLocalDraft({ speechText: "huyết áp 150/90", doctorNote: "HA 128/82" });
    const sec4aGeneral = extractSection(general.draft, "(a) Áp huyết", "(b) pH");
    assert.ok(sec4aGeneral.includes("Áp huyết: 128/82 mmHg"));
    assert.ok(!sec4aGeneral.includes("150/90"));

    const sided = composeLocalDraft({ speechText: "huyết áp tay trái 150/90, huyết áp tay phải 145/90", doctorNote: "HA tay trái 128/82" });
    const sec4aSided = extractSection(sided.draft, "(a) Áp huyết", "(b) pH");
    assert.match(sec4aSided, /Áp huyết: T: 128\/82 \/ P: \[chưa có\] mmHg/);
    assert.ok(!sec4aSided.includes("150/90") && !sec4aSided.includes("145/90"));
  });

  it("4. Nhịp tim và SpO2 từ lời nói còn nguyên (không đổi bên); câu chữ gốc ở Mục 2(a) không đổi", () => {
    const speech1 = "huyết áp tay trái 128/82, nhịp tim 76";
    const data1 = extractVietYClinicalData({ speechText: speech1 });
    assert.equal(data1.boTuChuan.bpLeft, "");
    assert.equal(data1.boTuChuan.hrLeft, "");
    assert.equal(data1.boTuChuan.hrRight, "");
    assert.equal(data1.boTuChuan.hrGeneral, "76");

    const speech2 = "Đau đầu hai ngày nay. Huyết áp tay trái 128/82, nhịp tim 76, SpO2 98%.";
    const { draft } = composeLocalDraft({ speechText: speech2 });
    const sec2 = extractSection(draft, "2/ HIỆN TRẠNG", "3/ HIỆN TRẠNG");
    const sec4a = extractSection(draft, "(a) Áp huyết", "(b) pH");
    assert.ok(sec2.includes("Đau đầu hai ngày nay"));
    assert.ok(sec4a.includes("Áp huyết: [chưa có trong nguồn] | Nhịp tim: 76 l/p | SpO2: 98%"));

    // Nhịp tim ghi rõ theo tay trái vẫn giữ đúng tay trái dù huyết áp bị chặn
    const sidedHr = extractVietYClinicalData({ speechText: "Tay trái: 128/82 | Nhịp tim: 76" });
    assert.equal(sidedHr.boTuChuan.bpLeft, "");
    assert.equal(sidedHr.boTuChuan.hrLeft, "76");
    assert.equal(sidedHr.boTuChuan.hrRight, "");
  });

  it("5. Xác nhận bằng setMeasure thì 4a có đúng số; nhận riêng tay phải không thêm dòng không ghi tay nào", () => {
    const speechText = "huyết áp 130/85, huyết áp tay phải 124/80";
    let measures = setMeasure(null, ["bp", "right", "sys"], makeMeasure(124, "ghi_am"));
    measures = setMeasure(measures, ["bp", "right", "dia"], makeMeasure(80, "ghi_am"));

    const { draft } = composeLocalDraft({ speechText, measures });
    const sec4a = extractSection(draft, "(a) Áp huyết", "(b) pH");
    assert.match(sec4a, /Áp huyết: T: \[chưa có\] \/ P: 124\/80 mmHg/);
    assert.ok(!sec4a.includes("không ghi tay nào"), "không được thêm dòng không ghi tay nào từ huyết áp lời nói");
    assert.ok(!sec4a.includes("130/85"));

    // Nhận thêm tay trái thì 4a đủ cả hai tay
    measures = setMeasure(measures, ["bp", "left", "sys"], makeMeasure(128, "ghi_am"));
    measures = setMeasure(measures, ["bp", "left", "dia"], makeMeasure(82, "ghi_am"));
    const both = composeLocalDraft({ speechText: "huyết áp tay trái 128/82, huyết áp tay phải 124/80", measures });
    const sec4aBoth = extractSection(both.draft, "(a) Áp huyết", "(b) pH");
    assert.match(sec4aBoth, /Áp huyết: T: 128\/82 \/ P: 124\/80 mmHg/);
  });

  it("6. findMeasureConflicts không cảnh báo với huyết áp chỉ có trong lời nói, vẫn cảnh báo khi ghi chú khác số nhập", () => {
    let measures = setMeasure(null, ["bp", "left", "sys"], makeMeasure(128, "ghi_am"));
    measures = setMeasure(measures, ["bp", "left", "dia"], makeMeasure(82, "ghi_am"));

    assert.deepEqual(findMeasureConflicts({ speechText: "huyết áp tay trái 150/90" }, measures), []);
    assert.deepEqual(findMeasureConflicts({ speechText: "huyết áp 150/90" }, measures), []);

    const realConflicts = findMeasureConflicts({ speechText: "huyết áp tay trái 150/90", doctorNote: "HA tay trái 140/90" }, measures);
    assert.equal(realConflicts.length, 1);
    assert.match(realConflicts[0], /Huyết áp Trái: ghi chú ghi 140\/90, khác số vừa nhập 128\/82/);
  });

  it("7. Các tệp liên quan T136 đều dưới 200 dòng", () => {
    for (const rel of [
      "lib/merge/viet-y-extractor.js",
      "lib/merge/viet-y-phieu-parser.js",
      "test/t136-huyet-ap-nghe-duoc.test.js",
    ]) {
      const lines = fs.readFileSync(path.join(process.cwd(), rel), "utf8").split(/\r?\n/).length;
      assert.ok(lines < 200, `${rel} vượt 200 dòng (${lines})`);
    }
  });
});
