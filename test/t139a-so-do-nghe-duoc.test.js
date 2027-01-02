// Test T139 lỗi 1 & 2: mạch/SpO2/từ đệm chen trước tên tay và tiền sử người nhà không làm mất số bệnh nhân (dữ liệu giả)
import assert from "node:assert/strict";
import test from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const spoken = (speechText) => extractVietYClinicalData({ speechText }).spokenVitals;

function assertNotSwapped(text, s1, da, db) {
  const r = spoken(text);
  const leftExpect = s1 === "trái" ? da : db;
  const rightExpect = s1 === "trái" ? db : da;
  assert.ok(r.bpLeft === null || r.bpLeft.display === leftExpect, `sai tay trái (${r.bpLeft?.display}) với: "${text}"`);
  assert.ok(r.bpRight === null || r.bpRight.display === rightExpect, `sai tay phải (${r.bpRight?.display}) với: "${text}"`);
}

// Lỗi 1: câu gốc và các biến thể chen giữa trước tên tay không được ghi nhầm tay
test("T139 lỗi 1a: câu gốc có 'mạch … lần một phút' chen giữa không ra số sai tay", () => {
  const text = "Huyết áp hôm nay 128/82 mạch 78 lần một phút tay trái, 130/84 mạch 80 lần một phút tay phải";
  assertNotSwapped(text, "trái", "128/82", "130/84");
});

test("T139 lỗi 1b: vòng lặp đổi trái/phải, phẩy/chấm, số/chữ, có/không 'hôm nay' cho các cụm chen giữa và tiền tố tay", () => {
  const sidePairs = [["trái", "phải"], ["phải", "trái"]];
  const seps = [", ", ". "];
  const leads = ["Huyết áp hôm nay", "Huyết áp"];
  const numPairs = [
    { a: "128/82", b: "130/84", p1: "78", p2: "80", sp1: "98", sp2: "99", da: "128/82", db: "130/84" },
    {
      a: "một trăm hai tám trên tám hai",
      b: "một trăm ba mươi trên tám tư",
      p1: "bảy tám",
      p2: "tám mươi",
      sp1: "chín tám",
      sp2: "chín chín",
      da: "128/82",
      db: "130/84",
    },
  ];
  const midTemplates = [
    (p) => `mạch ${p} lần một phút`,
    (p) => `mạch ${p} lần mỗi phút`,
    (p) => `mạch ${p} lần trên phút`,
    (p) => `mạch ${p} đều`,
    (p) => `nhịp ${p}`,
    (_p, sp) => `SpO2 ${sp}`,
    () => "",
  ];
  const handForms = [
    (s) => `tay ${s}`,
    (s) => `phía tay ${s}`,
    (s) => `ở tay bên ${s}`,
  ];

  for (const lead of leads) {
    for (const [s1, s2] of sidePairs) {
      for (const sep of seps) {
        for (const nums of numPairs) {
          for (const mkMid of midTemplates) {
            const m1 = mkMid(nums.p1, nums.sp1);
            const m2 = mkMid(nums.p2, nums.sp2);
            const mid1 = m1 ? ` ${m1}` : "";
            const mid2 = m2 ? ` ${m2}` : "";
            for (const mkHand of handForms) {
              const text = `${lead} ${nums.a}${mid1} ${mkHand(s1)}${sep}${nums.b}${mid2} ${mkHand(s2)}`;
              assertNotSwapped(text, s1, nums.da, nums.db);
            }
          }
        }
      }
    }
  }
});

test("T139 lỗi 1c: câu chuẩn có 'mạch … lần một phút' sau số vẫn ra đủ hai tay", () => {
  const text = "huyết áp tay trái 128/82 mạch 78 lần một phút, tay phải 130/84 mạch 80 lần một phút";
  const r = spoken(text);
  assert.deepEqual([r.bpLeft?.display, r.bpRight?.display], ["128/82", "130/84"]);
});

// Lỗi 2: tiền sử người nhà có chữ 'năm' hoặc con số thời gian/type không làm mất số bệnh nhân
test("T139 lỗi 2a: tiền sử người nhà đọc đủ hai tay của bệnh nhân", async (t) => {
  const tails = ["nhiều năm", "10 năm", "từ năm 2010", "và tiểu đường type 2"];
  for (const x of tails) {
    await t.test(`tiền sử: mẹ bị huyết áp cao ${x}`, () => {
      const r = spoken(`mẹ bị huyết áp cao ${x}, huyết áp tay trái 128/82, tay phải 130/84`);
      assert.deepEqual([r.bpLeft?.display, r.bpRight?.display], ["128/82", "130/84"]);
    });
  }
});

test("T139 lỗi 2b: số đo của người nhà vẫn để trống cả hai tay", async (t) => {
  const nullCases = [
    "mẹ bị huyết áp cao tay trái 160/100, tay phải 158/98",
    "mẹ bệnh nhân huyết áp tay trái 160/100, tay phải 158/98",
    "huyết áp của mẹ cao, tay trái 160/100, tay phải 158/98",
    "mẹ bị huyết áp cao 160/100, tay trái 160/100, tay phải 158/98",
    "mẹ bị huyết áp cao 160 trên 100, tay trái 160/100, tay phải 158/98",
  ];
  for (const text of nullCases) {
    await t.test(`để trống: ${text}`, () => {
      const r = spoken(text);
      assert.deepEqual([r.bpLeft, r.bpRight], [null, null]);
    });
  }
});

// Giữ tốc độ: dòng 60.000 ký tự dưới 1 giây
test("T139 lỗi 1-2 hiệu năng: dòng 60.000 ký tự chạy dưới 1 giây", () => {
  const line1 = "Huyết áp hôm nay 128/82 mạch 78 lần một phút tay trái, ".repeat(1150);
  const line2 = "mẹ bị huyết áp cao nhiều năm, ".repeat(2050);
  assert.ok(line1.length >= 60000 && line2.length >= 60000);
  const t0 = performance.now();
  spoken(line1);
  spoken(line2);
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 1000, `quá chậm: ${elapsed.toFixed(1)}ms`);
});
