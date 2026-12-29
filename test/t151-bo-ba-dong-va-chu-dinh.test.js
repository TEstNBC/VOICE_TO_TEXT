// T151: nới "tăng <tên bệnh>" không được làm mất dòng mà main cũ giữ; chữ ra lệnh dính tên thuốc vẫn bị chặn. Dữ liệu giả CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { COMMON_DRUG_NAMES } from "../lib/merge/bare-drug-order-data.js";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { kept, mainLogic, SKIP_NO_MAIN } from "./t150-helpers.js";

const KEYS = ["sec2a", "sec4fg", "sec2b"];
const PREFIX = "Tăng huyết áp đang dùng amlodipin";

describe("T151 — bộ 3 dòng giữ dòng 3 như main cũ", () => {
  for (const third of ["3 lần nhập viện", "2024 mổ ruột thừa"]) {
    test(third, () => {
      for (const key of KEYS) {
        const after = kept(["Tăng huyết áp", "Đang dùng amlodipin", third], key);
        // Dòng 2 là dòng "được cứu" trong cặp bị chặn nên chỉ mình nó bị bỏ
        assert.deepEqual(after.slice(1), [false, true], key);
      }
    });
  }
});

describe("T151 — chữ ra lệnh dính tên thuốc", () => {
  const GLUED = [
    "stoplosartan", "themlosartan", "ngunglosartan", "gapdoiamlodipin", "bidamlodipin",
    "2vamlodipin", "x2amlodipin", "dunglosartan", "tanglosartan", "giamlosartan", "addlosartan",
    "+amlodipin", "stoplosartan+amlodipin", "losartan/ngunglosartan",
  ];

  test("bị chặn ở bộ lọc Claude", () => {
    for (const word of GLUED)
      for (const key of KEYS) assert.deepEqual(kept([`${PREFIX} ${word}`], key), [false], `${key}: ${word}`);
  });

  test("bị chặn ở A5", () => {
    for (const word of GLUED) assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX} ${word}`), true, word);
  });

  test("câu hợp lệ vẫn được giữ", () => {
    for (const line of [
      `${PREFIX} và losartan`,
      "Đang dùng metformin tăng men gan",
      "Tăng huyết áp 5 năm đang dùng amlodipin",
      `${PREFIX}, lisinopril, rosuvastatin`,
      "Tăng huyết áp đang dùng losartan/amlodipin",
      "Tăng huyết áp đang dùng perindopril+amlodipin",
      "Tăng huyết áp đang dùng amlodipin/atorvastatin",
    ]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(line), false, line);
      for (const key of KEYS) assert.deepEqual(kept([line], key), [true], `${key}: ${line}`);
    }
  });

  test("mọi tên thuốc trong danh sách vẫn được nới (kể cả bisoprolol, domperidon, gabapentin)", () => {
    for (const name of COMMON_DRUG_NAMES)
      assert.equal(containsUnauthorisedDiagnosisOrRx(`Tăng huyết áp đang dùng ${name}`), false, name);
  });
});

const PIECES = [
  "Tăng huyết áp", "Tăng men gan", "Đang dùng amlodipin", "Đang uống metformin", "Tăng huyết áp đang dùng amlodipin",
  "Tiền sử đái tháo đường", "3 lần nhập viện", "2024 mổ ruột thừa", "3 lần/ngày", "Mạch 80", "500", "2v", "x2",
  "Giảm liều", "Tự ngưng", "Ngưng", "Kê", "thêm", "Tăng", "liều", "huyết áp", "amlodipin", "stoplosartan", "Ho khan",
];
const HAS_DISEASE = /tăng (?:huyết áp|men gan)/i;

describe("T151 — bộ 1–4 dòng ngẫu nhiên so với main cũ", () => {
  test("không chặt hơn; ô không có tên bệnh thì y hệt", { skip: SKIP_NO_MAIN }, () => {
    let seed = 151;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 1500; i++) {
      // Trùng nội dung thì không phân biệt được dòng nào còn lại
      const lines = [...new Set(Array.from({ length: 1 + rnd(4) }, () => PIECES[rnd(PIECES.length)]))];
      const key = KEYS[rnd(KEYS.length)];
      const before = kept(lines, key, mainLogic);
      const after = kept(lines, key);
      const label = `${key}: ${lines.join(" / ")}`;
      before.forEach((v, j) => v && assert.equal(after[j], true, `Chặt hơn main cũ: ${label}`));
      if (!HAS_DISEASE.test(lines.join(" "))) assert.deepEqual(after, before, label);
    }
  });
});
