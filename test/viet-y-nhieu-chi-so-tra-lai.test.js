// T44 — các câu reviewer trả lại: không chắc thì để trống, không ghi số đích/số cũ/lời kể thành số đo. Dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

// Thứ tự: [HA trái, HA phải, nhịp tim trái, nhịp tim phải, nhịp tim chung]
const check = (rows) => {
  for (const [text, ...expected] of rows) {
    const bt = extractVietYClinicalData({ handwritingText: text }).boTuChuan;
    assert.deepEqual([bt.bpLeft, bt.bpRight, bt.hrLeft, bt.hrRight, bt.hrGeneral], expected, text);
  }
};
const L = "150/90";

describe("T44 trả lại", () => {
  test("1. số đích, số chuẩn, số lần trước không thành số đo tay kia", () => {
    check([
      ["Tay trái: 150/90, đích: tay phải: 120/80", L, "", "", "", ""],
      ["Tay trái: 150/90, chỉ tiêu tay phải: 120/80", L, "", "", "", ""],
      ["Tay trái: 150/90, mục tiêu tay phải: 120/80", L, "", "", "", ""],
      ["Tay trái: 150/90 | chuẩn | Tay phải: 120/80", L, "", "", "", ""],
      ["Tay trái: 150/90 | Bình thường | Tay phải: 120/80", L, "", "", "", ""],
      ["Tay trái: 150/90 | Bình thường | phải: 120/80", L, "", "", "", ""],
      ["Tay trái: 150/90 | (BT) | Tay phải: 120/80", L, "", "", "", ""],
      ["Tay phải: HA 150/90, đích: tay trái: 120/80", "", L, "", "", ""],
      ["Tay trái: 115/74, lần trước tay phải 150/90", "115/74", "", "", "", ""],
      ["Tay trái: 115/74. Ở nhà đo tay phải 150/90", "115/74", "", "", "", ""],
      ["Tay trái: 115/74, không đo tay phải: HA 120/80", "115/74", "", "", "", ""],
      ["Tay trái: 115/74, hôm qua tay phải: 150/90, nhịp tim: 100", "115/74", "", "", "", "100"],
    ]);
  });

  test("2. 'tay phải' chỉ chỗ đau hay so sánh", () => {
    check([
      ["Tay trái: 115/74, đau tay phải HA 140/90", "115/74", "", "", "", ""],
      ["Tay trái: đau tay phải HA 120/80", "", "", "", "", ""],
      ["Tay phải: run, so với tay trái HA 130/80", "", "", "", "", ""],
    ]);
    for (const text of ["Tay trái: đau tay phải HA 120/80", "Tay phải: run, so với tay trái HA 130/80"]) {
      assert.equal(extractVietYClinicalData({ handwritingText: text }).boTuChuan.bpGeneral, "", text);
    }
  });

  test("3. nhịp tim ngăn với huyết áp bằng '/'", () => {
    check([
      ["Nhịp tim 82 / 115/74", "", "", "", "", "82"],
      ["HA T: 115/74, Nhịp tim T: 82 / 115/74", "115/74", "", "82", "", ""],
      ["Nhịp tim: 120/80", "", "", "", "", ""],
      ["Nhịp tim: 120/80 / 115/74", "", "", "", "", ""],
      ["Nhịp tim: 82/84", "", "", "", "", ""],
    ]);
  });

  test("4. 'tay ...' nằm trong lời kể không phải nhãn bên", () => {
    check([
      ["Đau tay trái: nhịp tim 90", "", "", "", "", "90"],
      ["Phù tay phải: nhịp tim 82", "", "", "", "", "82"],
      ["Đau tay trái: nhịp tim 90\nNhịp tim: 90", "", "", "", "", "90"],
      ["Nhịp tim: 82\nPhù tay phải: nhịp tim 82", "", "", "", "", "82"],
    ]);
  });

  test("5. một nhịp tim không ghi bên trên dòng hai tay là nhịp tim chung", () => {
    const rows = [];
    for (const sep of [" | ", ", ", "; ", " "]) {
      rows.push([["Tay trái: 115/74", "Tay phải: 112/72", "Nhịp tim: 82"].join(sep), "115/74", "112/72", "", "", "82"]);
      rows.push([["Tay phải: 112/72", "Tay trái: 115/74", "Mạch: 82 l/p"].join(sep), "115/74", "112/72", "", "", "82"]);
    }
    check([
      ...rows,
      ["Tay trái: 115/74, nhịp tim 82 | Tay phải: 112/72, nhịp tim 84", "115/74", "112/72", "82", "84", ""],
      ["Tay trái: 115/74, nhịp tim: 82 | Tay phải: 112/72, nhịp tim: 84", "115/74", "112/72", "82", "84", ""],
      ["Tay trái: 115/74 | Tay phải: 112/72 | Nhịp tim chung: 82", "115/74", "112/72", "", "", "82"],
      ["Tay trái: 115/74, bàn tay 36°C Tay phải: Nhịp tim: 80", "115/74", "", "", "80", ""],
      ["Tay trái: 115/74 | Tay phải: Nhịp tim: 80", "115/74", "", "", "80", ""],
    ]);
  });

  test("dấu nối trước 'tay ...' vẫn đổi bên; mỗi file < 200 dòng", () => {
    check(["và", "•", "+", "->", "\t"].map((s) => [`Tay trái: 115/74 ${s} Tay phải: 112/72`, "115/74", "112/72", "", "", ""]));
    for (const name of ["vitals-reader", "vitals-side"]) {
      const raw = fs.readFileSync(new URL(`../lib/merge/viet-y-${name}.js`, import.meta.url), "utf8");
      assert.ok(raw.split(/\r?\n/).length < 200, name);
    }
  });
});
