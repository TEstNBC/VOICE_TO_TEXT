// Kiểm thử trực tiếp extractPiSegmentsByMeridian và parsePiSegmentColumns (Bảng PI 8 kinh).
// Chỉ dùng dữ liệu giả (CA-001), không có thông tin bệnh nhân.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { extractPiSegmentsByMeridian, parsePiSegmentColumns } from "../lib/word-export/viet-y-pi-segments.js";
import { PI_MATCHERS } from "../lib/word-export/viet-y-draft-parser-helpers.js";

const EMPTY = "[trống]";

// Bản rút gọn của normalizeCellText trong viet-y-draft-parser.js (bỏ thẻ nguồn, ô trống -> "[trống]")
function normalizeCellText(raw) {
  const text = String(raw ?? "").replace(/\[Nguồn:[^\]]+\]/gi, "").trim();
  return !text || /^[[(]?trống[\])]?$/i.test(text) ? EMPTY : text;
}

const extract = (lines) => extractPiSegmentsByMeridian(lines, PI_MATCHERS);
const cols = (text, headerLen = 4) => parsePiSegmentColumns({ text, headerLen }, normalizeCellText);

describe("extractPiSegmentsByMeridian — tách đoạn theo kinh", () => {
  test("1. Nhiều kinh trên một dòng: mỗi kinh một đoạn, thẻ [Nguồn:...] bị bỏ, số kinh sau không tràn sang kinh trước", () => {
    const map = extract(["Phổi: PI(T): 4,2; PI(P): 5.1 [Nguồn: CA-001]; Tâm bào: PI(T): 3,9; PI(P): ?"]);
    assert.deepEqual([...map.keys()], ["phoi", "tambao"]);
    assert.deepEqual(map.get("phoi"), { headerLen: 4, text: "Phổi: PI(T): 4,2; PI(P): 5.1" });
    assert.deepEqual(map.get("tambao"), { headerLen: 7, text: "Tâm bào: PI(T): 3,9; PI(P): ?" });
  });

  test("2. Dấu phân cách thừa cuối đoạn giữa dòng bị cắt (' ; | -'), thập phân ',' và '.' giữ nguyên", () => {
    const map = extract(["Phổi: PI(T): 4,2; PI(P): 5.1 ; | - Thận: PI(T): 3,1"]);
    assert.equal(map.get("phoi").text, "Phổi: PI(T): 4,2; PI(P): 5.1");
    assert.equal(map.get("than").text, "Thận: PI(T): 3,1");
  });

  test("3. Đoạn cuối dòng chỉ cắt khoảng trắng và ';' ở cuối, giữ nguyên dấu '|' hay '?'", () => {
    const map = extract(["Phổi: T: 4,2 | P: ? ;  "]);
    assert.equal(map.get("phoi").text, "Phổi: T: 4,2 | P: ?");
    const piped = extract(["Phổi: T: 4 |"]);
    assert.equal(piped.get("phoi").text, "Phổi: T: 4 |");
  });

  test("4. Dòng kinh dạng ghép bằng '|': 'Phổi: T: 4,2 | P: 5,1 | Tâm bào: T: 3,3' tách đúng", () => {
    const map = extract(["Phổi: T: 4,2 | P: 5,1 | Tâm bào: T: 3,3"]);
    assert.equal(map.get("phoi").text, "Phổi: T: 4,2 | P: 5,1");
    assert.equal(map.get("tambao").text, "Tâm bào: T: 3,3");
  });

  test("5. Tên kinh trong câu ghi chú không phải heading nên không tạo đoạn", () => {
    assert.equal(extract(["Ghi chú: thận yếu, phổi ổn"]).size, 0);
  });

  test("6. Chỉ giữ lần xuất hiện đầu tiên của mỗi kinh, dòng lặp sau không ghi đè", () => {
    const map = extract(["Phổi: PI(T): 4,2", "Phổi: PI(T): 9,9"]);
    assert.equal(map.size, 1);
    assert.equal(map.get("phoi").text, "Phổi: PI(T): 4,2");
  });

  test("7. Tên kinh nhiều từ ('Tâm bào', 'Can tỳ') được tách đúng khoá và headerLen đủ cả tên", () => {
    const map = extract(["Tâm bào: PI(T): 3,3; Can tỳ: PI(T): 2,8"]);
    assert.deepEqual([...map.keys()], ["tambao", "canty"]);
    assert.equal(map.get("canty").headerLen, 6);
    assert.equal(map.get("canty").text, "Can tỳ: PI(T): 2,8");
  });
});

describe("parsePiSegmentColumns — đọc 5 cột", () => {
  test("8. Segment null trả đúng 5 ô '[trống]'", () => {
    assert.deepEqual(parsePiSegmentColumns(null, normalizeCellText), Array(5).fill(EMPTY));
  });

  test("9. Có '|': ô có nhãn vào đúng cột, giữ thập phân và '?'", () => {
    assert.deepEqual(
      cols("Phổi: PI(T): 4,2 | PI(P): 5.1 | PR(T): 1,1 | PR(P): ? | Sóng: không đều"),
      ["4,2", "5.1", "1,1", "?", "không đều"],
    );
  });

  test("10. Có '|': nhãn Trái/Phải/PR Trái/PR Phải/Wave và T/P đều được nhận", () => {
    assert.deepEqual(cols("Phổi: Trái: 4 | Phải: 5 | PR Trái: 6 | PR Phải: 7 | Wave: x"), ["4", "5", "6", "7", "x"]);
    assert.deepEqual(cols("Phổi: T: 4 | P: 5"), ["4", "5", EMPTY, EMPTY, EMPTY]);
  });

  test("11. Có '|': ô không nhãn vào ô trống kế tiếp, ô đã có nhãn không bị chiếm chỗ", () => {
    assert.deepEqual(cols("Phổi: 4,2 | PI(P): 5,1 | 7 | 8 | 9"), ["4,2", "5,1", "7", "8", "9"]);
    assert.deepEqual(cols("Phổi: 4 | PR(T): 6 | 5"), ["4", "5", "6", EMPTY, EMPTY]);
    assert.deepEqual(cols("Phổi | 4 | 5 | 6"), ["4", "5", "6", EMPTY, EMPTY]);
  });

  test("12. Có '|': ô '[trống]' qua normalizeCellText vẫn là '[trống]' và không đẩy ô sau lệch cột", () => {
    assert.deepEqual(cols("Phổi: PI(T): [trống] | PI(P): 3"), [EMPTY, "3", EMPTY, EMPTY, EMPTY]);
  });

  test("13. Không '|': đọc đủ 5 cột theo nhãn, nhãn 'Sóng không đều' và thập phân ',' '.'", () => {
    assert.deepEqual(
      cols("Phổi: PI(T): 4,2; PI(P): 5,1; PR(T): 3; PR(P): 3.5; Sóng không đều: có"),
      ["4,2", "5,1", "3", "3.5", "có"],
    );
  });

  test("14. Không '|': giá trị [..], (..) và '?' giữ nguyên", () => {
    assert.deepEqual(
      cols("Phổi: PI(T): [4,2]; PI(P): (5,1); PR(T): ?; PR(P): 3 ?"),
      ["[4,2]", "(5,1)", "?", "3 ?", EMPTY],
    );
  });

  test("15. Không '|': ô trống không nuốt nhãn kế tiếp", () => {
    assert.deepEqual(cols("Phổi: PI(T): ; PI(P): 5,1; Sóng: đều"), [EMPTY, "5,1", EMPTY, EMPTY, "đều"]);
    // Không có ';' giữa hai nhãn: chỉ lookahead NOT_NEXT_FIELD_LABEL mới ngăn ô PI(T) nuốt chữ "PI(P)"
    assert.deepEqual(cols("Phổi: PI(T): PI(P): 5,1"), [EMPTY, "5,1", EMPTY, EMPTY, EMPTY]);
  });

  test("16. Không '|': nhãn ngắn T:/P: được dùng, PR(T) không bị đọc nhầm thành PI(T)", () => {
    assert.deepEqual(cols("Phổi: T: 4; P: 5; PR(T): 6"), ["4", "5", "6", EMPTY, EMPTY]);
    assert.deepEqual(cols("Phổi: PR(T): 6; T: 4"), ["4", EMPTY, "6", EMPTY, EMPTY]);
  });
});
