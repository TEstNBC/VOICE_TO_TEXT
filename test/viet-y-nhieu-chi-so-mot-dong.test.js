// T44: nhiều chỉ số nằm chung một dòng — không lấy tâm thu làm nhịp tim, không đổi bên, không mất số đo.
// Toàn bộ là dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText });
// Thứ tự: [HA trái, HA phải, HA chung, nhịp tim trái, nhịp tim phải, nhịp tim chung]
const vitals = (text) => {
  const bt = read(text).boTuChuan;
  return [bt.bpLeft, bt.bpRight, bt.bpGeneral, bt.hrLeft, bt.hrRight, bt.hrGeneral];
};
const swap = (text) => text.replace(/trái|phải|\bT\b|\bP\b/g, (w) => ({ "trái": "phải", "phải": "trái", T: "P", P: "T" })[w]);
const swapSides = ([bl, br, bg, hl, hr, hg]) => [br, bl, bg, hr, hl, hg];

// Câu trong brief, "§" là chỗ đặt dấu ngăn
const TABLE = [
  ["Nhịp tim T: 63 § HA tay phải: 104/65", ["", "104/65", "", "63", "", ""]],
  ["Nhịp tim T: 82 § HA P: 112/72", ["", "112/72", "", "82", "", ""]],
  ["Tay phải: Nhịp tim: 62 § Tay T: 103/64", ["103/64", "", "", "", "62", ""]],
  ["Tay trái: 115/74 § Tay phải: 112/72", ["115/74", "112/72", "", "", "", ""]],
  ["Tay phải: 112/72 § Nhịp tim: 84 § Tay trái: 115/74 § Nhịp tim: 82", ["115/74", "112/72", "", "82", "84", ""]],
];
const DECORATE = {
  "như brief": (s) => s,
  "có đơn vị": (s) => s.replace(/\d+\/\d+/g, "$& mmHg").replace(/(Nhịp tim(?: [TP])?: \d+)/g, "$1 l/p"),
  "viết tay": (s) => s.replace(/: (?=\d)/g, ": (viết tay) "),
};

describe("T44 — nhiều chỉ số chung một dòng", () => {
  for (const [name, decorate] of Object.entries(DECORATE)) {
    test(`câu trong brief, ${name}, mọi dấu ngăn, đảo T/P`, () => {
      for (const [template, expected] of TABLE) {
        for (const sep of [" | ", ", ", "; ", " "]) {
          const text = decorate(template.replaceAll(" § ", sep));
          assert.deepEqual(vitals(text), expected, text);
          assert.deepEqual(vitals(swap(text)), swapSides(expected), swap(text));
        }
      }
    });
  }

  test("số chưa chắc [84?] và 120/[80?]", () => {
    for (const sep of [" | ", ", ", "; ", " "]) {
      const a = `Nhịp tim T: [84?]${sep}HA tay phải: 120/[80?]`;
      assert.deepEqual(vitals(a), ["", "120/[80?]", "", "[84?]", "", ""], a);
      const b = `Tay phải: Nhịp tim: [84?]${sep}Tay trái: 120/[80?]`;
      assert.deepEqual(vitals(b), ["120/[80?]", "", "", "", "[84?]", ""], b);
    }
  });

  test("tâm thu/tâm trương, số khác không bao giờ thành nhịp tim hay huyết áp", () => {
    for (const text of [
      "Nhịp tim: 120/80",
      "Nhịp tim: 120 / [80?]",
      "Tay trái: Mạch: 120/80",
      "Nhịp tim T: 120/80",
      "Nhịp tim, P: 112/72",
    ]) assert.deepEqual(vitals(text).slice(3), ["", "", ""], text);
    for (const other of ["Nhịp thở P: 18", "PR P: 82", "PI P: 58", "Nhiệt độ P: 37", "SpO2 P: 98", "BP 112/72, P: 84", "Trán P: 36"]) {
      const text = `Nhịp tim T: 70, ${other}`;
      assert.equal(vitals(text)[4], "", text);
    }
    for (const text of ["Nhịp tim: 2026", "Nhịp tim: 36.5", "Nhịp tim đo 10/12", "HA đo 10/12"]) {
      assert.deepEqual(vitals(text), ["", "", "", "", "", ""], text);
    }
  });

  test("các dạng cũ đọc đúng vẫn giữ nguyên", () => {
    const cases = [
      ["HA tay trái: 115/74, tay phải: 112/72", ["115/74", "112/72", "", "", "", ""]],
      ["Nhịp tim tay trái: 82, tay phải: 84", ["", "", "", "82", "84", ""]],
      ["Nhịp tim: T: 82 / P: 84", ["", "", "", "82", "84", ""]],
      ["HA T: 115/74, Nhịp tim: 82, P: 112/72", ["115/74", "112/72", "", "", "", "82"]],
      ["Nhịp tim T: 70, HA T: 120/80, Nhịp tim P: 72", ["120/80", "", "", "70", "72", ""]],
      ["Tay trái: 115/74 | Nhịp tim: 82, bàn tay phải 36°C", ["115/74", "", "", "82", "", ""]],
      ["Tay trái: 115/74, tay phải run, Nhịp tim: 82", ["115/74", "", "", "82", "", ""]],
    ];
    for (const [text, expected] of cases) assert.deepEqual(vitals(text), expected, text);
  });

  test("mục 'Chuẩn I' dạng T:/P: chung dòng", () => {
    const text = "1. Chuẩn I\n- T: 115/74 | Nhịp tim: 82 | P: 112/72 | Nhịp tim: 84";
    assert.deepEqual(vitals(text), ["115/74", "112/72", "", "82", "84", ""]);
  });

  test("nhãn tham chiếu sau cả cặp T/P chung một từ khóa áp cho cả hai bên", () => {
    for (const sep of [" | ", ", ", "; ", " "]) {
      for (const text of [`HA T: 126/78${sep}P: 120/80 (tham chiếu)`, `HA tay trái: 126/78 mmHg${sep}tay phải: 120/80 mmHg (tham chiếu)`]) {
        assert.deepEqual(vitals(text), ["", "", "", "", "", ""], text);
        assert.deepEqual(read(text).references.map((r) => [r.kind, r.side, r.value]), [["bp", "T", "126/78"], ["bp", "P", "120/80"]], text);
      }
      const hr = `Nhịp tim T: 70${sep}P: 72 (tham chiếu)`;
      assert.deepEqual(vitals(hr), ["", "", "", "", "", ""], hr);
      assert.deepEqual(read(hr).references.map((r) => [r.side, r.value]), [["T", "70"], ["P", "72"]], hr);
    }
  });

  test("ngoài quy tắc hẹp thì số thứ nhất vẫn là số đo", () => {
    for (const [text, left] of [
      ["Tay trái: 115/74 | HA tay phải: 126/78 (tham chiếu)", "115/74"],
      ["HA tay trái: 115/74 | HA tay phải: 126/78 (tham chiếu)", "115/74"],
      ["Tay trái: 115/74 | Tay phải: 126/78 (tham chiếu)", "115/74"],
      ["HA T: 115/74, đo lại P: 126/78 (tham chiếu)", "115/74"],
    ]) assert.deepEqual(vitals(text).slice(0, 2), [left, ""], text);
  });

  test("không chậm bậc hai trên chuỗi 20.000 ký tự; mỗi file < 200 dòng", () => {
    const start = Date.now();
    for (const unit of ["Nhịp tim T: ", "HA P ", "tay trái ", "Tay phải: ", "HA T: 126/78 ", "P: 1 "]) {
      vitals(`Tay trái: ${unit.repeat(Math.ceil(20000 / unit.length))}`);
    }
    assert.ok(Date.now() - start < 3000);
    for (const name of ["extractor", "phieu-parser", "vitals-reader", "vitals-side", "labeled-reference-label"]) {
      const raw = fs.readFileSync(new URL(`../lib/merge/viet-y-${name}.js`, import.meta.url), "utf8");
      assert.ok(raw.split(/\r?\n/).length < 200, name);
    }
  });
});

describe("T44 — chữ 'phải' không bị nhầm là pH, và giữ đúng bên khi 'Tay ...:' đứng giữa dòng", () => {
  test("Nhịp tim phải rồi trái; nhãn tay đứng ngay trước nhịp tim", () => {
    assert.deepEqual(vitals("Nhịp tim phải: 66, trái: 67 l/p").slice(3), ["67", "66", ""]);
    assert.deepEqual(vitals("SpO2: 98% | Tay trái: Nhịp tim: 66").slice(3), ["66", "", ""]);
    assert.deepEqual(vitals("PI T: 5.2, Tay T: Nhịp tim: 64, Tay P: Nhịp tim: 72").slice(3), ["64", "72", ""]);
    assert.deepEqual(vitals("bàn tay phải: Nhịp tim: 64").slice(3), ["", "", "64"]);
  });
});

describe("T44 — không mất nhịp tim chung, không coi mục trong danh sách là sang tay mới", () => {
  test("nhịp tim chung đứng trước vẫn giữ; 'tay trái: 73' trong danh sách không đổi bên", () => {
    assert.deepEqual(vitals("Nhịp tim: 66\nTay phải: Nhịp tim: 70").slice(3), ["", "70", ""]);
    assert.deepEqual(vitals("Ghi: Nhịp tim: 66. Sau đó Tay phải: Nhịp tim: 70").slice(3), ["", "", "66"]);
    assert.deepEqual(vitals("Tay phải: Nhịp tim: 68. Nhịp tim: P: 72 / tay trái: 73; HA: 120/80").slice(0, 2), ["", "120/80"]);
  });
});

describe("T44 — 'HA tay phải: ...' trong dòng phiếu chỉ đổi bên cho đúng cặp số đó", () => {
  test("nhịp tim đứng sau vẫn thuộc tay đầu mục; danh sách HA hai bên đúng bên", () => {
    assert.deepEqual(vitals("Tay phải: 103/63. HA trái: 107/67 Nhịp tim: 67"), ["107/67", "103/63", "", "", "", "67"]);
    assert.deepEqual(vitals("Tay trái: Nhịp tim: 65. HA: phải: 113/73 / tay trái: 114/74"), ["114/74", "113/73", "", "65", "", ""]);
    assert.deepEqual(vitals("Tay phải: 106/66, Nhịp tim T: 66 / tay phải: 67, HA: 114/74").slice(0, 2), ["", "106/66"]);
  });
});

describe("T44 — danh sách 'HA: tay trái ... | tay P ...' và đầu mục 'Tay phải:' viết hoa", () => {
  test("mục viết thường nối tiếp danh sách; 'Tay ...' viết hoa mở đầu mục mới", () => {
    assert.deepEqual(vitals("Tay trái: 108/68, HA: tay trái: 112/72 | tay P: 113/73 Nhịp tim: 72, Tay trái: Nhịp tim: 76").slice(3), ["76", "", ""]);
    assert.deepEqual(vitals("Tay trái: Nhịp tim: 63. HA tay P: 111/71, Tay phải: 115/75; HA: 119/79").slice(0, 2), ["", "111/71"]);
  });
});
