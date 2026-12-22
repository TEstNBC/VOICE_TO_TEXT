// Kiểm thử T30 (sau soát lần 2): hai nhóm hồi quy A (bộ chặn kê đơn) và B (stripReferenceParens).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { stripReferenceParens } from "../lib/merge/viet-y-reference-guard.js";

describe("T30 sau soát lần 2 — Hồi quy bộ chặn kê đơn và stripReferenceParens", () => {
  test("Ca A: bộ chặn kê đơn chặn đúng các mẫu kê toa/liều thuốc (true) và giữ hướng dẫn sinh hoạt (false)", () => {
    const blockedSamples = [
      "kê Amoxicillin 500mg",
      "KÊ AMOXICILLIN 500MG",
      "ke amoxicillin 500mg",
      "Toa: Paracetamol 500mg",
      "cho uống 2 viên",
      "truyền 500 ml",
      "kê Pred 5mg",
      "cho uống Paracetamol 500mg",
      "cho Amoxicillin 500mg",
      "cho bệnh nhân Paracetamol 500mg",
    ];

    for (const sample of blockedSamples) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(sample), true, `Phải chặn: ${sample}`);
    }

    const safeSamples = [
      "cho bệnh nhân tập thở 3 lần mỗi ngày",
      "cho ăn 2 lần/ngày",
      "Cho 5 g muối vào nước",
      "cho thở 4 giây, giữ 2 giây, 3 lần mỗi ngày",
      "cải thiện giấc ngủ và tập thở",
      "cho bệnh nhân nghỉ ngơi 2 giờ",
      "tập thể dục 30 phút, 5 lần/tuần",
    ];

    for (const sample of safeSamples) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(sample), false, `Không được chặn: ${sample}`);
    }
  });

  test("Ca B: stripReferenceParens bỏ ngoặc chứa từ khóa tham chiếu và giữ nguyên ngoặc ghi chú lâm sàng", () => {
    const strippedBp = stripReferenceParens("150/90 (BT 120/80)").trim();
    assert.equal(strippedBp, "150/90");

    const leadingRef = stripReferenceParens("(Normal 126/78) 115/74");
    assert.equal(leadingRef.includes("115/74"), true);
    assert.equal(leadingRef.includes("126/78"), false);

    const clinicalNote = stripReferenceParens("Ghi chú (đo sau ăn) 6.4");
    assert.equal(clinicalNote.includes("(đo sau ăn)"), true);
    assert.equal(clinicalNote, "Ghi chú (đo sau ăn) 6.4");
  });

  test("Ca B: stripReferenceParens xử lý chuỗi nhiều dấu mở ngoặc liên tiếp dưới 500 ms tổng cộng", () => {
    const startedAt = Date.now();
    const outParens = stripReferenceParens("(".repeat(20000));
    const outWordParens = stripReferenceParens("Phổi (".repeat(20000));
    const elapsedMs = Date.now() - startedAt;

    assert.equal(outParens.length, 20000);
    assert.equal(outWordParens.length, "Phổi (".length * 20000);
    assert.equal(elapsedMs < 500, true, `Vượt ngưỡng 500 ms: ${elapsedMs} ms`);
  });
});
