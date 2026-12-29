// Test bổ sung cho listHiddenLines và logic isPartlyHidden trong lib/word-preview/measure-rows.js
// Chỉ dùng dữ liệu giả (mã ca CA-002...), không tên bệnh nhân.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { NO_PI_LINE, listHiddenLines } from "../lib/word-preview/measure-rows.js";

// Dựng nhanh bản nháp tối thiểu có ô 4d và 4e
function makeDraft({ sec4d = [], sec4e = [] }) {
  return [
    "1/ THÔNG TIN HÀNH CHÍNH",
    "Mã ca: CA-002",
    "4/ TỔNG HỢP CHỈ SỐ",
    "(d) Nhiệt lưu",
    ...sec4d,
    "(e) Lưu lượng thẩm thấu (Bảng PI 8 kinh)",
    ...sec4e,
  ].join("\n");
}

describe("measure-rows: listHiddenLines và đối chiếu nhãn/vùng theo đúng key", () => {
  test("trả mảng rỗng khi bản nháp thiếu ô 4d hoặc 4e", () => {
    assert.deepEqual(listHiddenLines("1/ THÔNG TIN HÀNH CHÍNH\nMã ca: CA-002", "sec4d"), []);
    assert.deepEqual(listHiddenLines("", "sec4e"), []);
  });

  test("khớp đúng nhãn/tiền tố của từng hàng nhiệt (head, palm, sole) và kinh PI không ở vị trí đầu", () => {
    const draft = makeDraft({
      sec4d: [
        // Dùng nhãn từ ZONES ("Đầu") và tiền tố từ TABLES ("36,50–36,90°C") cho head
        "  Đầu (đo tại trán) (36,50–36,90°C): 36,7°C",
        // Dùng nhãn từ ZONES ("Phải") và tiền tố từ TABLES ("36,00–36,40°C") cho palm (không ở index 0)
        "  Lòng bàn tay Phải (36,00–36,40°C): 36,2°C",
        "  Lòng bàn chân (35,70–36,00°C): 35,8°C",
      ],
      sec4e: [
        // Kinh thứ 2 (tambao) dùng cả tiền tố TABLES (Tay >3,5–<9) lẫn nhãn ZONES (N.giữa)
        "  Tâm bào (N.giữa) (Tay >3,5–<9): 4,8 | 5,1",
        "  Thận (N.giữa) (Chân >2,5–<7): 3,4 | 3,6",
      ],
    });

    assert.deepEqual(listHiddenLines(draft, "sec4d"), []);
    assert.deepEqual(listHiddenLines(draft, "sec4e"), []);
  });

  test("isPartlyHidden bắt dòng thiếu dấu cắt, nhãn đầu dòng có từ lạ và cho qua nhãn đúng", () => {
    const draft = makeDraft({
      sec4d: [
        // Không có dấu cắt (: = |) nhưng toàn từ thuộc nhãn -> chỉ bắt được nhờ nhánh cut < 0
        "Trán.",
        // Có dấu cắt nhưng phần nhãn trước dấu cắt chứa từ lạ
        "Ghi chú Lòng bàn tay: 36,2°C",
        // Nhãn đúng và giá trị khớp đầy đủ -> không bị coi là ẩn
        "  Lòng bàn chân (35,70–36,00°C): 35,8°C",
      ],
    });

    assert.deepEqual(listHiddenLines(draft, "sec4d"), [
      "Trán.",
      "Ghi chú Lòng bàn tay: 36,2°C",
    ]);
  });

  test("isPartlyHidden tiêu thụ từ đã hiển thị theo số lần xuất hiện, bỏ qua từ cột và 'trống', bắt từ lạ", () => {
    const draft = makeDraft({
      sec4d: [
        // Không có dấu ':' nên cột thứ 3 sau '|' không vào note; 'trống' được bỏ qua, 'lạ' bị bắt
        "  Trán | 36,7°C | trống",
        "  Lòng bàn tay | 36,2°C | lạ",
      ],
      sec4e: [
        // Chứa từ cột (PI, PR, T, P, Sóng) không nằm trong giá trị ô -> vẫn coi là hiển thị đủ
        "  Phổi (Tay >3,5–<9): PI(T)=5,2 | PI(P)=5,4 | PR(T)=72 | PR(P)=74 | Sóng: đều",
        // Giá trị 4,8 lặp ở cột thừa thứ 6 (bảng PI chỉ có 5 cột) -> phải splice(at, 1) khi at === 0 mới bắt được
        "  Tâm bào (Tay >3,5–<9): 4,8 | 5,1 | 70 | 72 | đều | 4,8",
      ],
    });

    assert.deepEqual(listHiddenLines(draft, "sec4d"), ["Lòng bàn tay | 36,2°C | lạ"]);
    assert.deepEqual(listHiddenLines(draft, "sec4e"), [
      "Tâm bào (Tay >3,5–<9): 4,8 | 5,1 | 70 | 72 | đều | 4,8",
    ]);
  });

  test("listHiddenLines kiểm đủ các nhánh lọc: dòng rỗng, đã hiển thị, tham chiếu, NO_PI và trùng/không chiếm hàng", () => {
    const draft = makeDraft({
      sec4d: [
        "   ",
        "  Trán (36,50–36,90°C): 36,7°C",
        // Trùng hàng head đã thấy trước đó -> keys.length === 0 nên vẫn báo ẩn
        "  Trán (36,50–36,90°C): 36,8°C",
        // Không chiếm hàng nào dù toàn từ nằm trong từ điển nhãn + 'trống' -> cần keys.length > 0
        "Nhiệt độ: trống",
        // Dòng tham chiếu thuộc tempReferenceLines -> bỏ qua, không báo ẩn
        "  Tham chiếu: 36,50–36,90°C",
      ],
      sec4e: [
        "",
        NO_PI_LINE,
        "  Phổi (Tay >3,5–<9): 5,0 | 5,2",
        "Ghi chú tự do mục 4e ca CA-002",
      ],
    });

    assert.deepEqual(listHiddenLines(draft, "sec4d"), [
      "Trán (36,50–36,90°C): 36,8°C",
      "Nhiệt độ: trống",
    ]);
    assert.deepEqual(listHiddenLines(draft, "sec4e"), [
      "Ghi chú tự do mục 4e ca CA-002",
    ]);
  });
});
