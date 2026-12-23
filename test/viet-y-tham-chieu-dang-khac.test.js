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

describe("T43A: nhãn đứng trước số", () => {
  test("Qua ':' hoặc '='", () => {
    for (const [text, expected] of [
      ["HA (tham chiếu): 126/78", "Áp huyết 126/78 mmHg"],
      ["HA (tham chiếu) = 126/78", "Áp huyết 126/78 mmHg"],
      ["Tham chiếu HA: 126/78", "Áp huyết 126/78 mmHg"],
      ["HA tham chiếu: 126/78", "Áp huyết 126/78 mmHg"],
      ["Tham chiếu: 126/78", "Áp huyết 126/78 mmHg"],
      ["Tay phải (tham chiếu): 126/78", "Áp huyết P 126/78 mmHg"],
      ["Tham chiếu tay trái: 126/78", "Áp huyết T 126/78 mmHg"],
      ["SpO2 (tham chiếu): 95%", "SpO2 95%"],
      ["Tham chiếu SpO2: 95%", "SpO2 95%"],
      ["Nhịp tim (giá trị tham khảo): 70-75", "Nhịp tim 70-75 l/p"],
      ["pH nước tiểu (tham chiếu WHO): 7.0", "pH nước tiểu 7.0"],
      ["Tham chiếu glucose huyết: 5.5 mmol/L", "Glucose huyết 5.5 mmol/L"],
      ["Trán (tham chiếu): 36.6°C", "Trán 36.6°C"],
      ["Tay (tham chiếu): 36.2°C", "Lòng bàn tay 36.2°C"],
    ]) {
      assert.deepEqual(refs(text), [expected], text);
      const bt = read(text);
      assert.deepEqual([bpOf(bt), hrOf(bt), bt.spo2, bt.phUrine, bt.glucose, bt.thermals.forehead, bt.thermals.palm], ["", "", "", "", null, null, null], text);
    }
  });

  test("Chỉ áp cho số ngay sau nó", () => {
    const text = "HA (tham chiếu): 126/78, đo được 115/74";
    assert.deepEqual(refs(text), ["Áp huyết 126/78 mmHg"]);
    // Cùng dòng với tham chiếu: không đọc chắc được thì để trống, không lấy số tham chiếu
    assert.ok(["", "115/74"].includes(bpOf(read(text))));
    assert.equal(splitLabeledReferences(text).altered, "HA (tham chiếu): 127/79, đo được 115/74");
  });

  test("Số đo ở dòng khác vẫn đọc đúng", () => {
    const text = "Tay trái (tham chiếu): 126/78\nTay trái: 115/74 mmHg\nSpO2 (tham chiếu): 95%\nSpO2: 98%";
    assert.equal(read(text).bpLeft, "115/74");
    assert.equal(read(text).spo2, "98%");
    assert.deepEqual(refs(text), ["Áp huyết T 126/78 mmHg; SpO2 95%"]);
  });

  test("Giữa dấu ':' và số có nhãn đói/sau ăn hoặc bên trái/phải", () => {
    for (const [text, expected] of [
      ["Glucose (tham chiếu) đói: 5.5 mmol/L", "Glucose huyết 5.5 mmol/L"],
      ["Glucose (tham chiếu): sau ăn 2h: 7.8 mmol/L", "Glucose huyết 7.8 mmol/L"],
      ["HA (tham chiếu): T: 126/78", "Áp huyết T 126/78 mmHg"],
      ["HA (tham chiếu): dưới 140/90", "Áp huyết 140/90 mmHg"],
      ["(tham chiếu): HA: 126/78", "Áp huyết 126/78 mmHg"],
      ["Tham chiếu: HA 126/78", "Áp huyết 126/78 mmHg"],
    ]) {
      assert.deepEqual(refs(text), [expected], text);
      assert.deepEqual([bpOf(read(text)), read(text).glucose], ["", null], text);
    }
  });

  test("Không đổi bên: nhãn trước của bên phải không mượn bên trái ở mục trước", () => {
    assert.deepEqual(refs("Tay trái: 115/74 | HA (tham chiếu): 126/78"), ["Áp huyết 126/78 mmHg"]);
    assert.deepEqual(refs("HA T: 115/74, HA P (tham chiếu): 126/78"), ["Áp huyết P 126/78 mmHg"]);
  });

  test("Nhãn trong ngoặc kèm số giữ hành vi cũ", () => {
    for (const text of [
      "HA: 115/74 (Tham chiếu: 126/78)",
      "Huyết áp & Nhịp tim (Tham chiếu WHO Nữ 40-49: 126/78, mạch 70-75)",
    ]) {
      assert.equal(splitLabeledReferences(text).changed, false, text);
      assert.deepEqual(refs(text), [], text);
    }
    assert.equal(read("HA: 115/74 (Tham chiếu: 126/78)").bpGeneral, "115/74");
  });
});

describe("T43A: nhãn sau mới và dấu câu chen giữa", () => {
  test("Cụm nhãn mới", () => {
    for (const label of ["tham chiếu WHO", "trị số tham chiếu", "giá trị tham khảo", "trị số tham khảo"]) {
      const text = `HA: 126/78 (${label})`;
      assert.equal(bpOf(read(text)), "", label);
      assert.deepEqual(refs(text), ["Áp huyết 126/78 mmHg"], label);
    }
  });

  test("Không phải nhãn", () => {
    for (const note of ["tham khảo", "bình thường", "BT", "viết tay", "sau ăn"]) {
      assert.equal(splitLabeledReferences(`HA: 115/74 (${note})`).changed, false, note);
    }
  });

  test("',', '.', '-' chen giữa số và nhãn", () => {
    for (const sep of [", ", ". ", " - ", " – "]) {
      const text = `HA: 126/78${sep}(tham chiếu)\nHA: 115/74`;
      assert.equal(bpOf(read(text)), "115/74", text);
      assert.deepEqual(refs(text), ["Áp huyết 126/78 mmHg"], text);
    }
  });

  test("Không kéo nhãn của mục sau về số của mục trước", () => {
    const text = "Nhịp tim: 82, (tham chiếu) HA: 126/78";
    assert.equal(hrOf(read(text)), "82");
    assert.equal(bpOf(read(text)), "");
    assert.deepEqual(refs(text), ["Áp huyết 126/78 mmHg"]);
    assert.deepEqual(refs("Nhịp tim: 82, (tham chiếu): 126/78"), ["Áp huyết 126/78 mmHg"]);
  });

  test("Sau nhãn là tên chỉ số (thiếu ':'): không kéo nhãn về số trước", () => {
    const text = "Nhịp tim: 82, (tham chiếu) HA 126/78";
    assert.equal(hrOf(read(text)), "82");
    assert.equal(bpOf(read(text)), "");
    assert.deepEqual(refs(text), []);
  });

  test("Nhãn trong ngoặc đặt trước số nhưng thiếu ':': không ghi số đo, không liệt kê", () => {
    assert.equal(bpOf(read("HA (tham chiếu) 126/78")), "");
    assert.deepEqual(refs("HA (tham chiếu) 126/78"), []);
    assert.equal(bpOf(read("HA (tham chiếu) 126/78\nHA: 115/74")), "115/74");
  });

  test("Sau nhãn là ô, mục khác hoặc ghi chú ngoặc: vẫn là nhãn của số trước", () => {
    for (const tail of [" | SpO2: 98%", ", SpO2: 98%", " (viết tay)", "."]) {
      assert.deepEqual(refs(`HA: 126/78, (tham chiếu)${tail}`), ["Áp huyết 126/78 mmHg"], tail);
    }
  });

  test("Mơ hồ (sau nhãn là số trơ): không ghi số đo, không liệt kê", () => {
    const text = "HA: 126/78, (tham chiếu) 115/74";
    assert.equal(bpOf(read(text)), "");
    assert.deepEqual(refs(text), []);
  });
});
