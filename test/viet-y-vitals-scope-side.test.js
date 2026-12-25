import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clauseBefore,
  dropSincePhrase,
  isOldAfter,
  isOldBefore,
  makeOldValueFilter,
} from "../lib/merge/viet-y-vitals-scope.js";
import {
  isOtherArmDoubtful,
  splitBySide,
  unclearArmAt,
} from "../lib/merge/viet-y-vitals-side.js";

describe("clauseBefore và dropSincePhrase", () => {
  it("cắt mệnh đề từ dấu ngăn gần nhất và không cắt tại dấu phẩy/chấm thập phân", () => {
    const line = "Nhiệt độ 36,5°C; sốt 37.2, HA T: 120/80";
    assert.equal(clauseBefore(line, line.indexOf("120/80")), " HA T: ");
    const decLine = "Nhiệt độ 36,5 và 37.2 đo lúc 8h";
    assert.equal(clauseBefore(decLine, decLine.length), decLine);
  });

  it("bỏ cụm mốc khởi phát triệu chứng nhưng giữ số đo từ hôm qua", () => {
    assert.equal(dropSincePhrase("Đau đầu từ tối hôm qua HA 140/90"), "Đau đầu bệnh HA 140/90");
    assert.equal(dropSincePhrase("Mệt từ 2 tuần trước"), "Mệt bệnh");
    assert.equal(dropSincePhrase("Số đo từ hôm qua 150/90"), "Số đo từ hôm qua 150/90");
    assert.equal(dropSincePhrase("Từ hôm qua đo 150/90"), "Từ hôm qua đo 150/90");
  });
});

describe("isOldBefore và isOldAfter", () => {
  it("loại số cũ, trước đây, số đích và giữ số hôm nay hoặc đã đạt đích", () => {
    const oldLine = "Số cũ: 160/95";
    assert.equal(isOldBefore(oldLine, oldLine.indexOf("160/95")), true);

    const prevLine = "Trước đây HA: 155/90";
    assert.equal(isOldBefore(prevLine, prevLine.indexOf("155/90")), true);

    const targetLine = "HA đích: 130/80";
    assert.equal(isOldBefore(targetLine, targetLine.indexOf("130/80")), true);

    const todayLine = "Hôm nay HA: 122/78";
    assert.equal(isOldBefore(todayLine, todayLine.indexOf("122/78")), false);

    const reachedLine = "HA đã đạt đích 125/75";
    assert.equal(isOldBefore(reachedLine, reachedLine.indexOf("125/75")), false);
  });

  it("tôn trọng commaOnly và bỏ qua mệnh đề bắt đầu bằng từ", () => {
    const dotLine = "Lần trước. HA: 150/90";
    const dotAt = dotLine.indexOf("150/90");
    assert.equal(isOldBefore(dotLine, dotAt, false), true);
    assert.equal(isOldBefore(dotLine, dotAt, true), false);

    const commaLine = "Lần trước, HA: 150/90";
    assert.equal(isOldBefore(commaLine, commaLine.indexOf("150/90"), true), true);

    const sinceLine = "Từ hôm qua, HA: 140/90";
    assert.equal(isOldBefore(sinceLine, sinceLine.indexOf("140/90"), true), false);
  });

  it("nhận biết nhãn số cũ đứng sau và không bắt nhầm lời dẫn cho số kế tiếp", () => {
    const afterSame = "160/95 (lần trước)";
    assert.equal(isOldAfter(afterSame, "160/95".length), true);

    const withPulse = "150/90, mạch 82 hôm qua";
    assert.equal(isOldAfter(withPulse, "150/90".length), true);

    const today = "120/76, hôm nay đo lại";
    assert.equal(isOldAfter(today, "120/76".length), false);

    const leadNext = "120/76, lần trước, HA P: 165/95";
    assert.equal(isOldAfter(leadNext, "120/76".length), false);

    const pointBack = "160/95, đó là số cũ, HA P: 120/78";
    assert.equal(isOldAfter(pointBack, "160/95".length), true);
  });
});

describe("makeOldValueFilter", () => {
  it("loại cặp số cũ và cặp viết liền danh sách, giữ cặp đo hôm nay ở câu sau", () => {
    const cell = "Lần trước: 170/100, 165/95. Hôm nay: 125/78";
    const isOld = makeOldValueFilter();
    const pairs = [...cell.matchAll(/\d{2,3}\/\d{2,3}/g)];
    const flags = pairs.map((m) => isOld(cell, m.index, m.index + m[0].length));
    assert.deepEqual(flags, [true, true, false]);
  });

  it("loại số có nhãn cũ ngay sau và giữ số đo bình thường (mỗi ô một bộ lọc)", () => {
    const oldCell = "HA: 160/95 (hôm qua)";
    const i1 = oldCell.indexOf("160/95");
    assert.equal(makeOldValueFilter()(oldCell, i1, i1 + 6), true);

    // Lưu ý: makeOldValueFilter lưu trạng thái oldEnd theo từng ô, nên cần tạo mới cho mỗi ô.
    const freshCell = "HA: 122/78";
    const i2 = freshCell.indexOf("122/78");
    assert.equal(makeOldValueFilter()(freshCell, i2, i2 + 6), false);
  });
});

describe("isOtherArmDoubtful và unclearArmAt", () => {
  it("đánh dấu dòng tay kia đáng tin hay nghi ngờ theo từ tham chiếu và lời kể", () => {
    assert.equal(isOtherArmDoubtful("- Tay trái: 118/74, Tay phải: 122/78", true), false);
    assert.equal(isOtherArmDoubtful("- Tay trái: 118/74, Tay phải: 120/80 tham chiếu", true), true);
    assert.equal(isOtherArmDoubtful("- Tay trái: 118/74, đau đầu Tay phải: 150/90", true), true);
    assert.equal(isOtherArmDoubtful("- Tay trái: 118/74, Tay phải: 150/90, lần trước", true), true);
  });

  it("trả đúng vị trí bắt đầu không rõ tay trên dòng mở đầu bằng Tay", () => {
    const clean = "- Tay trái: 118/74, Tay phải: 122/78";
    assert.equal(unclearArmAt(clean), clean.length);

    const narrative = "- Tay trái: 118/74, đau ngực tay phải: 150/90";
    assert.equal(unclearArmAt(narrative), narrative.indexOf("tay phải"));

    // Lưu ý (cần xem lại): dòng mở đầu bằng nhãn ngắn T:/P: (không có chữ "Tay") luôn trả về hết dòng,
    // tức không đánh dấu "P: 150/90" sau lời kể triệu chứng là không rõ tay. Nguồn ghi đây là cách ghi cũ, giữ nguyên.
    const shortHead = "T: 118/74, đau ngực P: 150/90";
    assert.equal(unclearArmAt(shortHead), shortHead.length);
  });
});

describe("splitBySide", () => {
  it("tách ô khi có nhãn đổi bên Tay phải/Tay trái", () => {
    const res = splitBySide("118/74, Tay phải: 122/78", true, false);
    assert.equal(res.isLeft, false);
    assert.equal(res.openList, false);
    assert.deepEqual(res.parts, [
      { text: "118/74, ", isLeft: true, afterReference: false },
      { text: "Tay phải: 122/78", isLeft: false, afterReference: false },
    ]);
  });

  it("giữ nguyên bên đầu mục với danh sách HA: P:/T: gọn trong ô", () => {
    const res = splitBySide("HA: P: 110/70, T: 112/72", true, false);
    assert.equal(res.isLeft, true);
    assert.equal(res.openList, true);
    assert.deepEqual(
      res.parts.map((p) => ({ text: p.text.trim(), isLeft: p.isLeft })),
      [
        { text: "HA:", isLeft: true },
        { text: "P: 110/70", isLeft: false },
        { text: ",", isLeft: true },
        { text: "T: 112/72", isLeft: true },
      ],
    );
  });

  it("gán isLeft=null cho đoạn không rõ tay và đánh dấu afterReference sau từ tham chiếu", () => {
    const unclear = splitBySide("118/74 đau đầu tay phải: 150/90", true, false);
    assert.equal(unclear.isLeft, null);
    assert.equal(unclear.parts.at(-1).isLeft, null);

    const withRef = splitBySide("118/74 tham chiếu, Tay phải: 120/80", true, false);
    assert.equal(withRef.parts[0].afterReference, false);
    assert.equal(withRef.parts[1].afterReference, true);
  });
});
