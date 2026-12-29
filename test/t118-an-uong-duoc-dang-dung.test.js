// T118: "ăn uống được" là tình trạng ăn uống, không tính là lệnh dùng thuốc; "uống <thuốc>" vẫn bị chặn.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { hasUnauthorisedBareDrugOrder } from "../lib/merge/bare-drug-order.js";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { filterSingleLine, isJoinedPairBlocked } from "../lib/claude-draft/draft-line-filter.js";

describe("T118 - ăn uống được không phải lệnh dùng thuốc", () => {
  test("bỏ qua động từ uống trong cụm ăn uống được", () => {
    assert.equal(hasUnauthorisedBareDrugOrder("an uong duoc amlodipin"), false);
    assert.equal(containsUnauthorisedDiagnosisOrRx("Ăn uống được amlodipin"), false);
    assert.equal(filterSingleLine("Ăn uống được amlodipin"), "Ăn uống được amlodipin");
  });

  test("vẫn chặn uống amlodipin và các biến thể kế cận", () => {
    for (const s of [
      "uống amlodipin",
      "ăn uống amlodipin",
      "uống được amlodipin",
      "ăn uống được, uống amlodipin",
      "Ăn uống được amlodipin 500mg",
    ]) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(s), true, s);
      assert.equal(filterSingleLine(s), null, s);
    }
  });

  test("cặp Ăn uống được + Đang dùng amlodipin không bị bỏ", () => {
    const a = "- Ăn uống được [Nguồn: ghi âm]";
    const b = "- Đang dùng amlodipin [Nguồn: ghi âm]";
    assert.equal(isJoinedPairBlocked(a, b), false);
    assert.equal(isJoinedPairBlocked(a.normalize("NFD"), b.normalize("NFD")), false);
  });
});
