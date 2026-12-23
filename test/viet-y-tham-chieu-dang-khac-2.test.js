// Test T43 phần A: thêm dạng nhãn tham chiếu (đứng trước số, có dấu câu chen giữa, đơn vị mới, "±"). Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { splitLabeledReferences } from "../lib/merge/viet-y-labeled-reference.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText }).boTuChuan;
const PREFIX = "  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ";
const refs = (handwritingText) =>
  composeVietYDraft({ caseRecord: { id: "CA-001" }, handwritingText })
    .split("\n").filter((l) => l.startsWith(PREFIX)).map((l) => l.slice(PREFIX.length));
const bpOf = (bt) => [bt.bpLeft, bt.bpRight, bt.bpGeneral].filter(Boolean).join(",");
const hrOf = (bt) => [bt.hrLeft, bt.hrRight, bt.hrGeneral].filter(Boolean).join(",");

describe("T43A: đơn vị và ±", () => {
  test("Đơn vị mới", () => {
    for (const [text, expected] of [
      ["Trán: 36.6 oC (tham chiếu)", "Trán 36.6°C"],
      ["Trán: 36.6 0C (tham chiếu)", "Trán 36.6°C"],
      ["Trán: 36.60C (tham chiếu)", "Trán 36.60°C"],
      ["Trán: 36.6℃ (tham chiếu)", "Trán 36.6℃"],
      ["Trán: 36.6 (tham chiếu) ℃", "Trán 36.6℃"],
      ["HA: 126/78 mm/Hg (tham chiếu)", "Áp huyết 126/78 mm/Hg"],
      ["Glucose: 5.5 mmol / L (tham chiếu)", "Glucose huyết 5.5 mmol / L"],
      ["Glucose: 5.5 mmol/lít (tham chiếu)", "Glucose huyết 5.5 mmol/lít"],
      ["Nhịp tim: 70 lần / phút (tham chiếu)", "Nhịp tim 70 lần / phút"],
      ["Nhịp tim: 70 lần (tham chiếu)", "Nhịp tim 70 lần"],
      ["Nhịp tim: 70 ck/ph (tham chiếu)", "Nhịp tim 70 ck/ph"],
      ["Nhịp tim (tham chiếu): 70 ck/ph", "Nhịp tim 70 ck/ph"],
    ]) assert.deepEqual(refs(text), [expected], text);
    assert.deepEqual(refs("Đo 3 lần (tham chiếu)"), []);
  });

  test("± ghi nguyên cả vế", () => {
    for (const text of ["HA: 120/80 ± 10 (tham chiếu)", "HA (tham chiếu): 120/80 ± 10", "HA: 120/80 mmHg ± 10 (tham chiếu)"]) {
      const [line] = refs(text);
      assert.ok(/^Áp huyết 120\/80( mmHg)? ± 10( mmHg)?$/.test(line), `${text} → ${line}`);
      assert.equal(bpOf(read(text)), "", text);
    }
    assert.deepEqual(refs("Glucose: 5.5 +/- 0.5 mmol/L (tham chiếu)"), ["Glucose huyết 5.5 +/- 0.5 mmol/L"]);
  });
});

describe("T43A: cặp trái/phải, năm trong nhãn, mượn bên", () => {
  test("Nhãn đứng trước cặp trái/phải áp cho cả hai", () => {
    for (const [text, expected] of [
      ["HA (tham chiếu): T: 126/78, P: 120/80", "Áp huyết T 126/78 mmHg; Áp huyết P 120/80 mmHg"],
      ["HA (tham chiếu): T 126/78 / P 120/80", "Áp huyết T 126/78 mmHg; Áp huyết P 120/80 mmHg"],
      ["HA (tham chiếu): P: 126/78; T: 120/80", "Áp huyết P 126/78 mmHg; Áp huyết T 120/80 mmHg"],
      ["HA (tham chiếu): T 126/78 P 120/80", "Áp huyết T 126/78 mmHg; Áp huyết P 120/80 mmHg"],
      ["Nhịp tim (tham chiếu): T: 70 | P: 72", "Nhịp tim T 70 l/p; Nhịp tim P 72 l/p"],
      ["Tham chiếu HA: tay trái 126/78, tay phải 120/80", "Áp huyết T 126/78 mmHg; Áp huyết P 120/80 mmHg"],
    ]) {
      assert.deepEqual(refs(text), [expected], text);
      assert.deepEqual([bpOf(read(text)), hrOf(read(text))], ["", ""], text);
    }
  });

  test("Không nối khi thiếu bên, cùng bên, khác loại, có 'đo' hoặc chỉ số khác xen giữa", () => {
    for (const text of [
      "HA (tham chiếu): 126/78, T: 115/74",
      "HA (tham chiếu): T: 126/78, T: 115/74",
      "HA (tham chiếu): T: 126/78, đo P: 115/74",
      "HA (tham chiếu): T: 126/78, P đo 115/74",
      "HA (tham chiếu): T: 126/78, Nhịp tim P: 72",
      "HA (tham chiếu): T: 126/78, P: 72",
    ]) {
      const { altered } = splitLabeledReferences(text);
      assert.equal(altered, text.replace("126/78", "127/79"), text);
    }
  });

  test("Cặp trái/phải ngăn bằng '-', '–' hoặc '.' đều là tham chiếu", () => {
    for (const text of [
      "HA (tham chiếu): T: 126/78 - P: 120/80", "HA (tham chiếu): T=126/78 - P=120/80",
      "HA (tham chiếu): T: 126/78 – P: 120/80", "HA (tham chiếu): T 126/78. P 120/80",
    ]) {
      assert.equal(bpOf(read(text)), "", text);
      assert.deepEqual(refs(text), ["Áp huyết T 126/78 mmHg; Áp huyết P 120/80 mmHg"], text);
    }
    assert.equal(hrOf(read("Nhịp tim (tham chiếu): T: 70 - P: 72")), "");
    // Dòng sau vẫn là số đo thật
    assert.equal(bpOf(read("HA (tham chiếu): T: 126/78 - P: 120/80\nTay trái: 115/74\nTay phải: 112/72")), "115/74,112/72");
  });

  test("Năm trong nhãn và dấu ';'", () => {
    for (const text of [
      "HA (tham chiếu WHO 2023): 126/78",
      "Tham chiếu WHO 2023: HA 126/78",
      "HA: 126/78 (tham chiếu WHO 2023)",
      "HA: 126/78; (tham chiếu)",
    ]) {
      assert.equal(bpOf(read(text)), "", text);
      assert.deepEqual(refs(text), ["Áp huyết 126/78 mmHg"], text);
    }
    assert.equal(splitLabeledReferences("HA: 115/74 (tham chiếu WHO 40-49)").changed, false);
    assert.equal(hrOf(read("Nhịp tim: 82; (tham chiếu) HA: 126/78")), "82");
  });

  test("Ô '|' có từ khóa huyết áp riêng thì không mượn bên của ô trước", () => {
    assert.deepEqual(refs("Tay trái: 115/74 | HA: 126/78 (tham chiếu)"), ["Áp huyết 126/78 mmHg"]);
    assert.deepEqual(refs("Tay trái: 115/74 | Nhịp tim: 70 (tham chiếu)"), ["Nhịp tim T 70 l/p"]);
    assert.deepEqual(refs("Tay trái: 115/74 | 126/78 (tham chiếu)"), ["Áp huyết T 126/78 mmHg"]);
  });
});

describe("T43A: tốc độ", () => {
  test("Chuỗi dài không chậm bậc hai", () => {
    const units = ["HA (tham chiếu): 126/78 ", "Tham chiếu HA: 1 ", "82, (tham chiếu) ", "(ref)", "tham chiếu ", "T ", "( ", "1 ± ", "(tham chiếu): T 1 P 1 ", "Tay trái: | HA 1 (ref) ", "HA: 1 - ", "(tham chiếu)= "];
    for (const unit of units) {
      const input = unit.repeat(Math.ceil(20000 / unit.length));
      const start = performance.now();
      splitLabeledReferences(input);
      splitLabeledReferences(`T${"(ref)".repeat(4000)}${input}`);
      assert.ok(performance.now() - start < 1000, unit);
    }
  });
});
