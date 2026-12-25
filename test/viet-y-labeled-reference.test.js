// Test trực tiếp cho các hàm nhận diện nhãn tham chiếu và giá trị tham chiếu trong lib/merge/.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  KEYWORD_RE,
  SIDE_RE,
  findReferenceHits,
  keywordKind,
  stripLabels,
} from "../lib/merge/viet-y-labeled-reference-label.js";
import {
  LEAD_VALUE_RE,
  TAIL_UNIT_RE,
  VALUE_RE,
  isCleanGap,
  resolveKind,
} from "../lib/merge/viet-y-labeled-reference-value.js";

describe("keywordKind và KEYWORD_RE", () => {
  test("ánh xạ đúng từ khóa chỉ số sang loại chuẩn và chất khác ra chuỗi rỗng", () => {
    const cases = [
      ["Huyết áp: 120/80", "bp"],
      ["Áp huyết 120/80", "bp"],
      ["HA: 120/80", "bp"],
      ["Nhịp tim 75", "hr"],
      ["Mạch: 72", "hr"],
      ["HR: 80", "hr"],
      ["SpO2 98%", "spo2"],
      ["SpO₂: 97%", "spo2"],
      ["pH nước tiểu: 6,5", "phUrine"],
      ["nước bọt pH 7,0", "phSaliva"],
      ["Đường huyết 5,6", "glucose"],
      ["Glucose: 5,2", "glucose"],
      ["Trán 36,6", "forehead"],
      ["Đầu (tham chiếu): 36,5", "forehead"],
      ["Lòng bàn tay: 36,2", "palm"],
      ["Tay: 36,1", "palm"],
      ["bàn chân 35,8", "sole"],
      ["Chân=35,9", "sole"],
      ["Cholesterol: 5,0", ""],
      ["HbA1c 5,6%", ""],
      ["Acid uric: 350", ""],
    ];
    for (const [text, expected] of cases) {
      const matches = [...text.matchAll(KEYWORD_RE)];
      assert.ok(matches.length >= 1, `Phải khớp từ khóa trong "${text}"`);
      assert.equal(keywordKind(matches[0]), expected, `Sai loại cho "${text}"`);
    }
  });

  test("không khớp Đầu/Tay/Chân đứng trơ không có dấu ngăn và không cắt giữa từ", () => {
    assert.equal([...("Đầu đau nhẹ").matchAll(KEYWORD_RE)].length, 0);
    assert.equal([...("Tay lạnh nhẹ").matchAll(KEYWORD_RE)].length, 0);
    assert.equal([...("Hàng ngày đo").matchAll(KEYWORD_RE)].length, 0);
  });
});

describe("SIDE_RE", () => {
  test("nhận diện bên trái/phải và T/P khi đi kèm dấu ngăn hoặc tay/chân", () => {
    assert.deepEqual([...("HA trái 120/80, phải 118/76").matchAll(SIDE_RE)].map((m) => m[0]), ["trái", "phải"]);
    assert.deepEqual([...("T: 120/80, P (tham chiếu)= 118/76").matchAll(SIDE_RE)].map((m) => m[0]), ["T", "P"]);
    assert.deepEqual([...("tay T 120/80, chân P 35,9").matchAll(SIDE_RE)].map((m) => m[0]), ["T", "P"]);
    // T/P đứng trơ không có dấu ":"/"=" và không có "tay/chân" phía trước thì không khớp
    assert.equal([...("TG: 1,5, T 120/80").matchAll(SIDE_RE)].length, 0);
  });
});

describe("stripLabels", () => {
  test("xóa nhãn tham chiếu trong ngoặc và nhãn trần, giữ lại ngoặc khác", () => {
    assert.equal(stripLabels("(tham chiếu WHO 2020) (viết tay)").trim(), "(viết tay)");
    assert.equal(stripLabels("(ref) (BT)").trim(), "(BT)");
    assert.equal(stripLabels("giá trị tham chiếu cho người lớn:").trim(), "cho người lớn:");
    assert.equal(stripLabels("(giá trị tham chiếu cho người lớn)").trim(), "");
  });
});

describe("findReferenceHits", () => {
  test("trả mảng rỗng khi dòng chỉ có số đo bình thường", () => {
    assert.deepEqual(findReferenceHits("HA T: 125/78 mmHg, mạch 74 l/p, SpO2 98%"), []);
  });

  test("nhận số tham chiếu đặt trước ngoặc nhãn và đơn vị đứng sau ngoặc", () => {
    const hits = findReferenceHits("HA: 120/80 (tham chiếu) mmHg");
    assert.equal(hits.length, 1);
    assert.equal(hits[0].value, "120/80");
    assert.equal(hits[0].unit, "mmHg");
    assert.equal(hits[0].listed, true);
  });

  test("nhận nhãn trần đứng đầu mục và bỏ qua nhãn trần nằm giữa câu kể", () => {
    const hits = findReferenceHits("Tham chiếu HA: 126/78 mmHg");
    assert.equal(hits.length, 1);
    assert.equal(hits[0].value, "126/78");
    assert.equal(hits[0].listed, true);
    assert.deepEqual(findReferenceHits("Chưa có tham chiếu: 126/78 mmHg"), []);
  });

  test("nhãn trong ngoặc thiếu dấu hai chấm hoặc mơ hồ chỉ chặn khỏi số đo (listed=false)", () => {
    const unsigned = findReferenceHits("HA (tham chiếu) 126/78");
    assert.equal(unsigned.length, 1);
    assert.equal(unsigned[0].value, "126/78");
    assert.equal(unsigned[0].listed, false);

    // Lưu ý: khi có dấu phẩy trước "(tham chiếu)" và số tiếp theo không có tên chỉ số, hàm gắn nhãn vào số trước với listed=false
    const ambiguous = findReferenceHits("HA: 126/78, (tham chiếu) 115/74");
    assert.equal(ambiguous.length, 1);
    assert.equal(ambiguous[0].value, "126/78");
    assert.equal(ambiguous[0].listed, false);
  });

  test("nhận đủ hai tay cho cả nhãn đứng trước cặp và nhãn đứng sau cặp", () => {
    const front = findReferenceHits("Tham chiếu HA: T 126/78, P 120/80");
    assert.deepEqual(
      front.map((h) => ({ value: h.value, side: h.side, listed: h.listed })),
      [
        { value: "126/78", side: "T", listed: true },
        { value: "120/80", side: "P", listed: true },
      ],
    );

    const back = findReferenceHits("HA T: 126/78, P: 120/80 (tham chiếu)");
    assert.deepEqual(
      back.map((h) => ({ value: h.value, side: h.side, listed: h.listed })),
      [
        { value: "126/78", side: "T", listed: true },
        { value: "120/80", side: "P", listed: true },
      ],
    );
  });
});

describe("VALUE_RE, LEAD_VALUE_RE và TAIL_UNIT_RE", () => {
  test("VALUE_RE khớp số đơn, khoảng, dung sai và đơn vị ở cuối đoạn", () => {
    const m1 = "Glucose 3,9 - 6,4 mmol/L".match(VALUE_RE);
    assert.equal(m1?.[1], "3,9 - 6,4");
    assert.equal(m1?.[2], "mmol/L");

    const m2 = "Nhiệt độ 36,5 ± 0,3 °C".match(VALUE_RE);
    assert.equal(m2?.[1], "36,5 ± 0,3");
    assert.equal(m2?.[2], "°C");
  });

  test("LEAD_VALUE_RE khớp số ở đầu đoạn nhưng không cắt nhầm ngày hoặc giờ", () => {
    const m = "120/80 mmHg, mạch 75".match(LEAD_VALUE_RE);
    assert.equal(m?.[1], "120/80");
    assert.equal(m?.[2], "mmHg");
    assert.equal("12/10/2026".match(LEAD_VALUE_RE), null);
    assert.equal("08:30".match(LEAD_VALUE_RE), null);
  });

  test("TAIL_UNIT_RE khớp đơn vị ngay sau ngoặc và từ chối chữ không phải đơn vị", () => {
    assert.equal(" mmHg, mạch".match(TAIL_UNIT_RE)?.[0], " mmHg");
    assert.equal("°C".match(TAIL_UNIT_RE)?.[0], "°C");
    assert.equal(" cảm giác".match(TAIL_UNIT_RE), null);
  });
});

describe("isCleanGap và resolveKind", () => {
  test("isCleanGap cho phép nhãn bữa ăn, bên, (viết tay), (BT) và chặn chữ lạ", () => {
    assert.equal(isCleanGap(" khi đói (viết tay): "), true);
    assert.equal(isCleanGap(" tay trái (BT): "), true);
    assert.equal(isCleanGap(" sau ăn 2h "), true);
    assert.equal(isCleanGap(" đau đầu nhẹ: "), false);
  });

  test("resolveKind phân loại đúng theo đơn vị, dạng giá trị và cờ clean", () => {
    assert.equal(resolveKind("120/80", "mmHg", "", false), "bp");
    assert.equal(resolveKind("120/80", "", "", false), "bp");
    // Dấu "+/-" là dung sai, không bị hiểu nhầm là huyết áp
    assert.equal(resolveKind("36,5 +/- 0,2", "°C", "forehead", true), "forehead");
    assert.equal(resolveKind("36,5", "°C", "forehead", false), "temp");
    assert.equal(resolveKind("75", "lần", "hr", true), "hr");
    assert.equal(resolveKind("3", "lần", "bp", true), "");
    assert.equal(resolveKind("78", "bpm", "", true), "hr");
    assert.equal(resolveKind("5,4", "mmol/L", "glucose", true), "glucose");
    assert.equal(resolveKind("5,0", "mmol/L", "", true), "");
    assert.equal(resolveKind("98", "%", "spo2", true), "spo2");
    assert.equal(resolveKind("5,8", "%", "", true), "");
    assert.equal(resolveKind("6,5", "", "phUrine", true), "phUrine");
    assert.equal(resolveKind("6,5", "", "phUrine", false), "");
  });
});
