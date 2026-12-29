// T152 vòng 2: không mất câu kể, chặn thêm cách viết y lệnh tách rời, dòng dài không treo, đủ tên thuốc. Dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { kept } from "./t150-helpers.js";

const KEYS = ["sec2a", "sec4fg", "sec2b"];
const PREFIX = "Tăng huyết áp đang dùng amlodipin";
const SPLIT = ["Tăng huyết áp", "Đang dùng amlodipin"];

const NARRATIVES = [
  "Hút thuốc lá 10 năm, đã ngưng", "Đã ngưng", "Ho đã ngưng", "Nôn đã dừng", "Tiêu chảy đã ngừng",
  "Uống rượu đã ngưng", "Đã mãn kinh, kinh đã ngừng", "Đau nhẹ thế thôi", "Ăn kiêng giảm liều", "Không",
  "Dị ứng: không dùng thuốc", "Rượu bia không dùng", "Thuốc lá đã dừng", "Ngưng thở khi ngủ",
  "Ngưng tim 2019 đã hồi phục", "Bỏ thuốc lá 2 năm",
];

describe("T152 N1 — câu kể đứng cạnh không làm mất câu tiền sử", () => {
  // Câu 2 dòng ("... amlodipin" / "Đã ngưng") bị soát cặp bỏ từ trước T152 nên không xét ở đây
  test("câu 3 dòng vẫn giữ đủ hai dòng tiền sử", () => {
    for (const line of NARRATIVES)
      for (const key of KEYS) assert.deepEqual(kept([...SPLIT, line], key), [true, true, true], `${key}: ${line}`);
  });

  // "Không dùng" đúng cả dòng vẫn là y lệnh, nên không nằm trong NARRATIVES
  test("'Không dùng' đúng cả dòng vẫn là mảnh y lệnh", () => {
    for (const line of ["Không dùng", "BN không dùng thuốc"])
      for (const key of KEYS) assert.equal(kept([line, ...SPLIT], key)[2], false, `${key}: ${line}`);
  });
});

const ORDERS = [
  "Hoãn", "Tạm hoãn", "Hold", "D/c", "DC", "Discontinue", "Stop now", "Giảm còn nửa", "Giảm một nửa",
  "Ngưng từ tối nay", "Ngưng ngay lập tức", "Ngưng 3 ngày", "Ngưng trước mổ", "Ngưng hoàn toàn",
  "Ngừng điều trị", "Ngưng luôn", "Ngưng nhé", "Ngưng đi", "Đừng uống", "Cấm dùng", "Chống chỉ định", "Tránh",
  "Duy trì", "Start", "Restart", "Continue", "Chỉnh liều", "Tiêm", "Truyền", "Kê", "Kê thêm", "Tăng gấp đôi",
  "Gấp đôi liều", "BS: ngưng", "Cho ngưng", "Nên ngưng",
];

describe("T152 TB1 — thêm cách viết y lệnh tách 3 dòng", () => {
  test("dòng được cứu bị bỏ", () => {
    for (const order of ORDERS)
      for (const split of [SPLIT, ["Tăng huyết áp đang dùng", "amlodipin"]])
        for (const lines of [[order, ...split], [...split, order]])
          for (const key of KEYS) {
            const drug = lines.findIndex((l) => l.includes("amlodipin"));
            assert.equal(kept(lines, key)[drug], false, `${key}: ${lines.join(" / ")}`);
          }
  });
});

const LONG = 57000;
const fill = (head, unit) => head + unit.repeat(Math.floor((LONG - head.length) / unit.length));

describe("T152 N2 — một dòng rất dài không làm treo", () => {
  const CASES = {
    "; co": fill(PREFIX, "; co"),
    "amlodipin,": fill("Tăng huyết áp đang dùng ", " amlodipin,"),
    "aspirin,": fill("tăng ", "aspirin,"),
  };
  // Ngưỡng rộng vì bộ test chạy song song; bản cũ mất 7–30 giây
  const timed = (run) => {
    const start = performance.now();
    run();
    return performance.now() - start;
  };

  for (const [name, line] of Object.entries(CASES))
    test(name, () => {
      const filter = timed(() => kept([line]));
      assert.ok(filter < 1500, `bộ lọc nháp ${Math.round(filter)} ms`);
      const guard = timed(() => containsUnauthorisedDiagnosisOrRx(line));
      assert.ok(guard < 1500, `A5 ${Math.round(guard)} ms`);
    });
});

const NAMES = (
  "levamlodipin benidipin cilnidipin lacidipin manidipin nimodipin nitrendipin imidapril trandolapril zofenopril " +
  "cilazapril eprosartan azilsartan acebutolol pindolol timolol nystatin penicillin oxacillin piperacillin " +
  "roxithromycin spiramycin vancomycin clindamycin lincomycin gentamycin tobramycin norfloxacin pefloxacin " +
  "alogliptin anagliptin gemigliptin teneligliptin ertugliflozin dexlansoprazol dexlansoprazole"
).split(" ");

describe("T152 TB2 — tên thuốc bản trước vẫn giữ", () => {
  test("được giữ ở A5 và bộ lọc Claude", () => {
    for (const name of NAMES) {
      const line = `Tăng huyết áp đang dùng ${name}`;
      assert.equal(containsUnauthorisedDiagnosisOrRx(line), false, name);
      assert.deepEqual(kept([line]), [true], name);
    }
  });
});
