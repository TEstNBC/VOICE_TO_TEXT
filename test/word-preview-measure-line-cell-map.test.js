// Test trực tiếp cho lib/word-preview/measure-cell-map.js và lib/word-preview/measure-line.js
// Chỉ dùng dữ liệu giả (không tên bệnh nhân), kiểm tra hành vi thực tế và các giá trị biên.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { MEASURE_CELLS, PI_FIELDS } from "../lib/word-preview/measure-cell-map.js";
import { bareValue, cleanTypedValue, readRowLine, writePiLine, writeTempLine } from "../lib/word-preview/measure-line.js";
import { NO_DATA } from "../lib/word-preview/measure-rows.js";
import { PI_MERIDIANS, TEMP_ZONES } from "../lib/word-export/constants.js";

const HEAD_ROW = { key: "head", min: 36.5, max: 36.9 };
const PHOI_ROW = { key: "phoi", min: 3.5, max: 9 };

describe("measure-cell-map", () => {
  test("PI_FIELDS đúng thứ tự 5 cột của bảng PI", () => {
    assert.deepEqual(PI_FIELDS, ["piLeft", "piRight", "prLeft", "prRight", "wave"]);
  });

  test("MEASURE_CELLS ánh xạ đủ 3 ô nhiệt và 40 ô PI không trùng paraId", () => {
    const entries = Object.entries(MEASURE_CELLS);
    assert.equal(entries.length, TEMP_ZONES.length + PI_MERIDIANS.length * PI_FIELDS.length);
    for (const [paraId] of entries) {
      assert.match(paraId, /^[0-9A-F]{8}$/);
    }

    assert.deepEqual(MEASURE_CELLS["33254030"], {
      blockKey: "sec4d",
      rowKey: "head",
      field: "temp",
      label: "Nhiệt lưu · Đầu (đo tại trán) (°C)",
    });
    assert.deepEqual(MEASURE_CELLS["3CE86C37"], {
      blockKey: "sec4e",
      rowKey: "phoi",
      field: "piLeft",
      label: "Phổi (N.cái) · PI (T)",
    });
    assert.deepEqual(MEASURE_CELLS["0EBB9285"], {
      blockKey: "sec4e",
      rowKey: "mat",
      field: "wave",
      label: "Mật (N.áp út) · Sóng / biên độ",
    });

    // Kiểm tra đủ mọi kinh x mọi cột PI đều có trong bản đồ
    const piSet = new Set(
      entries
        .filter(([, meta]) => meta.blockKey === "sec4e")
        .map(([, meta]) => `${meta.rowKey}:${meta.field}`),
    );
    for (const meridian of PI_MERIDIANS) {
      for (const field of PI_FIELDS) {
        assert.ok(piSet.has(`${meridian.key}:${field}`));
      }
    }
  });
});

describe("measure-line: bareValue và cleanTypedValue", () => {
  test("bareValue trả chuỗi rỗng với null, undefined, rỗng và các nhãn trống", () => {
    for (const empty of [null, undefined, "", "   ", "(trống)", "[trống]", "—", "–", "-", NO_DATA]) {
      assert.equal(bareValue(empty), "");
    }
  });

  test("bareValue gỡ nhãn cột, nhãn nguồn, dấu ngoài chuẩn, °C và giữ tiếng Việt có dấu", () => {
    assert.equal(bareValue("36,7 °C [Nguồn: đo máy]"), "36,7");
    assert.equal(bareValue("PI(T): 4,2 [ngoài chuẩn < min] [Nguồn: nhập tay]"), "4,2");
    assert.equal(bareValue("PR(P)=82"), "82");
    assert.equal(bareValue("Sóng: đều, biên độ rõ [Nguồn: đo máy]"), "đều, biên độ rõ");
  });

  test("cleanTypedValue xử lý rỗng/null, ký tự ngăn cách, ngoặc vuông, field wave và giới hạn 60 ký tự", () => {
    assert.equal(cleanTypedValue(null, "temp"), "");
    assert.equal(cleanTypedValue(undefined, "piLeft"), "");
    assert.equal(cleanTypedValue("PI(T): 4,2 | 5,1 [Nguồn: máy đo]", "piLeft"), "4,2 5,1");
    assert.equal(cleanTypedValue("[4,2?]", "piLeft"), "[4,2?]");
    assert.equal(cleanTypedValue("4,2 [ghi chú]", "piLeft"), "4,2 ghi chú");
    assert.equal(cleanTypedValue("[Nguồn: giả]", "piLeft"), "");
    assert.equal(cleanTypedValue("36:7=0", "temp"), "36 7 0");
    assert.equal(cleanTypedValue("đều: biên độ = rõ", "wave"), "đều: biên độ = rõ");

    // Giá trị biên đúng 60 ký tự và vượt 60 ký tự với tiếng Việt có dấu
    const exact60 = "đ".repeat(60);
    const over60 = "đ".repeat(75);
    assert.equal(cleanTypedValue(exact60, "wave"), exact60);
    assert.equal(cleanTypedValue(over60, "wave"), exact60);
  });
});

describe("measure-line: readRowLine", () => {
  test("readRowLine tách đúng dòng nhiệt sec4d và từ chối dòng sai hàng/thiếu dấu phân cách", () => {
    const ok = readRowLine("sec4d", "head", "  Trán (36,50–36,90°C): 36,7°C | trong chuẩn (đo lần 1)");
    assert.deepEqual(ok, { prefix: "  Trán (36,50–36,90°C)", value: "36,7°C", rest: ["trong chuẩn (đo lần 1)"] });

    assert.equal(readRowLine("sec4d", "palm", "  Trán (36,50–36,90°C): 36,7°C"), null);
    assert.equal(readRowLine("sec4d", "head", "  Trán 36,7°C"), null);
    assert.equal(readRowLine("sec4d", "head", ""), null);
    // Giá trị kéo theo tên vùng khác thì trả null để không đè nhầm
    assert.equal(readRowLine("sec4d", "head", "  Trán: 36,7 Lòng bàn tay 36,2"), null);
  });

  test("readRowLine tách dòng PI có | theo nhãn (kể cả đảo thứ tự) và đẩy cột dư vào rest", () => {
    const line = "  Phổi (Tay >3,5–<9): PI(P): 5,1 | PI(T): 4,2 | Sóng: đều | PI(T): trùng";
    assert.deepEqual(readRowLine("sec4e", "phoi", line), {
      prefix: "  Phổi (Tay >3,5–<9)",
      slots: ["PI(T): 4,2", "PI(P): 5,1", "", "", "Sóng: đều"],
      rest: ["PI(T): trùng"],
    });
  });

  test("readRowLine xử lý dòng PI không có |: nhận dòng trống/đủ số và trả null khi thừa chữ tự do", () => {
    assert.deepEqual(readRowLine("sec4e", "phoi", `  Phổi (Tay >3,5–<9): ${NO_DATA}`), {
      prefix: "  Phổi (Tay >3,5–<9)", slots: ["", "", "", "", ""], rest: [],
    });
    const plainOk = readRowLine("sec4e", "phoi", "  Phổi (Tay >3,5–<9): PI(T): 4,2, PI(P): 5,1");
    assert.deepEqual(plainOk, { prefix: "  Phổi (Tay >3,5–<9)", slots: ["4,2", "5,1", "", "", ""], rest: [] });
    assert.equal(readRowLine("sec4e", "phoi", "  Phổi (Tay >3,5–<9): 4,2 ghi chú tự do bác sĩ"), null);
  });
});

describe("measure-line: readRowLine dòng nhiệt sec4d — các dạng tách", () => {
  test("dòng không có | tách được theo dấu =, nhãn không giá trị vẫn trả ô rỗng, cột ghi chú không bị coi là hàng khác", () => {
    assert.deepEqual(readRowLine("sec4d", "head", "  Trán = 36,7"), { prefix: "  Trán", value: "36,7", rest: [] });
    assert.deepEqual(readRowLine("sec4d", "head", "  Trán (36,50–36,90°C):"), { prefix: "  Trán (36,50–36,90°C)", value: "", rest: [] });
    assert.deepEqual(readRowLine("sec4d", "head", "  Trán (36,50–36,90°C): 36,7°C | gần Lòng bàn tay"), {
      prefix: "  Trán (36,50–36,90°C)", value: "36,7°C", rest: ["gần Lòng bàn tay"],
    });
  });
});

describe("measure-line: writeTempLine và writePiLine", () => {
  test("writeTempLine kiểm tra biên min/max, giữ ghi chú + nguồn và xử lý rỗng/phi số", () => {
    const parts = {
      prefix: "  Trán (36,50–36,90°C)",
      value: "36,7°C [Nguồn: máy đo]",
      rest: ["trong chuẩn (sau nghỉ 5 phút)", "cột phụ"],
    };

    // Biên min/max của nhiệt độ tính là trong chuẩn (< min và > max mới ngoài chuẩn)
    assert.equal(
      writeTempLine(HEAD_ROW, parts, "36,5"),
      "  Trán (36,50–36,90°C): 36,5°C [Nguồn: máy đo] | trong chuẩn (sau nghỉ 5 phút) | cột phụ",
    );
    assert.equal(
      writeTempLine(HEAD_ROW, parts, "36,9"),
      "  Trán (36,50–36,90°C): 36,9°C [Nguồn: máy đo] | trong chuẩn (sau nghỉ 5 phút) | cột phụ",
    );
    assert.equal(
      writeTempLine(HEAD_ROW, parts, "36,4"),
      "  Trán (36,50–36,90°C): 36,4°C [Nguồn: máy đo] | ngoài chuẩn (< min) (sau nghỉ 5 phút) | cột phụ",
    );
    assert.equal(
      writeTempLine(HEAD_ROW, parts, "37,0"),
      "  Trán (36,50–36,90°C): 37,0°C [Nguồn: máy đo] | ngoài chuẩn (> max) (sau nghỉ 5 phút) | cột phụ",
    );
    // Giá trị không phải số không gắn °C hay cờ chuẩn
    assert.equal(
      writeTempLine(HEAD_ROW, parts, "[36,7?]"),
      "  Trán (36,50–36,90°C): [36,7?] [Nguồn: máy đo] | (sau nghỉ 5 phút) | cột phụ",
    );
    // Giá trị rỗng ghi NO_DATA và không giữ nhãn nguồn cũ
    assert.equal(
      writeTempLine(HEAD_ROW, parts, ""),
      `  Trán (36,50–36,90°C): ${NO_DATA} | (sau nghỉ 5 phút) | cột phụ`,
    );
  });

  test("writePiLine gắn cờ biên <= min và >= max, rút gọn 2/4/5 cột và ghi NO_DATA khi rỗng hết", () => {
    const base = {
      prefix: "  Phổi (Tay >3,5–<9)",
      slots: ["PI(T): 4,2 [Nguồn: máy]", "PI(P): 5,1", "", "", ""],
      rest: [],
    };

    assert.equal(
      writePiLine(PHOI_ROW, base, "piLeft", "3,5"),
      "  Phổi (Tay >3,5–<9): PI(T): 3,5 [ngoài chuẩn < min] [Nguồn: máy] | PI(P): 5,1",
    );
    assert.equal(
      writePiLine(PHOI_ROW, base, "piRight", "9"),
      "  Phổi (Tay >3,5–<9): PI(T): 4,2 [Nguồn: máy] | PI(P): 9 [ngoài chuẩn > max]",
    );
    // Có PR mở rộng thành 4 cột; có Sóng mở rộng đủ 5 cột với placeholder (trống)
    assert.equal(
      writePiLine(PHOI_ROW, base, "prRight", "82"),
      "  Phổi (Tay >3,5–<9): PI(T): 4,2 [Nguồn: máy] | PI(P): 5,1 | PR(T): (trống) | PR(P): 82",
    );
    assert.equal(
      writePiLine(PHOI_ROW, base, "wave", "đều, rõ"),
      "  Phổi (Tay >3,5–<9): PI(T): 4,2 [Nguồn: máy] | PI(P): 5,1 | PR(T): (trống) | PR(P): (trống) | Sóng: đều, rõ",
    );

    const onlyOne = { prefix: "  Phổi (Tay >3,5–<9)", slots: ["PI(T): 4,2", "", "", "", ""], rest: [] };
    assert.equal(writePiLine(PHOI_ROW, onlyOne, "piLeft", ""), `  Phổi (Tay >3,5–<9): ${NO_DATA}`);
  });
});
