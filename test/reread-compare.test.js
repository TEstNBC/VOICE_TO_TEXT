// Kiểm thử hàm thuần đối chiếu văn bản đã duyệt với bản đọc lại từ ảnh (dữ liệu giả).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { compareHandwriting, compareLabItems } from "../lib/agents/reread-compare.js";

const item = (name, value) => ({ name, value });

describe("compareHandwriting", () => {
  test("giống nhau (kể cả dấu phẩy/chấm, a/b có khoảng trắng) thì không cảnh báo", () => {
    assert.deepEqual(compareHandwriting("HA 126/78, nhiệt 37.5", "HA 126 / 78, nhiệt 37,5"), []);
  });

  test("báo cả hai chiều, kèm tối đa 3 từ đứng trước", () => {
    assert.deepEqual(compareHandwriting("Mạch 80", "Khám thấy mạch đều 90"), [
      "Ảnh có số 90 (gần “thấy mạch đều”), văn bản duyệt không có",
      "Văn bản duyệt có số 80, ảnh đọc lại không thấy",
    ]);
  });

  test("số đứng đầu văn bản thì không có phần (gần ...)", () => {
    assert.equal(compareHandwriting("ho", "90")[0], "Ảnh có số 90, văn bản duyệt không có");
  });

  test("a/b là một số, không tách rời", () => {
    const warnings = compareHandwriting("HA 126/78", "HA 126/87");
    assert.equal(warnings.length, 2);
    assert.match(warnings[0], /126\/87/);
    assert.match(warnings[1], /126\/78/);
  });

  test("bỏ qua ký hiệu chữ mờ nhưng vẫn so số đọc tạm bên trong", () => {
    assert.deepEqual(compareHandwriting("Mạch 113, ho", "Mạch [113?], [mờ?] [không rõ]"), []);
  });

  test("37,0 = 37.0 = 37, kể cả trong a/b; hàng nghìn giữ nguyên", () => {
    assert.deepEqual(compareHandwriting("nhiệt 37, HA 120/80, Hb 5.5", "nhiệt 37,0, HA 120.0/80,00, Hb 5,50"), []);
    assert.deepEqual(compareHandwriting("nhiệt 37.0.", "nhiệt 37"), []);
    assert.equal(compareHandwriting("tiểu cầu 250.000", "tiểu cầu 250").length, 2);
    assert.equal(compareHandwriting("liều 10", "liều 1").length, 2);
  });

  test("7.45 = 7.450 = 7,450; chỉ a.000 và từ 2 nhóm trở lên là hàng nghìn", () => {
    assert.deepEqual(compareHandwriting("pH 7.45, tỷ trọng 1.02", "pH 7,450, tỷ trọng 1.020"), []);
    assert.deepEqual(compareLabItems([item("pH", "7.45")], [item("pH", "7.450")]), []);
    assert.deepEqual(compareHandwriting("tiểu cầu 1.250.000", "tiểu cầu 1.250.000"), []);
    assert.equal(compareHandwriting("tiểu cầu 1.250.000", "tiểu cầu 1.25").length, 2);
  });

  test("dòng tiêu đề Tệp n không bị tính là số", () => {
    const approved = "=== Tệp 1 ===\nMạch 80\n\n=== Tệp 2 ===\r\nho";
    assert.deepEqual(compareHandwriting(approved, "Mạch 80"), []);
    assert.deepEqual(compareHandwriting("Mạch 80", approved), []);
  });

  test("một bên rỗng hoặc không phải chuỗi thì trả mảng rỗng", () => {
    for (const empty of ["", "   ", undefined, null, 5]) {
      assert.deepEqual(compareHandwriting(empty, "Mạch 80"), []);
      assert.deepEqual(compareHandwriting("Mạch 80", empty), []);
    }
  });

  test("tối đa 20 mục, mỗi mục tối đa 200 ký tự", () => {
    const reread = Array.from({ length: 50 }, (_, i) => `${"x".repeat(300)} ${i + 100}`).join(" ");
    const warnings = compareHandwriting("1", reread);
    assert.equal(warnings.length, 20);
    assert.ok(warnings.every((warning) => warning.length <= 200));
  });

  test("100000 ký tự chạy dưới 1 giây", () => {
    const start = Date.now();
    for (const text of ["1".repeat(100000), "1,".repeat(50000), `1.${"0".repeat(100000)}1`, " ".repeat(100000), "[".repeat(100000), "1 ".repeat(50000)]) {
      compareHandwriting(text, `${text} 9`);
    }
    assert.ok(Date.now() - start < 1000);
  });
});

describe("compareLabItems", () => {
  test("ghép tên bỏ dấu, hoa thường, khoảng trắng; value bằng nhau thì không cảnh báo", () => {
    assert.deepEqual(compareLabItems([item("Đường huyết", "5,6")], [item("duong  HUYET", "5.6")]), []);
  });

  test("số 0 thập phân và dấu chấm thừa không tính là khác", () => {
    const approved = [item("Ure", "4"), item("CRP", "<5"), item("Na", "140.")];
    const reread = [item("Ure", "4,0"), item("CRP", "< 5.00"), item("Na", "140")];
    assert.deepEqual(compareLabItems(approved, reread), []);
  });

  test("đủ ba nhánh: khác giá trị, chỉ ảnh có, chỉ bản duyệt có", () => {
    const approved = [item("Glucose", "5.6"), item("Ure", "4")];
    const reread = [item("glucose", "6.5"), item("Creatinin", "80")];
    assert.deepEqual(compareLabItems(approved, reread), [
      "Glucose: duyệt 5.6, ảnh 6.5",
      "Creatinin: ảnh có (80), văn bản duyệt không có",
      "Ure: duyệt có (4), ảnh không thấy",
    ]);
  });

  test("tên lặp: không phụ thuộc thứ tự dòng, thiếu một dòng thì báo", () => {
    const two = [item("Glucose", "5.6"), item("Glucose", "7.8")];
    assert.deepEqual(compareLabItems(two, [...two].reverse()), []);
    assert.deepEqual(compareLabItems(two, [two[0]]), ["Glucose: duyệt 5.6; 7.8, ảnh 5.6"]);
  });

  test("đầu vào rỗng, hỏng hoặc thiếu tên", () => {
    assert.deepEqual(compareLabItems([], []), []);
    assert.deepEqual(compareLabItems(undefined, null), []);
    assert.deepEqual(compareLabItems([null, item("", "1")], [{ value: "2" }]), []);
    assert.deepEqual(compareLabItems([], [item("Ure", "")]), ["Ure: ảnh có (trống), văn bản duyệt không có"]);
  });

  test("tối đa 20 mục, mỗi mục tối đa 200 ký tự, tên dài không làm mất giá trị", () => {
    const reread = Array.from({ length: 50 }, (_, i) => item(`${i}${"a".repeat(500)}`, "9".repeat(500)));
    const warnings = compareLabItems([], reread);
    assert.equal(warnings.length, 20);
    assert.ok(warnings.every((warning) => warning.length <= 200 && warning.endsWith("không có")));
  });

  test("100000 ký tự chạy dưới 1 giây", () => {
    const start = Date.now();
    compareLabItems([item("a ".repeat(50000), "1 ".repeat(50000))], [item("á".repeat(100000), "2")]);
    assert.ok(Date.now() - start < 1000);
  });
});

// Người duyệt thêm (soát T37): "1.500" dấu chấm có thể là một nghìn năm trăm, không được coi bằng "1,5"
describe("T37: a.b00 dấu chấm coi là hàng nghìn", () => {
  test("1.500 khác 1,5; 3,500 (dấu phẩy) vẫn bằng 3,5; 7.450 vẫn bằng 7.45", () => {
    assert.ok(compareHandwriting("Tiểu cầu 1.500", "Tiểu cầu 1,5").length > 0);
    assert.deepEqual(compareHandwriting("Kali 3,500", "Kali 3,5"), []);
    assert.deepEqual(compareHandwriting("pH 7.45", "pH 7.450"), []);
  });
});
