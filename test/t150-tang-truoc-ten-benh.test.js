// T150: "tăng" đứng ngay trước tên bệnh trong danh sách đóng không còn bị hiểu là kê thêm thuốc.
// Toàn bộ là dữ liệu giả theo mã ca CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { hasNewOrderIntent } from "../lib/merge/new-order-intent.js";
import { containsUnauthorisedDiagnosisOrRx, normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";
import { DISEASES, kept } from "./t150-helpers.js";

describe("T150 — giữ hai dòng hợp lệ", () => {
  test("cặp tiền sử + thuốc đang dùng, cả chữ hoa và NFD", () => {
    for (const pair of [
      ["Tăng huyết áp 5 năm", "Đang dùng amlodipin"],
      ["Tăng huyết áp vô căn", "Đang dùng amlodipin"],
      ["Tăng men gan", "Đang uống silymarin"],
      ["Tiền sử tăng đường huyết", "Đang dùng metformin"],
      ["TĂNG HUYẾT ÁP 5 năm", "Đang dùng amlodipin"],
      ["Tăng huyết áp 5 năm".normalize("NFD"), "Đang dùng amlodipin".normalize("NFD")],
    ]) assert.deepEqual(kept(pair), [true, true], pair.join(" / "));
  });
});

describe("T150 — vẫn bỏ", () => {
  const BLOCKED = [
    "Tăng amlodipin", "tăng liều metformin", "Tăng huyết áp, tăng liều amlodipin", "Tăng huyết áp tăng amlodipin",
    "Tăng lên 2 viên", "Uống paracetamol 500mg ngày 3 lần", "Tăng huyết áp đang dùng amlodipin 5mg",
    "Chẩn đoán tăng huyết áp", "Kê đơn amlodipin cho tăng huyết áp", "Tăng huyết áp, SĐT: 0912345678",
  ];
  // "Tăng lên 2 viên" không có tên thuốc, đứng một mình main cũng giữ; chỉ soát ở hàm hasNewOrderIntent
  const LINES = BLOCKED.filter((s) => s !== "Tăng lên 2 viên");

  test("đứng một dòng: dòng xấu không còn nguyên văn", () => {
    for (const line of LINES) assert.deepEqual(kept([line]), [false], line);
  });

  test("nằm trong cặp dòng: dòng xấu vẫn bị bỏ", () => {
    for (const line of LINES) {
      assert.equal(kept(["Tăng huyết áp 5 năm", line])[1], false, `sau: ${line}`);
      assert.equal(kept([line, "Đang dùng amlodipin"])[0], false, `trước: ${line}`);
    }
  });
});

describe("T150 — hasNewOrderIntent", () => {
  const intent = (s) => hasNewOrderIntent(normalizeNoAccent(s));

  test("tên bệnh trong danh sách không phải ý kê thêm", () => {
    for (const d of DISEASES) assert.equal(hasNewOrderIntent(`tang ${d} dang dung amlodipin`), false, d);
  });

  test("chỉnh thuốc, liều, tần suất, tên ngoài danh sách vẫn là ý kê thêm", () => {
    for (const s of [
      "Tăng amlodipin", "tăng liều metformin", "Tăng huyết áp tăng amlodipin", "Tăng lên 2 viên",
      "Tăng cân", "Tăng men", "Huyết áp tăng", "Cần tăng huyết áp", "Tăng huyết áp đang uống 2 viên",
      "Tăng huyết áp đang uống nửa viên", "Tăng huyết áp đang dùng thuốc mỗi ngày", "Tăng huyết áp uống sáng tối",
      "Tăng huyết áp đang dùng amlodipin q8h", "Tăng huyết áp đang dùng amlodipin bid", "Tăng men gan uống mỗi 8 giờ",
    ]) assert.equal(intent(s), true, s);
  });
});

describe("T150 — gộp hồ sơ (lib/merge) dùng chung hàm", () => {
  test("A5 giữ 'Tăng huyết áp ... đang dùng amlodipin', vẫn chặn câu tăng thuốc như main", () => {
    assert.equal(containsUnauthorisedDiagnosisOrRx("Tăng huyết áp, đang dùng amlodipin"), false);
    // Một vế không dấu phẩy: main bỏ nhầm, nay giữ
    assert.equal(containsUnauthorisedDiagnosisOrRx("Tăng huyết áp đang dùng amlodipin"), false);
    assert.equal(containsUnauthorisedDiagnosisOrRx("Đang dùng thuốc, tăng uống amlodipin"), true);
    assert.equal(containsUnauthorisedDiagnosisOrRx("Tăng huyết áp đang dùng thuốc tăng uống amlodipin"), true);
  });

  test("'tăng liều amlodipin' (không động từ dùng thuốc) do bộ lọc nháp Claude chặn", () => {
    assert.deepEqual(kept(["Tăng huyết áp, tăng liều amlodipin"]), [false]);
  });
});
