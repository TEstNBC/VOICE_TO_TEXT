import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isMonitoringOnly } from "../lib/merge/monitoring-only.js";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";

describe("T60 - bộ lọc cho qua câu theo dõi chỉ số có kèm tần suất", () => {
  it("cho phép câu theo dõi chỉ số kèm đúng 1 cụm tần suất/thời gian cố định ở cuối", () => {
    const allowed = [
      "Theo dõi huyết áp hàng ngày",
      "Theo dõi huyết áp hằng ngày",
      "Theo dõi huyết áp mỗi ngày",
      "Theo dõi huyết áp mỗi sáng",
      "Theo dõi huyết áp mỗi trưa",
      "Theo dõi huyết áp mỗi chiều",
      "Theo dõi huyết áp mỗi tối",
      "Theo dõi huyết áp hàng tuần",
      "Theo dõi huyết áp mỗi tuần",
      "Theo dõi huyết áp tại nhà",
      "Kiểm tra đường huyết 2 lần/ngày",
      "Kiểm tra đường huyết 2 lần mỗi ngày",
      "Đo lại đường huyết sau 1 tuần",
      "Đo lại huyết áp sau 2 tháng",
      "Theo dõi nhịp tim mỗi 4 giờ",
      "Đo lại đường huyết trước ăn",
      "Kiểm tra đường huyết sau ăn",
      "Theo dõi huyết áp và nhịp tim hàng ngày.",
      "- Theo dõi huyết áp, đường huyết tại nhà;",
    ];

    for (const sentence of allowed) {
      assert.equal(isMonitoringOnly(sentence), true, `isMonitoringOnly phải cho qua: ${sentence}`);
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        false,
        `containsUnauthorisedDiagnosisOrRx phải cho qua: ${sentence}`,
      );
    }
  });

  it("vẫn chặn câu có tên bệnh, thuốc, liều hoặc động từ dùng thuốc", () => {
    const blocked = [
      "theo dõi tăng huyết áp hàng ngày",
      "theo dõi huyết áp, uống amlodipin 5mg hàng ngày",
      "theo dõi huyết áp sau uống thuốc",
      "kiểm tra đường huyết 2 lần/ngày, tiêm insulin 10 UI",
      "theo dõi huyết áp 2 viên/ngày",
    ];

    for (const sentence of blocked) {
      assert.equal(isMonitoringOnly(sentence), false, `isMonitoringOnly phải từ chối: ${sentence}`);
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        true,
        `containsUnauthorisedDiagnosisOrRx phải chặn: ${sentence}`,
      );
    }
  });

  it("vẫn chặn hai câu ghép mà một câu có thuốc", () => {
    const compoundBlocked = [
      "Theo dõi huyết áp hàng ngày. Uống amlodipin 5mg mỗi sáng.",
      "Theo dõi huyết áp hàng ngày; tiêm insulin 10 UI.",
      "Đo lại đường huyết sau 1 tuần, sau đó uống metformin 500mg.",
    ];

    for (const sentence of compoundBlocked) {
      assert.equal(isMonitoringOnly(sentence), false, `isMonitoringOnly phải từ chối: ${sentence}`);
      assert.equal(
        containsUnauthorisedDiagnosisOrRx(sentence),
        true,
        `containsUnauthorisedDiagnosisOrRx phải chặn: ${sentence}`,
      );
    }
  });

  it("không nới thành chữ bất kỳ, không nhận quá 2 chữ số, sai đơn vị hoặc 2 cụm thời gian", () => {
    const rejectedByMonitoringOnly = [
      "kiểm tra đường huyết 2 lần/ngày, tiêm insulin",
      "theo dõi huyết áp kèm chóng mặt",
      "theo dõi huyết áp khi đi bộ",
      "đo lại đường huyết sau 100 tuần",
      "theo dõi huyết áp 100 lần/ngày",
      "theo dõi huyết áp 3 lần/năm",
      "theo dõi huyết áp hàng ngày tại nhà",
      "kiểm tra đường huyết 2 lần/ngày sau ăn",
    ];

    for (const sentence of rejectedByMonitoringOnly) {
      assert.equal(isMonitoringOnly(sentence), false, `isMonitoringOnly phải từ chối: ${sentence}`);
    }

    // Các câu mở đầu bằng "theo dõi ..." khi không được miễn phải bị bộ lọc thật chặn
    assert.equal(containsUnauthorisedDiagnosisOrRx("theo dõi huyết áp kèm chóng mặt"), true);
    assert.equal(containsUnauthorisedDiagnosisOrRx("theo dõi huyết áp 100 lần/ngày"), true);
    assert.equal(containsUnauthorisedDiagnosisOrRx("theo dõi huyết áp hàng ngày tại nhà"), true);
  });

  it("regex xử lý nhanh với chuỗi dài không gây backtracking chậm", () => {
    const longText = `${"theo dõi huyết áp, nhịp tim, ".repeat(500)}uống thuốc`;
    const start = performance.now();
    const result = isMonitoringOnly(longText);
    const elapsedMs = performance.now() - start;

    assert.equal(result, false);
    assert.ok(elapsedMs < 50, `Regex chạy quá chậm (${elapsedMs.toFixed(2)}ms)`);
  });
});
