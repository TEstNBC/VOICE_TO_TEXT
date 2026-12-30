// T154: chặn thêm cách viết y lệnh tách 3 dòng và thôi bỏ nhầm câu triệu chứng đứng cạnh. Dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isCommandFragment } from "../lib/claude-draft/command-fragment.js";
import { kept } from "./t150-helpers.js";

const KEYS = ["sec2a", "sec4fg", "sec2b"];
const SPLIT = ["Tăng huyết áp", "Đang dùng amlodipin"];
const SPLITS = [SPLIT, ["Tăng huyết áp đang dùng", "amlodipin"]];

// Dòng được cứu (dòng có amlodipin) phải bị bỏ, y lệnh đứng trước hoặc sau
function assertDropsRescued(orders) {
  for (const order of orders)
    for (const split of SPLITS)
      for (const lines of [[order, ...split], [...split, order]])
        for (const key of KEYS) {
          const drug = lines.findIndex((l) => l.includes("amlodipin"));
          assert.equal(kept(lines, key)[drug], false, `${key}: ${lines.join(" / ")}`);
        }
}

const V1 = [
  "Tạm thời ngưng", "Tạm thời dừng", "Từ tối nay ngưng", "Sáng mai ngưng", "Tối nay dừng", "Trước mổ ngưng",
  "Thuốc huyết áp: ngưng", "Thuốc hạ áp ngưng", "Khi chóng mặt thì ngưng", "Từ mai không dùng", "Dặn không dùng",
  "BS: không dùng", "Tạm thời ngưng 1 tuần", "Không dùng nữa", "Tuyệt đối không uống",
  "Ngưng từ tối nay đến khi tái khám", "D.C",
];
// Ngoại lệ "thở/tim/đã" chỉ còn tính khi đứng ngay sau động từ
const NOT_EXEMPT = ["Ngưng trước mổ tim", "Ngưng do tim chậm", "Ngưng vì khó thở", "Ngưng, đã giải thích"];
const STILL_BLOCKED = [
  "Ngưng", "Tự ngưng", "Tạm hoãn", "Hold", "Kê thêm", "Tiêm", "Không dùng", "Giảm còn nửa", "Giảm liều",
  "Amlodipin tự ngưng",
];

describe("T154 V1 — thêm cách viết y lệnh tách 3 dòng", () => {
  test("cách viết mới", () => assertDropsRescued(V1));
  test("ngoại lệ triệu chứng không còn quá rộng", () => assertDropsRescued(NOT_EXEMPT));
  test("các y lệnh cũ vẫn chặn", () => assertDropsRescued(STILL_BLOCKED));
  // Dòng này tự bị bộ lọc bỏ (nên không làm mốc cho dòng bên cạnh, như trước T154)
  test("'Giảm amlodipin' vẫn là y lệnh và bị bỏ", () => {
    assert.equal(isCommandFragment("Giảm amlodipin"), true);
    for (const key of KEYS) assert.equal(kept([...SPLIT, "Giảm amlodipin"], key)[2], false, key);
  });
});

const V2 = [
  "Giảm bạch cầu", "Giảm tiểu cầu", "Giảm Kali máu", "Giảm HDL", "Giảm ăn", "Giảm phản xạ gân xương",
  "Giảm cảm giác 2 chân", "Ngừng kinh", "Ngưng kinh 3 năm", "Dừng đau sau nghỉ", "Tiêu chảy tự ngưng",
  "Nôn tự dừng", "Cơn đau tự dừng", "Chảy máu tự cầm rồi ngừng",
];
const NARRATIVES = [
  "Ho đã ngưng", "Hút thuốc lá 10 năm, đã ngưng", "Không", "Ăn kiêng giảm liều", "Đau nhẹ thế thôi",
  "Đã ngưng 1 tuần", "Ngừng thở", "Ngừng tim", "Ngưng hút thuốc", "Ngưng rượu", "Hạ huyết áp",
];

describe("T154 V2 — câu triệu chứng, câu kể không làm mất câu được cứu", () => {
  test("giữ đủ cả ba dòng", () => {
    for (const line of [...V2, ...NARRATIVES])
      for (const key of KEYS) assert.deepEqual(kept([...SPLIT, line], key), [true, true, true], `${key}: ${line}`);
  });

  test("không phải mảnh y lệnh", () => {
    for (const line of [...V2, ...NARRATIVES]) assert.equal(isCommandFragment(line), false, line);
  });
});

describe("T154 — dòng rất dài", () => {
  test("isCommandFragment 60 000 ký tự dưới 50 ms", () => {
    const units = ["ngưng ", "a ", "a", "tự ngưng ", "khi ", "nên ", "1 ", "không dùng ", "dặn ", "d/", "giảm ", "đã ", "nếu a ", "tự ", "tối ", "bs "];
    for (const unit of units)
      for (const head of ["", "khi ", "ngưng ", "tự "]) {
        const line = `${head}${unit.repeat(Math.ceil(60000 / unit.length))}`.slice(0, 60000);
        // Lấy lần nhanh nhất để máy bận không làm test chập chờn
        let best = Infinity;
        for (let i = 0; i < 5 && best >= 50; i++) {
          const start = performance.now();
          isCommandFragment(line);
          best = Math.min(best, performance.now() - start);
        }
        assert.ok(best < 50, `${head}${unit}: ${Math.round(best)} ms`);
      }
  });
});
