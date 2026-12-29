// T150: liều chèn sau tên bệnh vẫn bị bỏ; không dòng hay cặp nào chặt hơn main. Dữ liệu giả CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { hasNewOrderIntent } from "../lib/merge/new-order-intent.js";
import { containsUnauthorisedDiagnosisOrRx, normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";
import { DISEASES, kept, mainLogic, SKIP_NO_MAIN } from "./t150-helpers.js";

describe("T150 — liều chèn sau tên bệnh vẫn bị bỏ như main", () => {
  const AFTER_DRUG = [
    "tăng huyết áp 500", "tăng đường huyết 850", "tăng huyết áp 0.5", "tăng huyết áp 5",
    "tăng đường huyết 10 đv", "tăng đường huyết 10đv", "tăng huyết áp 2 tab", "tăng huyết áp 2 caps",
    "tăng huyết áp 2 vỉ", "tăng huyết áp 2 xịt", "tăng huyết áp 2 puff", "tăng huyết áp 1-0-1",
    "tăng huyết áp 1 - 0 - 1", "tăng huyết áp 1l/ngày", "tăng huyết áp vô căn 2v", "tăng huyết áp vô căn x2",
    "tăng huyết áp vô căn 1v/ngày", "tăng huyết áp vô căn 5", "tăng huyết áp vô căn x2/ngày",
    "tăng huyết áp vô căn 2v/ngày", "tăng huyết áp vô căn khi đau", "tăng huyết áp vô căn khi sốt",
  ];
  const DRAFT_LINES = AFTER_DRUG.map((tail) => {
    const drug = tail.startsWith("tăng đường") ? (tail.includes("đv") ? "insulin" : "metformin") : "amlodipin";
    return `Đang dùng ${drug} ${tail}`;
  });
  const A5 = [
    ...["2v", "2 v", "x2", "1v/ngày", "12 giờ/lần"].map((d) => `Tăng huyết áp đang uống amlodipin ${d}`),
    "Tiền sử tăng huyết áp uống amlodipin 2v",
  ];

  test("sanitizeClaudeDraft ở ô 2(a), 4(g), 2(b)", () => {
    for (const key of ["sec2a", "sec4fg", "sec2b"])
      for (const line of DRAFT_LINES) assert.deepEqual(kept([line], key), [false], `${key}: ${line}`);
  });

  test("gộp hồ sơ A5 chặn, kể cả khi liều nằm ở vế khác của cùng dòng", { skip: SKIP_NO_MAIN }, () => {
    for (const line of [...A5, "Đang dùng amlodipin tăng huyết áp, 2v", "Tăng huyết áp, đang dùng amlodipin x2"])
      assert.equal(containsUnauthorisedDiagnosisOrRx(line), mainLogic.guard(line), line);
    for (const line of A5) assert.equal(containsUnauthorisedDiagnosisOrRx(line), true, line);
  });

  test("mốc thời gian và tuổi không tính là liều", () => {
    for (const s of ["5 năm", "6 tháng", "2 tuần", "3 ngày tuổi", "60 tuổi"])
      assert.equal(hasNewOrderIntent(normalizeNoAccent(`Tăng huyết áp ${s} đang dùng amlodipin`)), false, s);
  });

  test("số viết bằng chữ hoặc 'khi ...' thì chặt như cũ", () => {
    for (const s of ["hai viên", "nửa viên", "năm trăm", "khi cần", "khi đau", "liều cao", "gấp đôi"])
      assert.equal(hasNewOrderIntent(normalizeNoAccent(`Tăng huyết áp đang uống amlodipin ${s}`)), true, s);
  });
});

describe("T150 — cặp dòng không chặt hơn main", () => {
  test("dòng sau mở đầu 'Tăng <tên bệnh>' không bị nối sát làm mất ranh giới từ", { skip: SKIP_NO_MAIN }, () => {
    for (const first of ["Tiền sử tăng huyết áp", "Tăng huyết áp", "Tăng men gan", "Tăng tiểu cầu"]) {
      const pair = [first, "Tăng huyết áp đang dùng amlodipin"];
      for (const key of ["sec2a", "sec4fg", "sec2b"]) {
        const before = kept(pair, key, mainLogic);
        const after = kept(pair, key);
        before.forEach((v, i) => v && assert.equal(after[i], true, `${key}: ${pair[i]}`));
        assert.deepEqual(after, [true, true], `${key}: ${pair.join(" / ")}`);
      }
    }
  });

  test("dòng được nới ghép với dòng cạnh bị chặn thì chỉ bỏ dòng được nới, dòng cạnh giữ như main", { skip: SKIP_NO_MAIN }, () => {
    for (const pair of [
      ["Tăng huyết áp đang dùng amlodipin", "Mạch 80"],
      ["Tăng huyết áp đang dùng amlodipin", "Đang uống 2v amlodipin"],
      ["Đang dùng amlodipin tăng huyết áp", "500"],
      ["Tăng", "Tăng huyết áp đang dùng amlodipin"],
    ]) assert.deepEqual(kept(pair), kept(pair, "sec4fg", mainLogic), pair.join(" / "));
    assert.deepEqual(kept(["Tăng huyết áp đang dùng amlodipin", "Mạch 80"]), [false, true]);
  });
});

const PIECES = [
  "Tiền sử", "Tăng huyết áp", "Tăng men gan", "Tăng tiểu cầu", "tăng đường huyết", "vô căn", "Đang dùng", "Đang uống",
  "đang dùng", "amlodipin", "metformin", "silymarin", "5 năm", "60 tuổi", "tăng", "liều", "huyết áp", "men", "cân",
  "500mg", "500", "5", "0.5", "10 đv", "2v", "x2", "2 tab", "1-0-1", "1v/ngày", "hai", "nửa", "khi đau", "khi sốt",
  "mỗi ngày", "sáng", "lên", "kê", "cho", "thêm", "nên", "cần", "Ngưng", "Tự ngưng", "Ho khan", ",", "và", "không",
];
const TEMPLATES = [
  "Tăng huyết áp đang dùng amlodipin", "Đang dùng metformin tăng men gan", "Tiền sử tăng tiểu cầu đang uống aspirin",
  "Tăng huyết áp 5 năm", "Đang dùng amlodipin", "Tăng huyết áp", "Kê", "nên", "Mạch 80",
];
const TANG_DISEASE = new RegExp(`\\btang (?:${DISEASES.join("|")})`);

describe("T150 — chỉ nới đúng chỗ (ngẫu nhiên, so ở cấp sanitizeClaudeDraft)", () => {
  test("không dòng hay cặp nào chặt hơn main; dòng được nới có tên bệnh và không có liều", { skip: SKIP_NO_MAIN }, (t) => {
    let seed = 150;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    // 1/3 số dòng ghép từ câu mẫu "bệnh + thuốc đang dùng" để vòng ngẫu nhiên có đủ dòng được nới
    const part = () => rnd(3) === 0
      ? TEMPLATES[rnd(TEMPLATES.length)]
      : Array.from({ length: 1 + rnd(4) }, () => PIECES[rnd(PIECES.length)]).join(" ");
    let relaxedLines = 0;
    let relaxedPairs = 0;
    for (let i = 0; i < 2000; i++) {
      const lines = rnd(3) === 0 ? [part()] : [part(), part()];
      // Trùng nội dung thì không phân biệt được dòng nào còn lại
      if (lines.length === 2 && lines[0] === lines[1]) continue;
      const key = ["sec2a", "sec4fg", "sec2b"][rnd(3)];
      const before = kept(lines, key, mainLogic);
      const after = kept(lines, key);
      const label = `${key}: ${lines.join(" / ")}`;
      before.forEach((v, j) => v && assert.equal(after[j], true, `Bản mới chặt hơn main: ${label}`));
      const added = lines.filter((_, j) => after[j] && !before[j]);
      if (!added.length) continue;
      if (lines.length === 1) relaxedLines++;
      else relaxedPairs++;
      for (const line of added) {
        const norm = normalizeNoAccent(line);
        // Dòng cạnh được giữ thêm nhờ cặp không còn bị chặn thì tên bệnh nằm ở dòng kia
        assert.ok(lines.some((l) => TANG_DISEASE.test(normalizeNoAccent(l))), label);
        assert.doesNotMatch(norm.replace(/\b\d+ (?:nam|thang|tuan|tuoi)\b/g, " "), /\d/, label);
      }
    }
    assert.ok(relaxedLines > 0 && relaxedPairs > 0, "Vòng ngẫu nhiên không sinh được dòng/cặp nào được nới");
    t.diagnostic(`T150: nới ${relaxedLines} dòng đơn, ${relaxedPairs} cặp`);
  });
});
