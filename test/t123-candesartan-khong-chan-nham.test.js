// T123: thuốc thật "candesartan" từng bị chặn nhầm ở phần nới "tăng <tên bệnh> đang dùng <thuốc>" vì chưa có trong danh sách.
// Dữ liệu giả CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { COMMON_DRUG_NAMES } from "../lib/merge/bare-drug-order-data.js";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { kept } from "./t150-helpers.js";

const PREFIX = "Tăng huyết áp đang dùng";

describe("T123 — candesartan không bị chặn nhầm", () => {
  test("candesartan nằm trong danh sách tên thuốc thường gặp", () => {
    assert.equal(COMMON_DRUG_NAMES.has("candesartan"), true);
  });

  test("dòng 'đang dùng candesartan' được giữ ở A5 và ở bộ lọc nháp Claude", () => {
    assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX} candesartan`), false);
    assert.deepEqual(kept([`${PREFIX} candesartan`]), [true]);
  });

  test("thuốc thật khác vẫn được giữ", () => {
    for (const name of ["losartan", "amlodipin", "bisoprolol", "gabapentin", "sertralin"]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX} ${name}`), false, name);
      assert.deepEqual(kept([`${PREFIX} ${name}`]), [true], name);
    }
  });

  test("chữ ra lệnh dính tên thuốc vẫn bị chặn", () => {
    for (const word of ["kelosartan", "cholosartan", "canlosartan", "stoplosartan"]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX} ${word}`), true, word);
      assert.deepEqual(kept([`${PREFIX} ${word}`]), [false], word);
    }
  });
});
