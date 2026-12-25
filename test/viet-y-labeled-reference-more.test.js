// Test bổ sung (T84b) cho nhãn tham chiếu và giá trị tham chiếu trong lib/merge/.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  KEYWORD_RE,
  findReferenceHits,
  keywordKind,
} from "../lib/merge/viet-y-labeled-reference-label.js";
import {
  VALUE_RE,
  resolveKind,
} from "../lib/merge/viet-y-labeled-reference-value.js";

describe("keywordKind và KEYWORD_RE — điện giải và nhiều từ khóa cùng dòng", () => {
  test("nhận diện Natri, Kali, Canxi và ánh xạ về nhóm chất khác (chuỗi rỗng)", () => {
    for (const [text, word] of [
      ["Natri: 140", "Natri"],
      ["Kali: 4,0", "Kali"],
      ["Canxi: 2,3", "Canxi"],
    ]) {
      const matches = [...text.matchAll(KEYWORD_RE)];
      assert.equal(matches.length, 1, `Phải khớp đúng 1 từ khóa trong "${text}"`);
      assert.equal(matches[0][0], word);
      assert.equal(keywordKind(matches[0]), "");
    }
  });

  test("ghép nhiều từ khóa trong một dòng kiểm đủ mọi phần tử kết quả", () => {
    const line = "HA: 120/80, Mạch: 75, SpO2: 98%, Đường huyết: 5,4, Natri: 140";
    const found = [...line.matchAll(KEYWORD_RE)].map((m) => [m[0], keywordKind(m)]);
    assert.deepEqual(found, [
      ["HA", "bp"],
      ["Mạch", "hr"],
      ["SpO2", "spo2"],
      ["Đường huyết", "glucose"],
      ["Natri", ""],
    ]);
  });
});

describe("findReferenceHits — dấu ngăn kết thúc mục và điều kiện ghép cặp", () => {
  test("dấu ngăn ';', '|', '(' sau nhãn kết thúc mục nên gắn nhãn vào số trước (listed=true)", () => {
    for (const line of [
      "126/78, (tham chiếu); Mạch 70",
      "126/78, (tham chiếu)| Mạch 70",
      "126/78, (tham chiếu) (ghi chú)",
    ]) {
      const hits = findReferenceHits(line);
      assert.equal(hits.length, 1, `Chỉ bắt 1 số cho "${line}"`);
      assert.equal(hits[0].value, "126/78");
      assert.equal(hits[0].listed, true);
    }
  });

  test("không ghép cặp khi hai bên khác dạng (huyết áp và số đơn)", () => {
    const back = findReferenceHits("HA: T 126/78, P 80 (tham chiếu)");
    assert.deepEqual(
      back.map((h) => ({ value: h.value, listed: h.listed })),
      [{ value: "80", listed: true }],
    );

    const front = findReferenceHits("Tham chiếu HA: T 126/78, P 80");
    assert.deepEqual(
      front.map((h) => ({ value: h.value, side: h.side, listed: h.listed })),
      [{ value: "126/78", side: "T", listed: true }],
    );
  });

  test("không ghép cặp khi hai bên khác đơn vị", () => {
    const diffUnit = findReferenceHits("Tham chiếu Mạch: T 72 l/p, P 75 bpm");
    assert.deepEqual(
      diffUnit.map((h) => ({ value: h.value, unit: h.unit, side: h.side })),
      [{ value: "72", unit: "l/p", side: "T" }],
    );

    const percentSecond = findReferenceHits("Tham chiếu: T 72, P 98%");
    assert.deepEqual(
      percentSecond.map((h) => ({ value: h.value, unit: h.unit, side: h.side })),
      [{ value: "72", unit: "", side: "T" }],
    );
  });

  test("cùng một bên không ghép cặp trong sharedHit và pairHit", () => {
    // Lưu ý: sharedHit chỉ xét khi có từ khóa dẫn đầu (như "HA:"), và từ chối khi hai bên trùng nhau (T và T)
    const sameBackWithKw = findReferenceHits("HA: T 126/78, T 120/80 (tham chiếu)");
    assert.deepEqual(
      sameBackWithKw.map((h) => ({ value: h.value, listed: h.listed })),
      [{ value: "120/80", listed: true }],
    );

    const sameBackNoKw = findReferenceHits("T 126/78, T 120/80 (tham chiếu)");
    assert.deepEqual(
      sameBackNoKw.map((h) => ({ value: h.value, listed: true })),
      [{ value: "120/80", listed: true }],
    );

    const sameFront = findReferenceHits("Tham chiếu HA: T 126/78, T 120/80");
    assert.deepEqual(
      sameFront.map((h) => ({ value: h.value, side: h.side })),
      [{ value: "126/78", side: "T" }],
    );
  });

  test("nhiều nhãn tham chiếu trên một dòng trả đủ mọi phần tử kết quả", () => {
    const hits = findReferenceHits("HA: 120/80 (tham chiếu); Mạch: 75 (ref); Natri: 140 (tham chiếu)");
    assert.deepEqual(
      hits.map((h) => ({ value: h.value, listed: h.listed })),
      [
        { value: "120/80", listed: true },
        { value: "75", listed: true },
        { value: "140", listed: true },
      ],
    );
  });
});

describe("VALUE_RE — số dính số và ký tự đơn vị độ C (℃)", () => {
  test("xử lý đúng số dính dấu chấm/chữ số trước huyết áp và không cắt giữa số dài", () => {
    // Lưu ý: NUM coi "1.126" là số thập phân 1–3 chữ số kèm phần thập phân, nên VALUE_RE nhận trọn "1.126/78" chứ không tách riêng "126/78"
    const dotMatch = "1.126/78".match(VALUE_RE);
    assert.equal(dotMatch?.[1], "1.126/78");

    const hits = findReferenceHits("1.126/78 (tham chiếu)");
    assert.equal(hits.length, 1);
    assert.equal(hits[0].value, "1.126/78");

    // Khi phần trước quá 3 chữ số (số dính số), lookbehind chặn cắt nửa số nên không khớp
    assert.equal("1234.126/78".match(VALUE_RE), null);
    assert.equal("1234/78".match(VALUE_RE), null);
  });

  test("nhận đơn vị ký tự đơn ℃ (U+2103) trong VALUE_RE và resolveKind", () => {
    const m = "36,5℃".match(VALUE_RE);
    assert.equal(m?.[1], "36,5");
    assert.equal(m?.[2], "℃");
    assert.equal(resolveKind("36,5", "℃", "", false), "temp");
  });

  test("đơn vị mmHg luôn là huyết áp dù số không có dấu gạch chéo", () => {
    assert.equal(resolveKind("120", "mmHg", "", true), "bp");
    assert.equal(resolveKind("120", "mmHg", "hr", true), "bp");
  });
});
