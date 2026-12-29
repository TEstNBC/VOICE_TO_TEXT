// T150 vòng 3: chỉ nới khi cả dòng nằm trong danh sách cho phép. Dữ liệu giả CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { kept, mainLogic, SKIP_NO_MAIN } from "./t150-helpers.js";

const KEYS = ["sec2a", "sec4fg", "sec2b"];
const BASES = ["Tăng huyết áp đang dùng amlodipin", "Đang dùng amlodipin tăng huyết áp"];
// Y lệnh và liều/tần suất không có chữ số; mỗi đuôi phải bị bỏ như main
const TAILS = [
  "dừng", "dừng thuốc này", "dừng từ hôm nay", "thôi", "cắt", "stop", "phối hợp losartan", "kết hợp losartan",
  "dùng lại", "từ hôm nay", "add losartan", "twice daily", "daily", "weekly", "b i d", "one tablet", "II", "lăm",
  "cách bữa", "bơm tiêm", "hs", "cữ", "miếng", "mmol", "meq", "cùng bữa ăn", "lúc đói", "nhỏ dưới lưỡi",
];
const LINES = [
  ...BASES.flatMap((base) => TAILS.flatMap((tail) => [`${base}, ${tail}`, `${base} ${tail}`])),
  // Bỏ dấu thì trùng cụm cho phép "dang dung" nhưng nghĩa khác
  "Tăng huyết áp đang dừng amlodipin", "Tăng huyết áp đáng dùng amlodipin", "Tăng huyết áp dừng amlodipin",
];

describe("T150 — ngoài danh sách cho phép thì bỏ như main", () => {
  test("câu đơn: A5 chặn và nháp Claude bỏ ở ô 2(a), 4(g), 2(b)", () => {
    for (const line of LINES) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(line), true, `A5: ${line}`);
      assert.equal(containsUnauthorisedDiagnosisOrRx(line.normalize("NFD")), true, `A5 NFD: ${line}`);
      for (const key of KEYS) assert.deepEqual(kept([line], key), [false], `${key}: ${line}`);
    }
  });

  test("cặp dòng ở cả hai thứ tự cho kết quả đúng như main", { skip: SKIP_NO_MAIN }, () => {
    for (const word of ["Dừng", "Thôi", "Cắt", "Stop", "Phối hợp", "Kết hợp"])
      for (const base of BASES)
        for (const pair of [[word, base], [base, word]])
          for (const key of KEYS)
            assert.deepEqual(kept(pair, key), kept(pair, key, mainLogic), `${key}: ${pair.join(" / ")}`);
  });
});

describe("T150 — câu trong danh sách cho phép vẫn được giữ", () => {
  const OK = [
    "Tăng huyết áp 5 năm, đang dùng amlodipin", "Đang dùng metformin, tăng men gan",
    "Tiền sử tăng huyết áp, đang uống amlodipin", "Tăng huyết áp đang dùng amlodipin và losartan",
  ];

  test("câu đơn", () => {
    for (const line of OK) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(line), false, line);
      for (const key of KEYS) assert.deepEqual(kept([line], key), [true], `${key}: ${line}`);
    }
  });

  test("cặp tiền sử + thuốc đang dùng không chặt hơn main", () => {
    const pair = ["Tiền sử tăng huyết áp", "Tăng huyết áp đang dùng amlodipin"];
    for (const key of KEYS) assert.deepEqual(kept(pair, key), [true, true], key);
  });
});
