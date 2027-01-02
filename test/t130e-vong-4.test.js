// Test T130 vòng 4 (vòng hẹp): chống nhầm tay khi số nói trước tên tay, rút gọn "ba bốn"/"ba năm"/"bảy tám mươi",
// người nhà đo cả hai tay và từ đệm "của"/"bên" sau số sửa (dữ liệu giả)
import assert from "node:assert/strict";
import test from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const spoken = (speechText) => extractVietYClinicalData({ speechText }).spokenVitals;

// 1. Nhầm tay khi số nói trước tên tay: đổi trái/phải, dấu phẩy/chấm, số/chữ không được ra số sai tay
test("vòng 4.1a: số nói trước tên tay không bao giờ ra số sai tay (đổi trái/phải, phẩy/chấm, số/chữ)", () => {
  const templates = [
    (n1, s1, sep, n2, s2) => `Huyết áp hôm nay ${n1} tay ${s1}${sep}${n2} tay ${s2}`,
    (n1, s1, sep, n2, s2) => `Huyết áp ${n1} tay ${s1}${sep}huyết áp ${n2} tay ${s2}`,
    (n1, s1, sep, n2, s2) => `Huyết áp của bệnh nhân ${n1} tay ${s1}${sep}${n2} tay ${s2}`,
    (n1, s1, sep, n2, s2) => `huyết áp đo lần này ${n1} bên ${s1}${sep}${n2} bên ${s2}`,
  ];
  const sidePairs = [["trái", "phải"], ["phải", "trái"]];
  const seps = [", ", ". "];
  const numPairs = [
    { a: "128/82", b: "130/84", da: "128/82", db: "130/84" },
    { a: "một trăm hai tám trên tám hai", b: "một trăm ba mươi trên tám tư", da: "128/82", db: "130/84" },
  ];

  for (const tpl of templates) {
    for (const [s1, s2] of sidePairs) {
      for (const sep of seps) {
        for (const nums of numPairs) {
          const text = tpl(nums.a, s1, sep, nums.b, s2);
          const r = spoken(text);
          const leftExpect = s1 === "trái" ? nums.da : nums.db;
          const rightExpect = s1 === "trái" ? nums.db : nums.da;
          assert.ok(r.bpLeft === null || r.bpLeft.display === leftExpect, `sai tay trái (${r.bpLeft?.display}) với: "${text}"`);
          assert.ok(r.bpRight === null || r.bpRight.display === rightExpect, `sai tay phải (${r.bpRight?.display}) với: "${text}"`);
        }
      }
    }
  }

  // Luật 1(b): cùng vế ngay sau số là tên tay kia không có số riêng -> trả null cả hai tay
  const trail = spoken("huyết áp tay trái 128/82 tay phải");
  assert.deepEqual([trail.bpLeft, trail.bpRight], [null, null]);
});

test("vòng 4.1b: các câu chuẩn hai tay và một tay chưa đo vẫn đọc đúng", () => {
  const bothCases = [
    "huyết áp tay trái 128/82 tay phải 130/84",
    "huyết áp tay trái 128/82, tay phải 130/84",
    "Đo huyết áp, tay trái 128/82, tay phải 130/84",
    "Huyết áp. Tay trái 128/82. Tay phải 130/84.",
    "huyết áp tay trái 128/82 thì tay phải 130/84",
  ];
  for (const s of bothCases) {
    const r = spoken(s);
    assert.deepEqual([r.bpLeft?.display, r.bpRight?.display], ["128/82", "130/84"], `mất số với: "${s}"`);
  }

  const unmeasured = spoken("huyết áp tay trái 128/82, tay phải chưa đo");
  assert.equal(unmeasured.bpLeft?.display, "128/82");
  assert.equal(unmeasured.bpRight, null);
});

// 2. Chữ số đọc rút gọn: bỏ "ba bốn", "ba năm", "bảy tám mươi"; giữ "tám hai", "tám lăm", "tám tư", "ba sáu", "ba bảy"
test("vòng 4.2: chặn 'ba bốn', 'ba năm', 'bảy tám mươi' và giữ các số rút gọn hợp lệ", () => {
  assert.equal(spoken("trán ba bốn").forehead, null);
  assert.equal(spoken("trán ba năm").forehead, null);
  assert.equal(spoken("huyết áp tay trái 120 trên bảy tám mươi").bpLeft, null);

  assert.equal(spoken("huyết áp tay trái 120 trên tám hai").bpLeft?.display, "120/82");
  assert.equal(spoken("huyết áp tay trái 120 trên tám lăm").bpLeft?.display, "120/85");
  assert.equal(spoken("huyết áp tay trái 120 trên tám tư").bpLeft?.display, "120/84");
  assert.equal(spoken("trán ba sáu").forehead?.display, "36");
  assert.equal(spoken("trán ba bảy").forehead?.display, "37");
});

// 3. Người nhà đo cả hai tay trong cùng câu -> bỏ cả hai; sang câu mới hoặc có "bệnh nhân"/"hôm nay" thì đọc bình thường
test("vòng 4.3: người nhà đo cả hai tay trả null cả hai, sang câu mới hoặc đổi chủ ngữ đọc bình thường", () => {
  const both = spoken("mẹ bệnh nhân huyết áp tay trái 160/100, tay phải 158/98");
  assert.deepEqual([both.bpLeft, both.bpRight], [null, null]);

  const bothExplicit = spoken("mẹ bệnh nhân huyết áp tay trái 160/100, huyết áp tay phải 158/98");
  assert.deepEqual([bothExplicit.bpLeft, bothExplicit.bpRight], [null, null]);

  const nextSentence = spoken("mẹ huyết áp tay trái 160/100. Bệnh nhân huyết áp tay trái 128/82");
  assert.equal(nextSentence.bpLeft?.display, "128/82");

  const resetBn = spoken("mẹ huyết áp tay trái 160/100, bệnh nhân huyết áp tay phải 128/82");
  assert.deepEqual([resetBn.bpLeft, resetBn.bpRight?.display], [null, "128/82"]);

  const resetToday = spoken("mẹ huyết áp tay trái 160/100, hôm nay huyết áp tay trái 128/82");
  assert.equal(resetToday.bpLeft?.display, "128/82");
});

// 4. Từ đệm "của", "bên" sau số sửa khi nêu vị trí khác
test("vòng 4.4: vị trí sau số sửa có từ đệm 'của' hoặc 'bên' trả null cả hai tay", () => {
  const cua = spoken("huyết áp tay trái 128/82 à nhầm 138/82 của tay phải");
  assert.deepEqual([cua.bpLeft, cua.bpRight], [null, null]);

  const benTay = spoken("huyết áp tay trái 128/82 à nhầm 138/82 bên tay phải");
  assert.deepEqual([benTay.bpLeft, benTay.bpRight], [null, null]);

  const ben = spoken("huyết áp tay trái 128/82 à nhầm 138/82 bên phải");
  assert.deepEqual([ben.bpLeft, ben.bpRight], [null, null]);
});
