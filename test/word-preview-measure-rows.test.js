// Test trực tiếp cho lib/word-preview/measure-rows.js
// Chỉ dùng dữ liệu giả (mã ca CA-001...), không tên bệnh nhân.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  NO_DATA,
  NO_PI_LINE,
  blankLine,
  claimedRows,
  isNoPiLine,
  parseRow,
  readBlockLines,
  rowsOf,
} from "../lib/word-preview/measure-rows.js";

describe("measure-rows: hằng số, rowsOf, blankLine và isNoPiLine", () => {
  test("NO_PI_LINE giữ đúng câu chuẩn của bản ghép khi chưa có hàng PI", () => {
    assert.equal(NO_PI_LINE, "  Chưa ghi nhận bảng PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7).");
  });

  test("rowsOf trả đúng 3 vùng nhiệt cho sec4d và 8 kinh PI cho sec4e", () => {
    const tempRows = rowsOf("sec4d");
    assert.deepEqual(
      tempRows.map((r) => r.key),
      ["head", "palm", "sole"],
    );
    assert.deepEqual(tempRows[0], {
      key: "head",
      min: 36.5,
      max: 36.9,
      name: "Trán",
      prefix: "  Trán (36,50–36,90°C)",
    });
    assert.deepEqual(tempRows[2], {
      key: "sole",
      min: 35.7,
      max: 36.0,
      name: "Lòng bàn chân",
      prefix: "  Lòng bàn chân (35,70–36,00°C)",
    });

    const piRows = rowsOf("sec4e");
    assert.deepEqual(
      piRows.map((r) => r.key),
      ["phoi", "tambao", "daitrang", "cotim", "canty", "daday", "than", "mat"],
    );
    assert.deepEqual(piRows[0], {
      key: "phoi",
      min: 3.5,
      max: 9.0,
      name: "Phổi",
      prefix: "  Phổi (Tay >3,5–<9)",
    });
    assert.deepEqual(piRows[4], {
      key: "canty",
      min: 2.5,
      max: 7.0,
      name: "Can tỳ",
      prefix: "  Can tỳ (Chân >2,5–<7)",
    });
  });

  test("blankLine ghép đúng tiền tố hàng với nhãn chưa có dữ liệu", () => {
    const headRow = rowsOf("sec4d")[0];
    const matRow = rowsOf("sec4e")[7];
    assert.equal(blankLine(headRow), `  Trán (36,50–36,90°C): ${NO_DATA}`);
    assert.equal(blankLine(matRow), `  Mật (Chân >2,5–<7): ${NO_DATA}`);
    assert.equal(blankLine({ prefix: "  Mục thử CA-001" }), `  Mục thử CA-001: ${NO_DATA}`);
  });

  test("isNoPiLine nhận diện không phân biệt hoa thường sau khi bỏ khoảng trắng đầu dòng", () => {
    assert.equal(isNoPiLine(NO_PI_LINE), true);
    assert.equal(isNoPiLine("Chưa ghi nhận bảng PI"), true);
    assert.equal(isNoPiLine("   chưa ghi nhận bảng pi — ca CA-001  "), true);

    assert.equal(isNoPiLine(""), false);
    assert.equal(isNoPiLine("   "), false);
    assert.equal(isNoPiLine("Ghi chú: Chưa ghi nhận bảng PI"), false);
    assert.equal(isNoPiLine("  Phổi (Tay >3,5–<9): 5,2 | 5,4"), false);
  });
});

describe("measure-rows: claimedRows và parseRow", () => {
  test("claimedRows trả Set rỗng cho dòng trống, dòng không khớp hàng hoặc dòng đổi mục", () => {
    assert.deepEqual(claimedRows("sec4d", ""), new Set());
    assert.deepEqual(claimedRows("sec4d", "   \t  "), new Set());
    assert.deepEqual(claimedRows("sec4d", "Ghi chú đo nhiệt ca CA-001"), new Set());
    // Tiêu đề mục khác không nằm trong bucket sec4dLines nên không chiếm hàng nào
    assert.deepEqual(claimedRows("sec4d", "(e) Lưu lượng thẩm thấu"), new Set());
    assert.deepEqual(claimedRows("sec4e", NO_PI_LINE), new Set());
  });

  test("claimedRows nhận đúng hàng đơn và nhiều hàng trên cùng một dòng", () => {
    assert.deepEqual(
      claimedRows("sec4d", "  Trán (36,50–36,90°C): 36,7°C"),
      new Set(["head"]),
    );
    assert.deepEqual(
      claimedRows("sec4d", "Trán: 36,7°C; Lòng bàn tay: 36,2°C"),
      new Set(["head", "palm"]),
    );
    assert.deepEqual(
      claimedRows("sec4e", "  Tâm bào (Tay >3,5–<9): PI(T)=4,8 | PI(P)=5,1"),
      new Set(["tambao"]),
    );
    assert.deepEqual(
      claimedRows("sec4e", "  Dạ dày (Chân >2,5–<7): 3,2 | 3,4 | 70 | 72 | đều"),
      new Set(["daday"]),
    );
  });

  test("parseRow đọc đúng cấu trúc hàng nhiệt 4d, hàng PI 4e và trả undefined khi sai rowKey", () => {
    const head = parseRow("sec4d", "head", "  Trán (36,50–36,90°C): 36,2°C | hạ nhẹ");
    assert.equal(head.key, "head");
    assert.equal(head.tempRaw, "36,2°C");
    assert.equal(head.outOfRange, true);
    assert.equal(head.isEmpty, false);
    assert.equal(head.note, "hạ nhẹ");

    const emptySole = parseRow("sec4d", "sole", "Ghi chú không có nhiệt bàn chân");
    assert.equal(emptySole.key, "sole");
    assert.equal(emptySole.tempRaw, "[trống]");
    assert.equal(emptySole.isEmpty, true);
    assert.equal(parseRow("sec4d", "khong_ton_tai", "  Trán: 36,7°C"), undefined);

    const phoi = parseRow(
      "sec4e",
      "phoi",
      "  Phổi (Tay >3,5–<9): 3,2 | 5,4 | 74 | 76 | Sóng đều, biên độ rõ",
    );
    assert.equal(phoi.key, "phoi");
    assert.equal(phoi.piLeft, "3,2");
    assert.equal(phoi.piRight, "5,4");
    assert.equal(phoi.prLeft, "74");
    assert.equal(phoi.prRight, "76");
    assert.equal(phoi.wave, "Sóng đều, biên độ rõ");
    assert.equal(phoi.piLeftOut, true);
    assert.equal(phoi.piRightOut, false);
    assert.equal(parseRow("sec4e", "khong_ton_tai", "  Phổi: 5,2 | 5,4"), undefined);
  });
});

describe("measure-rows: readBlockLines", () => {
  test("readBlockLines trả null khi nháp rỗng, null hoặc không có ô tương ứng", () => {
    assert.equal(readBlockLines("", "sec4d"), null);
    assert.equal(readBlockLines(null, "sec4d"), null);
    assert.equal(readBlockLines(undefined, "sec4e"), null);
    assert.equal(readBlockLines("1/ THÔNG TIN HÀNH CHÍNH\nMã ca: CA-001", "sec4d"), null);
  });

  test("readBlockLines giữ nguyên dòng gốc và gắn claims đúng kể cả dòng mở đầu bằng dấu gạch ngang dài", () => {
    const draft = [
      "1/ THÔNG TIN HÀNH CHÍNH",
      "Mã ca: CA-001",
      "4/ TỔNG HỢP CHỈ SỐ",
      "(d) Nhiệt lưu",
      "– Trán (36,50–36,90°C): 36,7°C",
      "  Lòng bàn chân (35,70–36,00°C): 35,8°C",
      "Ghi chú đo lại sau 5 phút",
      "(e) Lưu lượng thẩm thấu (Bảng PI 8 kinh)",
      NO_PI_LINE,
      "  Thận (Chân >2,5–<7): 3,1 | 3,4",
    ].join("\n");

    const lines4d = readBlockLines(draft, "sec4d");
    assert.equal(lines4d.length, 3);
    assert.equal(lines4d[0].line, "– Trán (36,50–36,90°C): 36,7°C");
    assert.deepEqual(lines4d[0].claims, new Set(["head"]));
    assert.equal(lines4d[1].line, "  Lòng bàn chân (35,70–36,00°C): 35,8°C");
    assert.deepEqual(lines4d[1].claims, new Set(["sole"]));
    assert.equal(lines4d[2].line, "Ghi chú đo lại sau 5 phút");
    assert.deepEqual(lines4d[2].claims, new Set());

    const lines4e = readBlockLines(draft, "sec4e");
    assert.equal(lines4e.length, 2);
    assert.equal(lines4e[0].line, NO_PI_LINE);
    assert.deepEqual(lines4e[0].claims, new Set());
    assert.equal(lines4e[1].line, "  Thận (Chân >2,5–<7): 3,1 | 3,4");
    assert.deepEqual(lines4e[1].claims, new Set(["than"]));
  });
});
