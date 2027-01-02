// Kiểm thử trực tiếp hằng số, regex và hàm detectSubBucket trong lib/word-export/viet-y-draft-parser-helpers.js.
// Chỉ dùng dữ liệu giả; không sửa code sản phẩm.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  GENERIC_MARKER_RE,
  MAJOR_SECTION_RULES,
  PI_MATCHERS,
  SKIP_LINE_PATTERNS,
  SKIP_YBS_RE,
  SUB_BUCKET_RULES,
  TEMP_MATCHERS,
  TEMP_REFERENCE_RE,
  UNCERTAIN_CELL_RE,
  detectSubBucket,
} from "../lib/word-export/viet-y-draft-parser-helpers.js";

const findMajorBucket = (line) => MAJOR_SECTION_RULES.find(([, re]) => re.test(line))?.[0] ?? null;

describe("MAJOR_SECTION_RULES", () => {
  test("nhận diện đúng mục chính 1/..6/ và PHỤ LỤC A/B", () => {
    assert.equal(findMajorBucket("1/ Thông tin hành chính"), "sec1");
    assert.equal(findMajorBucket("# 2/ Bệnh sử"), "sec2a");
    assert.equal(findMajorBucket("- 3/ Kết quả cận lâm sàng"), "sec3Notes");
    assert.equal(findMajorBucket("• 4/ Các chuẩn đo"), "sec4a");
    assert.equal(findMajorBucket("* 5/ Lục bộ mạch"), "sec5");
    assert.equal(findMajorBucket("6/ Ghi chú tổng hợp"), "sec6");
    assert.equal(findMajorBucket("PHỤ LỤC A - Danh sách chữ chưa rõ"), "skip");
    assert.equal(findMajorBucket("- phụ lục b"), "skip");
  });

  test("không khớp dòng nội dung thường hoặc phụ lục ngoài A/B", () => {
    assert.equal(findMajorBucket("Đau đầu âm ỉ 3 ngày"), null);
    assert.equal(findMajorBucket("7/ Mục mở rộng"), null);
    assert.equal(findMajorBucket("PHỤ LỤC C"), null);
  });
});

describe("SUB_BUCKET_RULES và detectSubBucket", () => {
  test("phân loại đúng các tiểu mục trong nhóm sec2", () => {
    assert.equal(SUB_BUCKET_RULES.sec2.length, 3);
    assert.equal(detectSubBucket("(a) Lý do khám", "sec2a"), "sec2a");
    assert.equal(detectSubBucket("Nguyên nhân đến khám: đau lưng", "sec2b"), "sec2a");
    assert.equal(detectSubBucket("- 2b Ưu tiên khám", "sec2a"), "sec2b");
    assert.equal(detectSubBucket("Quý BN quan tâm: ngủ kém", "sec2a"), "sec2b");
    assert.equal(detectSubBucket("• (c) Bảng Stick triệu chứng", "sec2a"), "sec2c");
    assert.equal(detectSubBucket("Bảng Stick", "sec2b"), "sec2c");
  });

  test("phân loại đúng các tiểu mục trong nhóm sec4", () => {
    assert.equal(SUB_BUCKET_RULES.sec4.length, 6);
    assert.equal(detectSubBucket("(a) Áp huyết hai tay", "sec4a"), "sec4a");
    assert.equal(detectSubBucket("Chuẩn I: Huyết áp", "sec4b"), "sec4a");
    assert.equal(detectSubBucket("4b pH nước tiểu", "sec4a"), "sec4b");
    assert.equal(detectSubBucket("Chuẩn II - đo pH", "sec4a"), "sec4b");
    assert.equal(detectSubBucket("(c) Glucose mao mạch", "sec4a"), "sec4c");
    assert.equal(detectSubBucket("- Bảng Nhiệt lưu 3 vùng", "sec4a"), "sec4dLines");
    assert.equal(detectSubBucket("Chuẩn IV - Lưu lượng thẩm thấu", "sec4a"), "sec4eLines");
    assert.equal(detectSubBucket("(f) HCH và Tiền sử", "sec4a"), "sec4fg");
    assert.equal(detectSubBucket("4g Tiêm vaccin", "sec4eLines"), "sec4fg");
    assert.equal(detectSubBucket("Tiền sử bệnh", "sec4a"), "sec4fg");
  });

  test("trả null khi ngoài nhóm sec2/sec4 hoặc dòng không phải tiêu đề tiểu mục", () => {
    assert.equal(detectSubBucket("(a) Áp huyết", "sec1"), null);
    assert.equal(detectSubBucket("(b) Đề nghị", "sec5"), null);
    assert.equal(detectSubBucket("Huyết áp tay trái 120/80", "sec2a"), null);
    assert.equal(detectSubBucket("Bệnh nhân ngủ ít", "sec4a"), null);
  });
});

describe("SKIP_YBS_RE và SKIP_LINE_PATTERNS", () => {
  test("SKIP_YBS_RE khớp dòng chừa chỗ YBS do code sinh và không khớp dòng có nội dung thật", () => {
    assert.equal(SKIP_YBS_RE.test("- YBS kết luận: [BS điền]"), true);
    assert.equal(SKIP_YBS_RE.test("• YBS nhận định = [BS điền khi thăm khám]"), true);
    // T126d: ngoặc có chữ khác danh sách giữ chỗ mẫu phải được giữ lại
    assert.equal(SKIP_YBS_RE.test("- YBS kết luận: [BS tự điền]"), false);
    assert.equal(SKIP_YBS_RE.test("• YBS nhận định = [BS ghi sau]"), false);
    assert.equal(SKIP_YBS_RE.test("- YBS kết luận: [BS điền: theo dõi huyết áp]"), false);
    assert.equal(SKIP_YBS_RE.test("- YBS kết luận: mạch trầm nhược"), false);
  });

  test("mỗi mẫu trong SKIP_LINE_PATTERNS đều có ca khớp và ca không khớp", () => {
    assert.equal(SKIP_LINE_PATTERNS.sec3Notes.test("Glucose tăng nhẹ [Nguồn: xét nghiệm]"), true);
    assert.equal(SKIP_LINE_PATTERNS.sec3Notes.test("Ghi chú bác sĩ [Nguồn: ghi âm]"), false);

    for (const key of ["sec4a", "sec4b", "sec4c"]) {
      assert.equal(SKIP_LINE_PATTERNS[key].test("YBS kết luận: [BS điền]"), true);
      assert.equal(SKIP_LINE_PATTERNS[key].test("pH nước tiểu 6.5"), false);
    }

    assert.equal(SKIP_LINE_PATTERNS.sec5.test("- Bảng Lục bộ mạch: [BS điền]"), true);
    assert.equal(SKIP_LINE_PATTERNS.sec5.test("- Bảng Lục bộ mạch: [BS tự điền]"), false);
    assert.equal(SKIP_LINE_PATTERNS.sec5.test("Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): thốn trái phù [BS điền]"), false);
    assert.equal(SKIP_LINE_PATTERNS.sec5.test("Bảng Lục bộ mạch: Thốn trái trầm"), false);

    assert.equal(SKIP_LINE_PATTERNS.sec6.test("- (1) – (10) ghi chú: [BS điền]"), true);
    assert.equal(SKIP_LINE_PATTERNS.sec6.test("(1)–(10) Định hướng & chỉ định điều trị: [BS điền: tập thở mỗi sáng]"), false);
    assert.equal(SKIP_LINE_PATTERNS.sec6.test("Mục 7/ - 12/ do bác sĩ điền sau"), true);
    assert.equal(SKIP_LINE_PATTERNS.sec6.test("(1) Theo dõi thêm tại nhà"), false);
  });
});

describe("TEMP_REFERENCE_RE và TEMP_MATCHERS", () => {
  test("TEMP_REFERENCE_RE tách riêng dòng tham chiếu nhiệt", () => {
    assert.equal(TEMP_REFERENCE_RE.test("• Tham chiếu: 36,5 - 37,0"), true);
    assert.equal(TEMP_REFERENCE_RE.test("Tham chiếu ghi trong nguồn: 36.2"), true);
    assert.equal(TEMP_REFERENCE_RE.test("Đầu (đo trán): 36,6"), false);
  });

  test("TEMP_MATCHERS khớp đúng 3 vùng đầu, bàn tay, bàn chân và không khớp sai vùng", () => {
    assert.equal(TEMP_MATCHERS.head.test("Đầu (đo trán): 36,6"), true);
    assert.equal(TEMP_MATCHERS.head.test("- Đầu: 36,7"), true);
    assert.equal(TEMP_MATCHERS.head.test("Bàn tay phải: 36,2"), false);

    assert.equal(TEMP_MATCHERS.palm.test("Bàn tay phải: 36,2"), true);
    assert.equal(TEMP_MATCHERS.palm.test("Tay phải: 36,1"), true);
    assert.equal(TEMP_MATCHERS.palm.test("Bàn chân phải: 35,8"), false);

    assert.equal(TEMP_MATCHERS.sole.test("Bàn chân: 35,9"), true);
    assert.equal(TEMP_MATCHERS.sole.test("Chân trái: 35,7"), true);
    assert.equal(TEMP_MATCHERS.sole.test("Đầu (đo trán): 36,6"), false);
  });
});

describe("PI_MATCHERS", () => {
  test("mỗi kinh mạch có ít nhất một ca khớp và một ca không khớp", () => {
    const cases = [
      ["phoi", "Phổi (Phế): 2,1", "Bàn tay: 36,2"],
      ["tambao", "Tâm bào: 1,8", "Cơ tim: 1,9"],
      ["daitrang", "Đ. tràng: 2,0", "Dạ dày: 2,4"],
      ["cotim", "Cơ tim: 1,9", "Tâm bào: 1,8"],
      ["canty", "Can - Tỳ: 2,5", "Thận: 1,7"],
      ["daday", "Dạ dày: 2,2", "Đại tràng: 2,0"],
      ["than", "Thận: 1,6", "Phổi: 2,1"],
      ["mat", "Mật (Đởm): 2,3", "Mật độ xương: bình thường"],
    ];

    // Cách gọi tên khác của cùng một kinh (chỉ tên riêng, không kèm ngoặc)
    for (const [key, name] of [["phoi", "Phế: 2,1"], ["mat", "Mật: 2,3"], ["mat", "Đởm: 2,3"]]) {
      assert.equal(PI_MATCHERS[key].test(name), true, `${key} phải khớp "${name}"`);
    }

    for (const [key, shouldMatch, shouldNotMatch] of cases) {
      assert.equal(PI_MATCHERS[key].test(shouldMatch), true, `${key} phải khớp "${shouldMatch}"`);
      assert.equal(PI_MATCHERS[key].test(shouldNotMatch), false, `${key} không được khớp "${shouldNotMatch}"`);
    }
  });
});

describe("UNCERTAIN_CELL_RE và GENERIC_MARKER_RE", () => {
  test("UNCERTAIN_CELL_RE nhận diện ô chứa dấu ? hoặc 'không rõ' trong ngoặc vuông", () => {
    assert.equal(UNCERTAIN_CELL_RE.test("[36,5?]"), true);
    assert.equal(UNCERTAIN_CELL_RE.test("giá trị [chữ không rõ]"), true);
    assert.equal(UNCERTAIN_CELL_RE.test("[trống]"), false);
    assert.equal(UNCERTAIN_CELL_RE.test("36,5"), false);
  });

  test("GENERIC_MARKER_RE chỉ khớp nhãn chung chung, không khớp thẻ có chữ cụ thể", () => {
    assert.equal(GENERIC_MARKER_RE.test("[?]"), true);
    assert.equal(GENERIC_MARKER_RE.test("[ không rõ ]"), true);
    assert.equal(GENERIC_MARKER_RE.test("[chữ không rõ]"), true);
    assert.equal(GENERIC_MARKER_RE.test("[36,5?]"), false);
    assert.equal(GENERIC_MARKER_RE.test("không rõ"), false);
  });
});
