// T152: vá 3 lỗ có sẵn (chạy chậm bậc hai, y lệnh tách 3 dòng, chữ dính tên thuốc). Dữ liệu giả CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { dropRelaxedInBlockedPairs } from "../lib/claude-draft/drop-blocked-pairs.js";
import { filterBlockLines } from "../lib/claude-draft/filter-block-lines.js";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { kept, mainLogic, SKIP_NO_MAIN } from "./t150-helpers.js";

const KEYS = ["sec2a", "sec4fg", "sec2b"];
const PREFIX = "Tăng huyết áp đang dùng amlodipin";

let seed = 152;
const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;

// Chép NGUYÊN vòng lặp trước T152: mỗi vòng quét lại cả ô
function oldCascade(entries, isPairBlocked) {
  let changed = true;
  while (changed) {
    changed = false;
    const live = entries.filter((e) => e.kind === "skeleton" || e.kind === "kept");
    for (let i = 1; i < live.length; i += 1) {
      const pair = [live[i - 1], live[i]];
      if (pair.some((e) => e.kind === "skeleton")) continue;
      // dòng vừa bỏ ở cặp trước không tính là dòng được nới nữa
      const relaxed = pair.filter((e) => e.kind === "kept" && e.relaxed);
      if (!relaxed.length || !isPairBlocked(pair[0].text, pair[1].text)) continue;
      for (const e of relaxed) e.kind = "dropped";
      changed = true;
    }
  }
}

describe("T152 lỗ A — cùng kết quả, không còn chạy bậc hai", () => {
  test("3000 ô ngẫu nhiên: y hệt thuật toán cũ", () => {
    const KINDS = ["kept", "kept", "kept", "kept", "skeleton", "blank", "dropped"];
    for (let i = 0; i < 3000; i++) {
      const table = Array.from({ length: 36 }, () => rnd(3) > 0);
      const blocked = (a, b) => table[Number(a) * 6 + Number(b)];
      const make = Array.from({ length: rnd(12) }, () => ({
        kind: KINDS[rnd(KINDS.length)],
        text: String(rnd(6)),
        relaxed: rnd(3) > 0,
      }));
      const [a, b] = [structuredClone(make), structuredClone(make)];
      oldCascade(a, blocked);
      dropRelaxedInBlockedPairs(b, blocked);
      assert.deepEqual(b, a, JSON.stringify({ make, table }));
    }
  });

  test("60 000 ký tự bị bỏ dây chuyền: một ô xong nhanh", () => {
    const lines = ["Tự ngưng", ...Array(1766).fill(`- ${PREFIX}`)];
    // Lấy lần nhanh nhất để máy bận không làm test chập chờn; bản cũ mất hơn 60 giây
    let best = Infinity;
    for (let i = 0; i < 3 && best >= 300; i++) {
      const start = performance.now();
      const res = filterBlockLines(lines, new Set(), "sec4fg");
      best = Math.min(best, performance.now() - start);
      assert.equal(res.droppedCount, 1766);
    }
    assert.ok(best < 2000, `${Math.round(best)} ms`);
  });
});

const VERBS = [
  "Ngưng", "Tự ngưng", "Dừng", "Thôi", "Cắt", "Stop", "Giảm", "Tăng liều", "Đổi sang", "Phối hợp", "Thêm",
  "Không dùng", "Ngưng thuốc sau:", "Bác sĩ dặn ngưng", "tu ngung",
];
const SPLITS = [
  ["Tăng huyết áp đang dùng", "amlodipin"],
  ["Tăng huyết áp", "Đang dùng amlodipin"],
  ["Tang huyet ap", "dang dung amlodipin"],
];

describe("T152 lỗ B — y lệnh tách 3 dòng", () => {
  test("dòng được nới bị bỏ, y lệnh đứng trước hoặc sau", () => {
    for (const verb of VERBS)
      for (const split of SPLITS)
        for (const lines of [[verb, ...split], [...split, verb]])
          for (const key of KEYS) {
            const after = kept(lines, key);
            const drug = lines.findIndex((l) => l.includes("amlodipin"));
            assert.equal(after[drug], false, `${key}: ${lines.join(" / ")}`);
          }
  });

  test("câu mẫu: chỉ còn dòng y lệnh", () => {
    for (const split of SPLITS.slice(0, 2))
      for (const key of KEYS) assert.deepEqual(kept(["Ngưng", ...split], key), [true, false, false], key);
  });

  test("dòng thứ ba không phải y lệnh thì không bị dọn lây", () => {
    for (const third of ["Ho khan", "Bỏ thuốc lá 2 năm", "2024 cắt ruột thừa", "Đau đã giảm"])
      for (const key of KEYS) {
        const res = kept(["Tăng huyết áp", "Đang dùng amlodipin", third], key);
        // Dòng 2 có thể bị bỏ do soát cặp với dòng 3 (như trước T152); dòng 1 và 3 phải còn
        assert.deepEqual([res[0], res[2]], [true, true], `${key}: ${third}`);
      }
  });
});

describe("T152 lỗ C, D — chữ dính tên thuốc", () => {
  const GLUED = [
    "kelosartan", "thaylosartan", "uonglosartan", "tiemlosartan", "startlosartan", "restartlosartan", "holdlosartan",
    "chuyenlosartan", "neustatin", "tidamlodipin", "newamlodipin", "losartan/kelosartan", "losartanstop",
    "amlodipinx2", "amlodipinbid", "stop.losartan",
  ];

  test("bị chặn ở A5 và bộ lọc Claude", () => {
    for (const word of GLUED) {
      assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX} ${word}`), true, word);
      for (const key of KEYS) assert.deepEqual(kept([`${PREFIX} ${word}`], key), [false], `${key}: ${word}`);
    }
  });

  test("thuốc hay gặp trong tiền sử vẫn được giữ", () => {
    const names = (
      "lisinopril rosuvastatin valsartan telmisartan irbesartan candesartan enalapril captopril ramipril " +
      "simvastatin pravastatin bisoprolol metoprolol nifedipin hydrochlorothiazid furosemid spironolacton " +
      "gliclazid glimepirid sitagliptin empagliflozin dapagliflozin allopurinol febuxostat clopidogrel aspirin " +
      "warfarin levothyroxin omeprazol esomeprazol pantoprazol perindopril"
    ).split(" ");
    for (const name of [...names, "losartan/amlodipin"])
      assert.equal(containsUnauthorisedDiagnosisOrRx(`${PREFIX}, ${name}`), false, name);
  });
});

describe("T152 — hai dòng tên thuốc nối sát vẫn được giữ", () => {
  test("thuốc phối hợp ở dòng dưới", () => {
    for (const next of ["losartan", "losartan/amlodipin"])
      for (const key of KEYS) assert.equal(kept([PREFIX, next], key)[1], true, `${key}: ${next}`);
    for (const key of KEYS) assert.deepEqual(kept([PREFIX, "losartan/amlodipin"], key), [true, true], key);
  });
});

const PIECES = [
  "Tăng huyết áp", "Tăng huyết áp đang dùng", "amlodipin", "Đang dùng amlodipin", PREFIX, "Ho khan", "Mạch 80",
  "Tiền sử đái tháo đường", "3 lần nhập viện", "Ngưng", "Tự ngưng", "Dừng", "Không dùng", "Tăng liều", "Thêm",
  "500", "x2", `${PREFIX} kelosartan`, "kelosartan", "Đang uống metformin", "Tăng men gan",
];

describe("T152 — bộ 1–5 dòng ngẫu nhiên", () => {
  test("không chặt hơn bản trước T150", { skip: SKIP_NO_MAIN }, () => {
    for (let i = 0; i < 1500; i++) {
      const lines = [...new Set(Array.from({ length: 1 + rnd(5) }, () => PIECES[rnd(PIECES.length)]))];
      const key = KEYS[rnd(KEYS.length)];
      const before = kept(lines, key, mainLogic);
      const after = kept(lines, key);
      before.forEach((v, j) => v && assert.equal(after[j], true, `${key}: ${lines.join(" / ")}`));
    }
  });
});
