// Kiểm thử trực tiếp hàm thuần attachComputedLabFlags trong lib/labs/computed-flags.js.
// Chỉ dùng dữ liệu giả; không sửa code sản phẩm.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { attachComputedLabFlags } from "../lib/labs/computed-flags.js";

describe("attachComputedLabFlags", () => {
  test("gắn đúng cờ low, normal, high khi có khoảng tham chiếu hợp lệ", () => {
    const input = [
      { name: "Glucose lúc đói", value: "3.2", unit: "mmol/L", reference: "3.9 - 6.4" },
      { name: "Glucose biên dưới", value: "3.9", unit: "mmol/L", reference: "3.9 - 6.4" },
      { name: "Glucose biên trên", value: "6.4", unit: "mmol/L", reference: "3.9 - 6.4" },
      { name: "Glucose tăng", value: "8.1", unit: "mmol/L", reference: "3.9 - 6.4" },
      { name: "Cholesterol TP", value: "5.8", unit: "mmol/L", reference: "< 5.2" },
      { name: "HDL-C", value: "0.8", unit: "mmol/L", reference: ">= 1.0" },
    ];

    const result = attachComputedLabFlags(input);

    assert.deepEqual(
      result.map((item) => item.flag),
      ["low", "normal", "normal", "high", "high", "low"],
    );
  });

  test("chấp nhận giá trị kiểu number, dấu phẩy thập phân và cắt khoảng trắng thừa", () => {
    const result = attachComputedLabFlags([
      { name: "  Ure  ", value: 9.5, unit: " mmol/L ", reference: " 2.5 - 7.5 " },
      { name: "Creatinin", value: "85,5", unit: "umol/L", reference: "62 - 106 µmol/L" },
    ]);

    assert.deepEqual(result, [
      { name: "Ure", value: "9.5", unit: "mmol/L", reference: "2.5 - 7.5", flag: "high" },
      { name: "Creatinin", value: "85,5", unit: "umol/L", reference: "62 - 106 µmol/L", flag: "normal" },
    ]);
  });

  test("bỏ qua cờ flag có sẵn từ nguồn ngoài và tính lại hoàn toàn bằng hàm thuần", () => {
    const result = attachComputedLabFlags([
      { name: "AST", value: "25", unit: "U/L", reference: "< 40", flag: "high" },
      { name: "ALT", value: "95", unit: "U/L", reference: "< 40", flag: "normal" },
    ]);

    assert.equal(result[0].flag, "normal");
    assert.equal(result[1].flag, "high");
  });

  test("trả về cờ unknown khi thiếu khoảng tham chiếu hoặc khoảng không hợp lệ", () => {
    const result = attachComputedLabFlags([
      { name: "Chỉ số A", value: "5.0", unit: "mmol/L", reference: "" },
      { name: "Chỉ số B", value: "5.0", unit: "mmol/L" },
      { name: "Chỉ số C", value: "5.0", unit: "mmol/L", reference: "bình thường" },
    ]);

    assert.deepEqual(
      result.map((item) => item.flag),
      ["unknown", "unknown", "unknown"],
    );
  });

  test("trả về cờ unknown khi giá trị không phải số hoặc là số không hữu hạn", () => {
    const result = attachComputedLabFlags([
      { name: "HBsAg", value: "Âm tính", unit: "", reference: "0 - 1" },
      { name: "Rỗng", value: "", unit: "mmol/L", reference: "3.9 - 6.4" },
      { name: "NaN", value: Number.NaN, unit: "mmol/L", reference: "3.9 - 6.4" },
      { name: "Vô cực", value: Number.POSITIVE_INFINITY, unit: "mmol/L", reference: "3.9 - 6.4" },
      { name: "Null", value: null, unit: "mmol/L", reference: "3.9 - 6.4" },
    ]);

    assert.deepEqual(
      result.map((item) => ({ value: item.value, flag: item.flag })),
      [
        { value: "Âm tính", flag: "unknown" },
        { value: "", flag: "unknown" },
        { value: "", flag: "unknown" },
        { value: "", flag: "unknown" },
        { value: "", flag: "unknown" },
      ],
    );
  });

  test("trả về cờ unknown khi lệch đơn vị hoặc thiếu đơn vị lúc khoảng tham chiếu có đơn vị", () => {
    const result = attachComputedLabFlags([
      { name: "Glucose lệch đơn vị", value: "100", unit: "mg/dL", reference: "3.9 - 6.4 mmol/L" },
      { name: "Glucose thiếu đơn vị", value: "5.0", unit: "", reference: "3.9 - 6.4 mmol/L" },
    ]);

    assert.deepEqual(
      result.map((item) => item.flag),
      ["unknown", "unknown"],
    );
  });

  test("trả về mảng rỗng khi danh sách rỗng hoặc đầu vào không phải mảng", () => {
    assert.deepEqual(attachComputedLabFlags([]), []);
    assert.deepEqual(attachComputedLabFlags(null), []);
    assert.deepEqual(attachComputedLabFlags(undefined), []);
    assert.deepEqual(attachComputedLabFlags({}), []);
    assert.deepEqual(attachComputedLabFlags("chuỗi"), []);
  });

  test("lọc bỏ phần tử không phải object thường trong mảng đầu vào", () => {
    const result = attachComputedLabFlags([
      null,
      undefined,
      "chuỗi",
      123,
      ["mảng con"],
      { name: "Hb", value: "140", unit: "g/L", reference: "120 - 160" },
    ]);

    assert.equal(result.length, 1);
    assert.equal(result[0].name, "Hb");
    assert.equal(result[0].flag, "normal");
  });

  test("không làm hỏng hoặc thay đổi mảng và các mục đầu vào", () => {
    const item = Object.freeze({
      name: "  Kali  ",
      value: 4.1,
      unit: " mmol/L ",
      reference: "3.5 - 5.1",
      flag: "high",
      extra: "giữ nguyên ở nguồn",
    });
    const rawItems = Object.freeze([item]);

    const result = attachComputedLabFlags(rawItems);

    assert.equal(result.length, 1);
    assert.notEqual(result[0], item);
    assert.deepEqual(result[0], {
      name: "Kali",
      value: "4.1",
      unit: "mmol/L",
      reference: "3.5 - 5.1",
      flag: "normal",
    });
    assert.equal(item.name, "  Kali  ");
    assert.equal(item.flag, "high");
    assert.equal(item.extra, "giữ nguyên ở nguồn");
  });
});
