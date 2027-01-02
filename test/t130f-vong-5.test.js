// Test T130 vòng 5 (vòng rất hẹp): số trước tên tay có từ đệm/mạch chen giữa, tiền sử người nhà,
// dấu phẩy giữa tên tay và số, "bàn tay ba sáu nốt", và tốc độ quét 60.000 ký tự (dữ liệu giả)
import assert from "node:assert/strict";
import test from "node:test";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

const spoken = (speechText) => extractVietYClinicalData({ speechText }).spokenVitals;

// 1. Số nói trước tên tay có từ đệm khác hoặc có mạch chen giữa -> không bao giờ ra số sai tay
test("vòng 5.1a: số trước tên tay có từ đệm khác hoặc mạch chen giữa không bao giờ ra số sai tay", () => {
  const handPrefixes = ["cánh tay", "của tay", "cho tay", "với tay", "ở cánh tay", "bên cánh tay", "của cánh tay"];
  const pulseTemplates = [
    (n1, p1, s1, sep, n2, p2, s2) => `Huyết áp ${n1} mạch ${p1} tay ${s1}${sep}${n2} mạch ${p2} tay ${s2}`,
    (n1, p1, s1, sep, n2, p2, s2) => `Huyết áp hôm nay ${n1} mạch ${p1} tay ${s1}${sep}${n2} mạch ${p2} tay ${s2}`,
    (n1, p1, s1, sep, n2, p2, s2) => `Huyết áp ${n1} nhịp tim ${p1} tay ${s1}${sep}${n2} nhịp tim ${p2} tay ${s2}`,
    (n1, p1, s1, sep, n2, p2, s2) => `Huyết áp hôm nay ${n1} nhịp tim ${p1} tay ${s1}${sep}${n2} nhịp tim ${p2} tay ${s2}`,
    (n1, p1, s1, sep, n2, p2, s2) => `Huyết áp ${n1} mạch ${p1} lần/phút tay ${s1}${sep}${n2} mạch ${p2} lần/phút tay ${s2}`,
    (n1, p1, s1, sep, n2, p2, s2) => `Huyết áp hôm nay ${n1} mạch ${p1} lần/phút tay ${s1}${sep}${n2} mạch ${p2} lần/phút tay ${s2}`,
  ];
  const sidePairs = [["trái", "phải"], ["phải", "trái"]];
  const seps = [", ", ". "];
  const numPairs = [
    { a: "128/82", b: "130/84", p1: "78", p2: "80", da: "128/82", db: "130/84" },
    { a: "một trăm hai tám trên tám hai", b: "một trăm ba mươi trên tám tư", p1: "bảy tám", p2: "tám mươi", da: "128/82", db: "130/84" },
  ];

  const assertNotSwapped = (text, s1, da, db) => {
    const r = spoken(text);
    const leftExpect = s1 === "trái" ? da : db;
    const rightExpect = s1 === "trái" ? db : da;
    assert.ok(r.bpLeft === null || r.bpLeft.display === leftExpect, `sai tay trái (${r.bpLeft?.display}) với: "${text}"`);
    assert.ok(r.bpRight === null || r.bpRight.display === rightExpect, `sai tay phải (${r.bpRight?.display}) với: "${text}"`);
  };

  for (const [s1, s2] of sidePairs) {
    for (const sep of seps) {
      for (const nums of numPairs) {
        for (const pref of handPrefixes) {
          assertNotSwapped(`Huyết áp hôm nay ${nums.a} ${pref} ${s1}${sep}${nums.b} ${pref} ${s2}`, s1, nums.da, nums.db);
        }
        for (const tpl of pulseTemplates) {
          assertNotSwapped(tpl(nums.a, nums.p1, s1, sep, nums.b, nums.p2, s2), s1, nums.da, nums.db);
        }
      }
    }
  }
});

test("vòng 5.1b: câu chuẩn có cánh tay hoặc mạch đi kèm vẫn ra đủ hai tay", () => {
  const bothCases = [
    "huyết áp cánh tay trái 128/82, cánh tay phải 130/84",
    "huyết áp tay trái 128/82 mạch 78, tay phải 130/84 mạch 80",
    "huyết áp tay trái 128/82, mạch 78, tay phải 130/84",
  ];
  for (const s of bothCases) {
    const r = spoken(s);
    assert.deepEqual([r.bpLeft?.display, r.bpRight?.display], ["128/82", "130/84"], `mất số với: "${s}"`);
  }
});

// 2. Tiền sử huyết áp cao/thấp của người nhà không làm mất số đo của bệnh nhân; đo thực sự của người nhà vẫn null
test("vòng 5.2: tiền sử của người nhà không kéo sang bệnh nhân, số của người nhà vẫn null", () => {
  const a = spoken("mẹ bị huyết áp cao, huyết áp tay trái 128/82, tay phải 130/84");
  assert.deepEqual([a.bpLeft?.display, a.bpRight?.display], ["128/82", "130/84"]);

  const b = spoken("bố có huyết áp cao, huyết áp tay trái 128/82, tay phải 130/84");
  assert.deepEqual([b.bpLeft?.display, b.bpRight?.display], ["128/82", "130/84"]);

  const c = spoken("mẹ huyết áp thấp, huyết áp tay trái 128/82");
  assert.equal(c.bpLeft?.display, "128/82");

  const n1 = spoken("mẹ bệnh nhân huyết áp tay trái 160/100, tay phải 158/98");
  assert.deepEqual([n1.bpLeft, n1.bpRight], [null, null]);

  const n2 = spoken("mẹ bị huyết áp cao tay trái 160/100, tay phải 158/98");
  assert.deepEqual([n2.bpLeft, n2.bpRight], [null, null]);

  const n3 = spoken("huyết áp của mẹ bệnh nhân, tay trái 160/100");
  assert.equal(n3.bpLeft, null);
});

// 3. Dấu phẩy giữa tên tay và số của nó vẫn ra đủ hai tay, không làm hỏng luật 1(b)
test("vòng 5.3: 'huyết áp tay trái 128/82 tay phải, 130/84' ra đủ hai tay và giữ luật 1(b)", () => {
  const r = spoken("huyết áp tay trái 128/82 tay phải, 130/84");
  assert.deepEqual([r.bpLeft?.display, r.bpRight?.display], ["128/82", "130/84"]);

  const drop = spoken("huyết áp tay trái 128/82 tay phải");
  assert.deepEqual([drop.bpLeft, drop.bpRight], [null, null]);
});

// 4. "bàn tay ba sáu nốt" trả null; các câu nhiệt độ bàn tay hợp lệ giữ nguyên
test("vòng 5.4: 'bàn tay ba sáu nốt' trả null, nhiệt độ bàn tay hợp lệ giữ nguyên", () => {
  assert.equal(spoken("bàn tay ba sáu nốt").palm, null);
  assert.equal(spoken("bàn tay 36,5").palm?.display, "36,5");
  assert.equal(spoken("bàn tay ba sáu phẩy năm").palm?.display, "36,5");
});

// 5. Tốc độ: chuỗi ~60.000 ký tự lặp "mẹ huyết áp tay trái 160/100, " chạy dưới 2 giây và giới hạn quét 40 từ
test("vòng 5.5: chuỗi 60.000 ký tự lặp 'mẹ huyết áp tay trái 160/100, ' chạy dưới 2 giây", () => {
  const longText = "mẹ huyết áp tay trái 160/100, ".repeat(2000);
  assert.ok(longText.length >= 60000);
  const t0 = performance.now();
  const r = spoken(longText);
  const elapsed = performance.now() - t0;
  assert.deepEqual([r.bpLeft, r.bpRight], [null, null]);
  assert.ok(elapsed < 2000, `quá chậm: ${elapsed.toFixed(0)}ms`);

  // Cách quá 40 từ thì không coi là nối tiếp người nhà nữa
  const far = spoken(`mẹ huyết áp tay trái 160/100, ${"kể ".repeat(45)}huyết áp tay trái 128/82`);
  assert.equal(far.bpLeft?.display, "128/82");
});
