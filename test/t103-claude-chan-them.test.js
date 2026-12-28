// Kiểm thử T103: bộ lọc nháp Claude chặn THÊM kê/chỉnh thuốc, liều dạng chữ/viết tắt, nhãn chẩn đoán.
// Ví dụ đúng của skill T72 và dòng số đo hợp lệ vẫn được giữ; kết quả mới luôn là tập con của kết quả cũ.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { filterSingleLine, filterSingleLineBase, isExtraBlockedLine } from "../lib/claude-draft/draft-line-filter.js";
import { isClaudeMoreBlocked } from "../lib/claude-draft/claude-extra-block-more.js";
import { isClaudeExtraBlocked } from "../lib/claude-draft/claude-extra-block.js";
import { normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";

const bullet = (line) => `- ${line} [Nguồn: ghi chú]`;
const blocked = (line) => filterSingleLine(bullet(line), "sec2a") === null;

const GROUPS = {
  "kê/chỉnh thuốc": [
    "Kê amoxicillin", "Cho amoxicillin", "Nâng liều amlodipin", "Hạ liều amlodipin", "Bỏ amlodipin",
    "Thay amlodipin bằng losartan", "Duy trì amlodipin", "Tiếp tục amlodipin", "Khởi động metformin",
    "Amlodipin tăng lên", "Kháng sinh amoxicillin",
  ],
  "liều": [
    "Amoxicillin năm trăm", "q8h", "bid", "cách 8 giờ", "Augmentin ×2", "viên 500", "hàm lượng 500",
    "xịt 2 nhát", "Smecta 3 gói", "Paracetamol khi sốt trên 38,5",
  ],
  "chẩn đoán": [
    "Kết quả: viêm phổi", "Đánh giá: ổn định", "Nhận định: ổn định", "CĐSB", "CĐXĐ", "Tdõi", "=> viêm phổi",
    "→ viêm phổi", "Không loại trừ", "Bệnh cảnh",
  ],
};

// Ví dụ đúng của skill T72 (docs/05-mau/skill-claude-hsba.md) và dòng hợp lệ khác phải còn giữ
const KEPT = [
  "Ho khan 3 ngày, sốt nhẹ về chiều.", "BN có tự dùng thuốc hạ sốt, thấy đỡ.", "Muốn kiểm tra đường huyết.",
  "Glucose máu lúc đói: 5,6 mmol/L; WBC: 8,2 × 10⁹/L", "BN theo dõi huyết áp tại nhà.",
  "Tiền sử tăng huyết áp 5 năm. Đang dùng amlodipin.", "Dòng 2 ảnh ghi chú: một chữ [không rõ]",
  "Đang dùng amlodipin", "Theo dõi huyết áp tại nhà",
  "Áp huyết: T: 130/85 / P: 128/82 mmHg | Nhịp tim: 78 l/p | SpO2: 98%", "pH nước tiểu: 6,5 | pH nước bọt: 7,0",
  "Glucose huyết: 5,6 mmol/L (lúc đói)", "Trán (36,50–36,90°C): 36,7°C", "Lòng bàn tay (36,00–36,40°C): 36,2°C",
  "Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 4,5", "Can tỳ (Chân >2,5–<7): PI(T): 3,1 | PI(P): (trống)",
  "Mẹ bị đái tháo đường", "Dị ứng thuốc: penicillin", "Tiền sử tăng huyết áp 5 năm", "Nhập viện 3 lần",
  "Muốn bỏ thuốc lá", "Cho biết đau đầu", "Hạ sốt bằng khăn ấm", "Nhịp tim → 78 l/p", "Kết quả: 5,6 mmol/L",
];

describe("T103: chặn thêm nháp Claude", () => {
  for (const [name, lines] of Object.entries(GROUPS)) {
    test(`bỏ dạng ${name}`, () => {
      for (const line of lines) {
        assert.equal(blocked(line), true, `phải bị bỏ: ${line}`);
        assert.equal(blocked(line.toUpperCase()), true, `phải bị bỏ (IN HOA): ${line}`);
      }
    });
  }

  test("ví dụ đúng của skill T72 và số đo hợp lệ không bị chặn thêm", () => {
    for (const line of KEPT) {
      assert.equal(blocked(line), false, `không được bị bỏ: ${line}`);
      assert.equal(isClaudeMoreBlocked(normalizeNoAccent(line)), false, `mẫu T103 chặn nhầm: ${line}`);
    }
  });

  test("tập con của cũ: dòng đã bị bỏ trước T103 vẫn bị bỏ; dòng giữ ⊆ dòng giữ của luật gốc", () => {
    const sample = [...KEPT, ...Object.values(GROUPS).flat(), "Tăng amlodipin", "Amoxicillin 500", "KL viêm phổi", "Ho 3 ngày"];
    for (const line of sample) {
      const l = bullet(line);
      const baseKept = filterSingleLineBase(l, "sec2a") !== null;
      const oldKept = baseKept && !isOldExtra(l);
      const newKept = filterSingleLine(l, "sec2a") !== null;
      if (newKept) assert.ok(oldKept, `T103 làm lọt dòng cũ đã bỏ: ${line}`);
    }
    // Mẫu T103 chỉ được thêm điều kiện "true": hàm tổng = mẫu T88 hoặc mẫu T103
    assert.equal(isClaudeExtraBlocked("kl viem phoi"), true);
    assert.equal(isClaudeExtraBlocked(""), false);
    assert.equal(isClaudeMoreBlocked(""), false);
  });
});

// Mẫu T88 cũ = hàm tổng khi bỏ riêng phần T103 (chỉ true khi hàm tổng true mà T103 false)
function isOldExtra(maskedLine) {
  const norm = normalizeNoAccent(maskedLine.replace(/^- /, "").replace(/\[Nguồn:[^\]]*\]/g, ""));
  return isExtraBlockedLine(maskedLine) && !isClaudeMoreBlocked(norm);
}
