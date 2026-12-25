import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hasTrailingAnalyte, isValidGlucoseGap } from "../lib/merge/viet-y-glucose-gap.js";
import { parsePhieuGlucose } from "../lib/merge/viet-y-glucose-parser.js";
import { OLD_MARK } from "../lib/merge/viet-y-old-metric.js";
import { PI_PAIR_RE, PR_PAIR_RE, piValue } from "../lib/merge/viet-y-pi-pair.js";

const MARK_TOKEN = `${OLD_MARK}\uE000›`;
const passGuard = (text) => text;

describe("hasTrailingAnalyte", () => {
  it("phát hiện tên chất xét nghiệm khác ngay sau số (có hoặc không có ngoặc)", () => {
    assert.equal(hasTrailingAnalyte(" (Cholesterol)"), true);
    assert.equal(hasTrailingAnalyte(" kali"), true);
    assert.equal(hasTrailingAnalyte(" (cao) Creatinine máu"), true);
    assert.equal(hasTrailingAnalyte(" HbA1c"), true);
  });

  it("không báo nhầm khi chất khác có số riêng hoặc không phải chất xét nghiệm khác", () => {
    assert.equal(hasTrailingAnalyte(" kali: 4,2"), false);
    assert.equal(hasTrailingAnalyte(" (đói)"), false);
    assert.equal(hasTrailingAnalyte(" mmol/L"), false);
    assert.equal(hasTrailingAnalyte(""), false);
  });
});

describe("isValidGlucoseGap", () => {
  it("chấp nhận khoảng chen toàn từ đã biết sau số cũ đã che", () => {
    const before = `Glucose cũ ${MARK_TOKEN}, hôm nay đói: `;
    const mark = before.lastIndexOf(OLD_MARK);
    assert.equal(isValidGlucoseGap("", before, mark), true);
  });

  it("từ chối khoảng chen có chất xét nghiệm khác hoặc chữ lạ", () => {
    const before = `Glucose cũ ${MARK_TOKEN}, Cholesterol: `;
    const mark = before.lastIndexOf(OLD_MARK);
    assert.equal(isValidGlucoseGap("", before, mark), false);
  });

  it("từ chối buổi trần mơ hồ khi ngữ cảnh trước có ngày cũ, nhưng nhận khi có nay", () => {
    const ambig = `Glucose ${MARK_TOKEN}, buổi sáng: `;
    assert.equal(isValidGlucoseGap("Hôm qua ", ambig, ambig.lastIndexOf(OLD_MARK)), false);

    const clear = `Glucose ${MARK_TOKEN}, sáng nay: `;
    assert.equal(isValidGlucoseGap("Hôm qua ", clear, clear.lastIndexOf(OLD_MARK)), true);
  });

  it("từ chối khi số cũ ghi sau ăn còn khoảng chen ghi trước ăn", () => {
    const before = `Glucose sau ăn ${MARK_TOKEN}, trước ăn: `;
    assert.equal(isValidGlucoseGap("", before, before.lastIndexOf(OLD_MARK)), false);
  });

  it("xét đúng luật mơ hồ khi không có số cũ bị che (mark = -1)", () => {
    assert.equal(isValidGlucoseGap("Hôm qua ", "Glucose buổi sáng: ", -1), false);
    assert.equal(isValidGlucoseGap("", "Glucose đói: ", -1), true);
  });
});

describe("parsePhieuGlucose", () => {
  it("đọc đường huyết mmol/L khi đói và mg/dL sau ăn giữ nguyên đơn vị gốc", () => {
    const fasting = parsePhieuGlucose(
      [{ text: "Đường huyết (khi đói): 5,8 mmol/L", source: "viết tay" }],
      passGuard,
    );
    assert.deepEqual(fasting, {
      glucose: { value: "5,8", unit: "mmol/L", context: "khi đói", isPostprandial: false },
      glucoseExtra: [],
    });

    // Lưu ý: khi chỉ có một giá trị sau ăn không ngoặc, context rút gọn về "sau ăn" (không giữ "2h").
    const post = parsePhieuGlucose(
      [{ text: "Glucose sau ăn 2h: 142 mg/dL", source: "viết tay" }],
      passGuard,
    );
    assert.deepEqual(post, {
      glucose: { value: "142", unit: "mg/dL", context: "sau ăn", isPostprandial: true },
      glucoseExtra: [],
    });
  });

  it("đọc cả giá trị đói và giá trị sau ăn phụ trên cùng một dòng", () => {
    const res = parsePhieuGlucose(
      [{ text: "Đường huyết đói: 6,1 mmol/L, sau ăn 2h: 8,9 mmol/L", source: "viết tay" }],
      passGuard,
    );
    assert.deepEqual(res, {
      glucose: { value: "6,1", unit: "mmol/L", context: "đói", isPostprandial: false },
      glucoseExtra: [{ label: "sau ăn 2h", value: "8,9", unit: "mmol/L" }],
    });
  });

  it("bỏ qua khoảng chuẩn tham chiếu và số đứng ngay trước tên chất khác", () => {
    assert.deepEqual(
      parsePhieuGlucose([{ text: "Glucose: 3.9 - 6.4 mmol/L (tham chiếu)", source: "viết tay" }], passGuard),
      { glucose: null, glucoseExtra: [] },
    );
    assert.deepEqual(
      parsePhieuGlucose([{ text: "Glucose: 4,1 mmol/L kali", source: "viết tay" }], passGuard),
      { glucose: null, glucoseExtra: [] },
    );
  });

  it("bỏ qua số cũ đã che và lấy số mới hợp lệ đứng sau", () => {
    const res = parsePhieuGlucose(
      [{ text: `Glucose hôm qua ${MARK_TOKEN} mmol/L, hôm nay đói 6,2 mmol/L`, source: "viết tay" }],
      passGuard,
    );
    assert.deepEqual(res, {
      glucose: { value: "6,2", unit: "mmol/L", context: "đói", isPostprandial: false },
      glucoseExtra: [],
    });
  });
});

describe("PI_PAIR_RE, PR_PAIR_RE và piValue", () => {
  it("khớp cặp PI giữ đủ chữ số thập phân và ghi chú trong ngoặc", () => {
    const m1 = "PI Trái: 3,450 / Phải: 4,125".match(PI_PAIR_RE);
    assert.ok(m1);
    assert.equal(m1[1], "3,450");
    assert.equal(m1[3], "4,125");

    const m2 = "PI T 2.85 (thấp) | PI P 3.90 (lần trước)".match(PI_PAIR_RE);
    assert.ok(m2);
    assert.equal(m2[1], "2.85");
    assert.equal(m2[2], "thấp");
    assert.equal(m2[3], "3.90");
    assert.equal(m2[4], "lần trước");
  });

  it("khớp cặp PR với số, (trống), thẻ chưa chắc và bỏ qua khoảng a-b", () => {
    const m1 = "PR Trái: 72 / Phải: 76".match(PR_PAIR_RE);
    assert.ok(m1);
    assert.equal(m1[1], "72");
    assert.equal(m1[3], "76");

    const m2 = "PR T: (trống) ; PR P: [78?]".match(PR_PAIR_RE);
    assert.ok(m2);
    assert.equal(m2[1], "(trống)");
    assert.equal(m2[3], "[78?]");

    const mRange = "PR T: 60-80 / P: 74".match(PR_PAIR_RE);
    assert.equal(mRange, null);
  });

  it("piValue giữ số kèm nhận xét hoặc đích có số riêng, loại số cũ/đích trần và giá trị ngoặc", () => {
    assert.equal(piValue("3,450"), "3,450");
    assert.equal(piValue("2,85", "thấp"), "2,85");
    assert.equal(piValue("3,45", "đích 4,0"), "3,45");
    assert.equal(piValue("3,90", "lần trước"), "");
    assert.equal(piValue("4,00", "đích"), "");
    assert.equal(piValue("(đích 4,0)"), "");
    assert.equal(piValue("(3,45)"), "");
    assert.equal(piValue("(trống)"), "(trống)");
  });
});
