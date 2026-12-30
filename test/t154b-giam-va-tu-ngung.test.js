// T154 vòng 2: "giảm" và "tự ngưng" mặc định là y lệnh, chỉ miễn triệu chứng/xét nghiệm đã biết. Dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isCommandFragment } from "../lib/claude-draft/command-fragment.js";
import { kept } from "./t150-helpers.js";

const KEYS = ["sec2a", "sec4fg", "sec2b"];
const SPLIT = ["Tăng huyết áp", "Đang dùng amlodipin"];
const SPLIT2 = ["Tăng huyết áp đang dùng", "amlodipin"];

const REDUCE = [
  "Giảm dần rồi ngưng hẳn", "Giảm dần", "Giảm dần, sau đó ngưng", "Giảm 2,5 mg", "Giảm 2.5mg", "Giảm 0,5 viên",
  "Giảm một viên", "Giảm hai viên", "Giảm 1 gói", "Giảm 1 ống", "Giảm 10 đơn vị", "Giảm 4 UI", "Giảm 2 lần/ngày",
  "Giảm 50%", "Giảm 50% liều", "Giảm một phần hai liều", "Giảm lượng thuốc", "Giảm số lượng thuốc",
  "Giảm cử thuốc", "Giảm cữ tối", "Giảm viên tối", "Giảm số viên", "Giảm bớt đi", "Giảm xuống",
  "Giảmamlodipin",
];
// Hai dòng này bộ lọc tự bỏ nên không làm mốc bỏ dòng bên cạnh (giống main, có từ T152)
const REDUCE_SELF_DROPPED = ["Giảm amlodipine", "Giảm Coversyl"];
const SELF_STOP = [
  "Amlodipin tối tự ngưng", "Amlodipin sáng tự ngưng", "Amlodipin, BN tự ngưng", "Amlor tự ngưng",
  "Amlo tự ngưng", "Stamlo tự ngưng", "Exforge tự ngưng", "Natrilix tự ngưng", "Viên huyết áp tự ngưng",
  "Amlodipin đã tự ngưng", "Thuốc loãng máu tự ngưng", "Thuốc động kinh tự ngưng",
];
const MORE_ORDERS = [
  "Đã dặn: không dùng", "BS đã dặn không uống", "Đã tư vấn ngưng", "Đã dặn ngừng 1 tuần", "Tạm thời ngưng, đã báo",
  "Tạm ngưng nhé", "Tối nay ngưng luôn", "Chiều mai ngưng", "Trước phẫu thuật ngưng", "Nếu mệt ngưng",
  "Không sử dụng nữa", "Tối nay không uống", "Không dùng từ mai",
  "Ngừng kinh, ngưng thuốc", "Ngưng đau thì ngưng", "Ngưng kinh và thuốc",
];
// Vòng 3: triệu chứng sau "giảm" còn kèm y lệnh, "tự ngưng" sau cụm không phải triệu chứng, "tu dung" không dấu
const ROUND3_ORDERS = [
  "Giảm đau, ngưng thuốc", "Giảm phù, ngưng thuốc", "Giảm đau, đổi thuốc", "Giảm đau thuốc", "Giảm ho siro",
  "Mỡ máu tự ngưng", "Chống đông máu tự ngưng", "Loãng máu tự ngưng", "Hạ mỡ máu: tự ngưng", "Hạ sốt tự ngưng",
  "Trị ho tự ngưng", "Giảm đau tự ngưng", "Thần kinh tự ngưng", "Động kinh tự ngưng", "Amlor gây phù chân tự ngưng",
  "Exforge gây ho, tự ngưng", "Amlor: phù tự ngưng", "Thuoc huyet ap tu dung", "Vien tu dung lai",
];
const NOT_ORDERS = [
  "Hút thuốc lá, đã tự ngưng", "Thuốc lào đã tự ngưng", "Đang dùng amlodipin",
  "Giảm bạch cầu", "Giảm tiểu cầu", "Giảm Kali máu", "Giảm HDL", "Giảm ăn", "Giảm phản xạ gân xương",
  "Giảm cảm giác 2 chân", "Tiêu chảy tự ngưng", "Nôn tự dừng", "Cơn đau tự dừng", "Chảy máu tự cầm rồi ngừng",
  "Ho đã tự ngưng", "Đã ngưng 1 tuần", "Chưa dùng", "Ăn kiêng giảm liều",
  // Rủi ro đã chấp nhận: "phù chân" thuộc danh sách miễn
  "Phù chân, tự ngưng",
];

// Dòng được cứu (dòng có amlodipin) phải bị bỏ
function assertDropsRescued(orders) {
  for (const order of orders)
    for (const key of KEYS) {
      assert.equal(kept([...SPLIT, order], key)[1], false, `${key}: ${order}`);
      assert.equal(kept([...SPLIT2, order], key)[1], false, `${key} (tách tên thuốc): ${order}`);
    }
}

describe("T154 vòng 2 — y lệnh", () => {
  test("'giảm ...' mặc định là y lệnh", () => {
    for (const line of REDUCE) assert.equal(isCommandFragment(line), true, line);
    assertDropsRescued(REDUCE);
    for (const line of REDUCE_SELF_DROPPED) {
      assert.equal(isCommandFragment(line), true, line);
      for (const key of KEYS) assert.equal(kept([...SPLIT, line], key)[2], false, `${key}: ${line}`);
    }
  });
  test("'<thuốc> ... tự ngưng'", () => {
    for (const line of SELF_STOP) assert.equal(isCommandFragment(line), true, line);
    assertDropsRescued(SELF_STOP);
  });
  test("chen 'đã', từ đệm mới, 'không sử dụng'", () => {
    for (const line of MORE_ORDERS) assert.equal(isCommandFragment(line), true, line);
    assertDropsRescued(MORE_ORDERS);
  });
});

describe("T154 vòng 3 — y lệnh từng lọt", () => {
  test("là y lệnh, bỏ dòng được cứu", () => {
    for (const line of ROUND3_ORDERS) assert.equal(isCommandFragment(line), true, line);
    assertDropsRescued(ROUND3_ORDERS);
  });
});

describe("T154 vòng 2 — triệu chứng, câu kể", () => {
  test("giữ đủ cả ba dòng", () => {
    for (const line of NOT_ORDERS) {
      assert.equal(isCommandFragment(line), false, line);
      for (const key of KEYS) assert.deepEqual(kept([...SPLIT, line], key), [true, true, true], `${key}: ${line}`);
    }
  });
});
