// Test T42: giữ số có nhãn "(tham chiếu)" để so sánh, không lấy làm số đo. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { splitLabeledReferences } from "../lib/merge/viet-y-labeled-reference.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText });
const compose = (handwritingText) => composeVietYDraft({ caseRecord: { id: "CA-001" }, handwritingText });
const PREFIX = "  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ";
const refLines = (draft) => draft.split("\n").filter((l) => l.startsWith(PREFIX)).map((l) => l.slice(PREFIX.length));

describe("T42: tách số tham chiếu theo từng loại chỉ số", () => {
  test("Huyết áp: tham chiếu đứng trước số đo", () => {
    const text = "Tay trái: 126/78 (tham chiếu)\nTay trái: 115/74 mmHg";
    assert.equal(read(text).boTuChuan.bpLeft, "115/74");
    assert.deepEqual(refLines(compose(text)), ["Áp huyết T 126/78 mmHg"]);
  });

  test("Huyết áp: tham chiếu đứng sau, cùng ô, cùng dòng", () => {
    // Số đo cùng dòng chỉ được giữ khi cách đọc cũ cũng đọc ra nó; không thì để trống
    for (const [text, expected] of [
      ["Tay phải: 115/74 mmHg\nTay phải: 126/78 mmHg (tham chiếu)", "115/74"],
      ["Tay phải: 115/74 mmHg | 126/78 (tham chiếu)", "115/74"],
      ["Tay phải: 126/78 (tham chiếu) 115/74 mmHg", ""],
      ["HA: 126/78 (tham chiếu), 115/74 mmHg", ""],
    ]) {
      const bt = read(text).boTuChuan;
      assert.equal(bt.bpRight || bt.bpGeneral, expected, text);
      assert.ok(refLines(compose(text))[0].includes("126/78"), text);
    }
  });

  test("Nhịp tim, SpO2, pH", () => {
    const text = [
      "Tay trái: 115/74 mmHg | Nhịp tim: 70 (tham chiếu) | Nhịp tim: 82",
      "SpO2: 95% (ref)",
      "SpO2: 98%",
      "pH nước tiểu: 7.0 (Reference)",
      "pH nước tiểu: 6.2",
      "pH nước bọt: 6.8 | pH nước bọt: 7,1 (giá trị tham chiếu)",
    ].join("\n");
    const bt = read(text).boTuChuan;
    // "Nhịp tim: 82" đứng sau ô tham chiếu cùng dòng: cách đọc cũ không đọc nó nên để trống
    assert.equal(bt.hrLeft, "");
    assert.equal(bt.spo2, "98%");
    assert.equal(bt.phUrine, "6.2");
    assert.equal(bt.phSaliva, "6.8");
    assert.deepEqual(refLines(compose(text)), ["Nhịp tim T 70 l/p; SpO2 95%", "pH nước tiểu 7.0; pH nước bọt 7,1"]);
  });

  test("Glucose: tham chiếu trước số đo (xuống dòng, dấu chấm, ô '|')", () => {
    for (const sep of ["\n", ". ", " | ", ", "]) {
      const text = `Glucose huyết: 5.5 mmol/L (chỉ số tham chiếu)${sep}Glucose huyết: 6.4 mmol/L`;
      // Ngăn bằng dấu chấm thì cách đọc cũ dừng ở dấu chấm: để trống
      assert.equal(read(text).boTuChuan.glucose?.value, sep === ". " ? undefined : "6.4", JSON.stringify(sep));
    }
  });

  test("Glucose hai giá trị không lệch khi tách tham chiếu", () => {
    const after = read("Glucose đói: 6.4 mmol/L, sau ăn 2h: 8.9 mmol/L, 7.8 mmol/L (tham chiếu)").boTuChuan;
    assert.equal(after.glucose.value, "6.4");
    assert.deepEqual(after.glucoseExtra, [{ label: "sau ăn 2h", value: "8.9", unit: "mmol/L" }]);

    const middle = read("Glucose đói: 6.4 mmol/L, 5.5 mmol/L (tham chiếu), sau ăn: 8.9 mmol/L").boTuChuan;
    assert.equal(middle.glucose.value, "6.4");
    // Số tham chiếu chen giữa làm cách đọc cũ dừng lại, không đọc 8.9
    assert.deepEqual(middle.glucoseExtra, []);

    // Nhãn "sau ăn" của số tham chiếu không được gắn sang số đo
    const labelled = read("Glucose sau ăn: 7.8 mmol/L (tham chiếu), 6.4 mmol/L").boTuChuan;
    assert.equal(labelled.glucose.value, "6.4");
    assert.equal(labelled.glucose.isPostprandial, false);
  });

  test("Tham chiếu ở ô đầu không làm mất số đo glucose ở ô sau", () => {
    const bt = read("Đường huyết đói: 100 mg/dL (tham chiếu) | sau ăn: 160 mg/dL").boTuChuan;
    assert.equal(bt.glucose.value, "160");
    assert.equal(bt.glucose.isPostprandial, true);
  });

  test("Glucose chỉ có tham chiếu thì không lấy số của chất khác", () => {
    const bt = read("Glucose: 5.5 mmol/L (tham chiếu), Cholesterol 5.2 mmol/L").boTuChuan;
    assert.equal(bt.glucose, null);
  });

  test("Nhiệt lưu 3 vùng", () => {
    const text = [
      "Trán: 36.6°C (tham chiếu)",
      "Trán: 37.2°C",
      "Lòng bàn tay: 36.2 độ C (số tham chiếu)",
      "Lòng bàn chân: 35.8°C | Lòng bàn chân: 35.9 (tham chiếu) °C",
    ].join("\n");
    const { thermals } = read(text).boTuChuan;
    assert.equal(thermals.forehead.value, 37.2);
    assert.equal(thermals.palm, null);
    assert.equal(thermals.sole.value, 35.8);
    assert.deepEqual(refLines(compose(text)), ["Trán 36.6°C", "Lòng bàn tay 36.2 độ C", "Lòng bàn chân 35.9°C"]);
  });

  test("Chỉ có số tham chiếu: số đo là chưa có, dòng tham chiếu vẫn hiện", () => {
    const draft = compose("HA: 126/78 (THAM CHIEU)\nGlucose: 3,9 - 6,4 mmol/L (tham chiếu)");
    assert.ok(draft.includes("  Áp huyết: [chưa có trong nguồn] |"));
    assert.ok(draft.includes("  Glucose huyết: [chưa có trong nguồn]"));
    assert.deepEqual(refLines(draft), ["Áp huyết 126/78 mmHg", "Glucose huyết 3,9 - 6,4 mmol/L"]);
  });

  test("Nhãn không phải tham chiếu vẫn là số đo, không thêm dòng", () => {
    for (const note of ["BT", "bình thường", "viết tay", "sau ăn", "tham chiếu: 120/80"]) {
      const text = `HA: 115/74 (${note})`;
      assert.equal(splitLabeledReferences(text).changed, false, note);
      assert.deepEqual(refLines(compose(text)), [], note);
    }
    assert.equal(read("HA: 115/74 (Tham chiếu: 126/78)").boTuChuan.bpGeneral, "115/74");
  });

  test("Giữ xuống dòng và ô '|', nguyên văn trả ra không đổi, không chép chữ tự do", () => {
    const text = "Tay trái:\t126/78 (tham chiếu) | ghi thêm tự do\r\nSpO2: 98%";
    const split = splitLabeledReferences(text);
    // M1 chỉ đổi chữ số của số tham chiếu; M2 bỏ cả dòng nhưng giữ số dòng
    assert.equal(split.altered, text.replace("126/78", "127/79"));
    assert.equal(split.dropped, ".\r\nSpO2: 98%");
    assert.equal(read(text).maskedHandwriting, text);
    assert.deepEqual(refLines(compose(text)), ["Áp huyết T 126/78 mmHg"]);
    assert.deepEqual(read(text).references, [{ kind: "bp", side: "T", value: "126/78", unit: "" }]);
  });

  test("Cùng số tham chiếu ở hai nguồn chỉ hiện một lần", () => {
    const data = { caseRecord: { id: "CA-001" }, handwritingText: "HA: 126/78 (tham chiếu)", speechText: "HA: 126/78 (tham chiếu)" };
    assert.deepEqual(refLines(composeVietYDraft(data)), ["Áp huyết 126/78 mmHg"]);
  });

  test("Chuỗi dài không chậm", () => {
    const inputs = [
      "HA: 126/78 (tham chiếu) ".repeat(4000),
      "Glucose 5.5 (tham chiếu) ".repeat(4000),
      `${"1".repeat(100000)} (tham chiếu)`,
      `HA${" ".repeat(100000)}(tham chiếu)`,
      "(".repeat(100000),
    ];
    for (const input of inputs) {
      const start = performance.now();
      splitLabeledReferences(input);
      assert.ok(performance.now() - start < 1000, input.slice(0, 40));
    }
  });

  test("Dòng tham chiếu còn nguyên qua đồng bộ editor và bộ đọc Word", () => {
    const draft = compose("Tay trái: 126/78 (tham chiếu)\nTay trái: 115/74 mmHg\nGlucose: 5.5 mmol/L (tham chiếu)\nTrán: 36.6°C (tham chiếu)");
    const { blocks } = extractEditableBlocksFromDraft(draft);
    const edited = replaceEditableBlockInDraft(draft, "sec4d", `${blocks.sec4d}\n  ghi thêm`);
    assert.deepEqual(refLines(edited), refLines(draft));
    assert.ok(blocks.sec4c.includes(`${PREFIX}Glucose huyết 5.5 mmol/L`));
    assert.ok(blocks.sec4a.includes(`${PREFIX}Áp huyết T 126/78 mmHg`));
    const parsed = parseDraftForVietYTemplate(draft.split("\n"));
    assert.ok(parsed.sec4a.some((l) => l.includes("Áp huyết T 126/78 mmHg")));
    assert.ok(parsed.sec4c.some((l) => l.includes("Glucose huyết 5.5 mmol/L")));
    assert.ok(parsed.sec4dLines.some((l) => l.includes("Trán 36.6°C")));
    assert.ok(!parsed.tempRows[0].tempRaw.includes("36.6"));
  });
});
