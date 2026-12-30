// T152: chữ ra lệnh dính tên thuốc với tiền tố ngoài danh sách T151 vẫn bị chặn ở phần nới. Dữ liệu giả CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { COMMON_DRUG_NAMES } from "../lib/merge/bare-drug-order-data.js";
import { containsUnauthorisedDiagnosisOrRx, normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";
import { hasNewOrderIntent } from "../lib/merge/new-order-intent.js";
import { kept } from "./t150-helpers.js";

const PREFIX = "Tăng huyết áp đang dùng";
const GLUED = [
  "kelosartan", "toalosartan", "nenlosartan", "cholosartan", "haylosartan",
  "phailosartan", "canlosartan", "thilosartan", "bslosartan", "selosartan",
  "lenlosartan", "nanglosartan", "uonglosartan",
];

describe("T152 — chữ ra lệnh 1 từ trong NEW_ORDER_PATTERN dính tên thuốc", () => {
  test("bị chặn ở bộ lọc nháp Claude", () => {
    for (const word of GLUED) assert.deepEqual(kept([`${PREFIX} ${word}`]), [false], word);
  });

  test("bị chặn ở A5 (gộp hồ sơ)", () => {
    for (const word of GLUED) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX} ${word}`), true, word);
      assert.equal(hasNewOrderIntent(normalizeNoAccent(`${PREFIX} ${word}`)), true, word);
    }
  });

  test("thuốc thật không bị chặn nhầm, gồm candesartan", () => {
    for (const name of ["candesartan", "losartan", "amlodipin", "bisoprolol", "gabapentin", "sertralin"]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX} ${name}`), false, name);
      assert.deepEqual(kept([`${PREFIX} ${name}`]), [true], name);
    }
    assert.equal(COMMON_DRUG_NAMES.has("candesartan"), true);
  });
});
