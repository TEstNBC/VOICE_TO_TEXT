// T35 sửa sau soát lần 3: không câu nào bản main chặn mà nay lọt. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";

const check = (texts, expected) => {
  for (const text of texts) assert.equal(containsUnauthorisedDiagnosisOrRx(text), expected, text);
};

describe("T35 sửa sau soát lần 3", () => {
  test("tự khai kèm ý dùng liều mới hoặc liều dính gạch thì chặn", () => {
    check([
      "đang uống 1 viên amlodipin-10mg mỗi ngày",
      "đang uống 1 viên coversyl-5mg",
      "đang uống amlodipin sẽ uống 10 mg",
      "đang uống amlodipin nâng lên uống 10 mg",
      "đang dùng amlodipin đề nghị uống 10 mg",
      "đang uống metformin lên liều uống 1000 mg",
      "tự mua không hiệu quả yêu cầu uống 500 mg",
    ], true);
  });

  test("không còn miễn đồ uống sau 'nên uống', thuốc nước vẫn chặn", () => {
    check([
      "nên uống 200 ml nước lactulose",
      "nên uống 100 ml sữa phosphalugel",
      "nên uống 300 ml nước, thuốc ho ngày 2 thìa",
      "nên uống 300 ml nước ép",
      "nên uống 200 ml sữa",
      "nên uống 5 ml siro ho",
    ], true);
  });

  test("lời tự khai liều trần và lời khuyên sinh hoạt không bị chặn", () => {
    check(["bệnh nhân khai đang uống 2 viên", "uống 500ml trà gừng", "tập thở 10 phút"], false);
  });
});

// Kết quả của containsUnauthorisedDiagnosisOrRx ở origin/main (chạy không kèm nguồn): mọi câu dưới đây đều là true
const BLOCKED_BY_MAIN = [
  "chẩn đoán viêm phổi",
  "kết luận: tăng huyết áp",
  "theo dõi: suy tim",
  "nghi ngờ viêm gan",
  "nghi nhiều đến lao",
  "khả năng cao mắc gout",
  "kê đơn thuốc hạ áp",
  "phác đồ điều trị mới",
  "đề xuất dùng thuốc",
  "nên uống thuốc hạ áp",
  "cần tiêm thuốc",
  "hướng điều trị tiếp theo",
  "bệnh nhân bị tiểu đường",
  "có thể là thiếu máu",
  "uống amlodipin 5 mg",
  "dùng 2 viên mỗi ngày",
  "ngày uống 2 viên",
  "kê 10 viên",
  "cho uống 2 viên",
  "cho amlodipin 5 mg",
  "truyền 500 ml",
  "uống 1 viên 2 lần/ngày",
  "tiền sử uống 2 viên/ngày",
  "tiêm 10 iu",
  "nên uống 300 ml nước ép",
  "nên uống 200 ml sữa",
];

describe("đối chiếu main", () => {
  test("câu main chặn thì bản mới cũng phải chặn", () => {
    check(BLOCKED_BY_MAIN, true);
  });
});
