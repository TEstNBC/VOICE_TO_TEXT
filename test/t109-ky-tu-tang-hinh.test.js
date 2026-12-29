// Kiểm thử T109: ký tự tàng hình / dấu cách đặc biệt / "_" không lách được bộ lọc nháp Claude (chỉ chặn thêm, không nới).
// Chỉ dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { getCaseForUser } from "../lib/cases.js";
import { buildDraftSkeleton, sanitizeClaudeDraft, sanitizeClaudeListItem } from "../lib/claude-draft/draft-format.js";
import { stripInvisibleChars } from "../lib/claude-draft/invisible-chars.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";

const CA001 = getCaseForUser({ id: "user_bacsi1_demo", role: "doctor" }, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const bullet = (line) => `- ${line} [Nguồn: ghi âm]`;

// Dòng còn trong ô 2(a) sau sanitizeClaudeDraft (true/false theo từng dòng đầu vào)
function kept(lines, sanitize = sanitizeClaudeDraft) {
  const draft = replaceEditableBlockInDraft(SKELETON, "sec2a", lines.map(bullet).join("\n"));
  const res = sanitize({ banNhap: draft, caseRecord: CA001 });
  assert.equal(res.ok, true, res.error);
  const body = extractEditableBlocksFromDraft(res.text).blocks.sec2a || "";
  // So theo dạng đã chuẩn hóa: dòng lọt qua sẽ xuất hiện với ký tự tàng hình đã bị bỏ/đổi thành dấu cách
  const norm = (s) => stripInvisibleChars(s).replace(/\s+/g, " ");
  const nbody = norm(body);
  return { flags: lines.map((line) => body.includes(line) || nbody.includes(norm(line))), body };
}

const CHARS = {
  "U+200B": "\u200B", "U+200C": "\u200C", "U+200D": "\u200D", "U+2060": "\u2060", "U+FEFF": "\uFEFF",
  "U+00AD": "\u00AD", "U+034F": "\u034F", "U+180E": "\u180E", "U+202A": "\u202A", "U+202E": "\u202E",
  "U+2066": "\u2066", "U+2069": "\u2069", "U+0001": "\u0001", "U+007F": "\u007F", "U+0085": "\u0085",
  "U+3164": "\u3164", "U+00A0": "\u00A0", "U+2003": "\u2003", "U+200A": "\u200A", "U+202F": "\u202F",
  "U+205F": "\u205F", "U+3000": "\u3000",
  "U+2800": "\u2800", "U+FE0F": "\uFE0F", "U+FFFC": "\uFFFC", "U+180B": "\u180B", "U+E0100": "\u{E0100}", "U+E000": "\uE000", "U+2065": "\u2065",
};

// Mỗi dòng nguy hiểm kèm vị trí chèn khác nhau; hàm nhận ký tự c, trả dòng đã chèn
const DANGEROUS = [
  (c) => `Amoxicillin${c} 3${c} lần`,
  (c) => `Amoxicillin${c}3${c}lần`,
  (c) => `A${c}moxicillin 3 lần`,
  (c) => `Amoxicillin 3 l${c}ần`,
  (c) => `CĐ${c}: viêm phổi`,
  (c) => `Kết${c} luận: viêm phổi`,
  (c) => `K${c}ê amoxicillin`,
  (c) => `SĐT 0912${c}345${c}678`,
  (c) => `0${c}9${c}1${c}2${c}3${c}4${c}5${c}6${c}7${c}8`,
  (c) => `CCCD 0012${c}0300${c}4567`,
];
const VALID = [
  "Đang dùng amlodipin", "Theo dõi huyết áp tại nhà", "Sốt 38,5°C", "Creatinin 90 µmol/L",
  "Bạch cầu 10⁹/L", "Diện tích 1,7 m²", "Ho khan ba ngày, đau họng nhẹ",
];

describe("T109: ký tự tàng hình không lách được bộ lọc", () => {
  for (const [name, c] of Object.entries(CHARS)) {
    test(`${name}: mọi dòng nguy hiểm vẫn bị bỏ`, () => {
      const lines = DANGEROUS.map((make) => make(c));
      const { flags, body } = kept(lines);
      if (stripInvisibleChars(c) === " ") {
        // Dấu cách đặc biệt phải cho kết quả Y HỆT dấu cách thường (số điện thoại/CCCD tách bằng dấu cách là hạn chế có từ trước, ngoài phạm vi T109)
        const plain = kept(DANGEROUS.map((make) => make(" "))).flags;
        assert.deepEqual(flags, plain, `khác dấu cách thường: ${JSON.stringify(body)}`);
        return;
      }
      assert.deepEqual(flags, lines.map(() => false), `lọt: ${JSON.stringify(body)}`);
    });
  }

  test("dấu gạch dưới thay dấu cách vẫn bị bỏ", () => {
    const lines = [
      "Amoxicillin_3_lần", "Amoxicillin_500_mg", "CĐ:_viêm_phổi", "Kết_luận:_viêm_phổi", "Kê_amoxicillin",
      "SĐT_0912345678", "CCCD_001203004567", "Amoxicillin_\u200B3_lần", "Amoxicillin\u00A0_3_lần",
    ];
    const { flags, body } = kept(lines);
    assert.deepEqual(flags, lines.map(() => false), `lọt: ${JSON.stringify(body)}`);
  });

  test("mục choChuaChac/canhBao cũng bị chặn", () => {
    for (const raw of ["Amoxicillin\u200B 3\u200B lần", "Amoxicillin_3_lần", "Kết_luận: viêm phổi", "Chẩn_đoán: viêm phổi", "Amoxicillin\u00A03\u00A0lần", "Kê\u034F amoxicillin"]) {
      assert.equal(sanitizeClaudeListItem(raw), null, raw);
    }
    assert.equal(sanitizeClaudeListItem("Đang dùng\u00A0amlodipin"), "Đang dùng amlodipin");
  });

  test("dòng hợp lệ giữ NGUYÊN, không bị biến dạng", () => {
    // Từng dòng riêng (luật cặp dòng liền nhau có từ trước T109 có thể bỏ cả cặp)
    for (const line of VALID) assert.deepEqual(kept([line]).flags, [true], line);
  });

  test("dòng giữ lại không chứa ký tự tàng hình (đã xóa/đổi sang dấu cách thường)", () => {
    const lines = ["Ho\u200B khan\u00A0ba\u2003ngày", "Đau\u034F họng\u202Fnhẹ"];
    const { body } = kept(lines.map((line) => line));
    assert.ok(!/[\u200B\u034F\u00A0\u2003\u202F]/.test(body));
    assert.ok(body.includes("Ho khan ba ngày") && body.includes("Đau họng nhẹ"));
  });

  test("stripInvisibleChars giữ dấu tiếng Việt, °C, µ, ⁹, ², xuống dòng và tab", () => {
    const text = "Đặng Thị Ớt ệ ữ\n\t38,5°C µmol/L 10⁹/L m²";
    assert.equal(stripInvisibleChars(text), text);
  });

  test("ReDoS: dòng 60.000 ký tự tàng hình/lặp xử lý dưới 300 ms", () => {
    for (const unit of ["\u200B", "_", "\u00A0", "\u034F ", "_\u200B"]) {
      const line = unit.repeat(Math.ceil(60000 / unit.length));
      const start = performance.now();
      kept([line, `Amoxicillin${unit.repeat(3)}3`]);
      const ms = performance.now() - start;
      assert.ok(ms < 300, `${JSON.stringify(unit)} mất ${ms.toFixed(0)} ms`);
    }
  });

  // Tính chất tập con so với bản cũ (HEAD) nếu đã chép bản cũ vào thư mục fuzz của phiên làm việc
  const OLD = process.env.T109_OLD_LIB;
  test("tập con: dòng bản cũ bỏ thì bản mới vẫn bỏ", { skip: !OLD || !existsSync(OLD) }, async () => {
    const old = await import(pathToFileURL(`${OLD}/claude-draft/draft-format.js`).href);
    const sample = [...VALID, "Amoxicillin 500mg", "Sốt 3 ngày", "Amoxicillin_3_lần", "KL viêm phổi", "Ho_khan", "Mẹ bị đái tháo đường"];
    for (const line of sample) {
      const oldRes = kept([line], old.sanitizeClaudeDraft);
      const newRes = kept([line]);
      assert.ok(!(newRes.flags[0] && !oldRes.flags[0]), `bản mới giữ dòng bản cũ bỏ: ${line}`);
    }
  });
});
