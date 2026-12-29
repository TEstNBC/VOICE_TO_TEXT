// T112: "tăng" đứng ngay trước tên bệnh trong danh sách đóng không còn bị hiểu là kê thêm thuốc.
// Toàn bộ là dữ liệu giả theo mã ca CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { hasNewOrderIntent } from "../lib/merge/new-order-intent.js";
import { NEW_ORDER_PATTERN } from "../lib/merge/pii-guard-patterns.js";
import { containsUnauthorisedDiagnosisOrRx, normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";

const CA001 = getCaseForUser({ id: "user_bacsi1_demo", role: "doctor" }, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const bullet = (line) => `- ${line} [Nguồn: ghi chú]`;

// Trả mảng true/false: dòng nào còn trong ô 4(g) sau sanitizeClaudeDraft
function kept(lines) {
  const draft = replaceEditableBlockInDraft(SKELETON, "sec4fg", lines.map(bullet).join("\n"));
  const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
  assert.equal(res.ok, true, res.error);
  const block = extractEditableBlocksFromDraft(res.text).blocks.sec4fg || "";
  // So theo NFC vì bộ lọc chuẩn hóa văn bản
  return lines.map((line) => block.includes(`- ${line.normalize("NFC")} [`));
}

// Danh sách viết độc lập với regex trong code
const DISEASES = [
  "huyet ap", "men gan", "duong huyet", "mo mau", "lipid mau", "cholesterol", "triglycerid",
  "acid uric", "axit uric", "nhan ap", "tieu cau", "bach cau", "men tim", "ap luc dong mach phoi",
];

describe("T112 — giữ hai dòng hợp lệ", () => {
  test("cặp tiền sử + thuốc đang dùng, cả chữ hoa và NFD", () => {
    for (const pair of [
      ["Tăng huyết áp 5 năm", "Đang dùng amlodipin"],
      ["Tăng huyết áp vô căn", "Đang dùng amlodipin"],
      ["Tăng men gan", "Đang uống silymarin"],
      ["Tiền sử tăng đường huyết", "Đang dùng metformin"],
      ["TĂNG HUYẾT ÁP 5 năm", "Đang dùng amlodipin"],
      ["Tăng huyết áp 5 năm".normalize("NFD"), "Đang dùng amlodipin".normalize("NFD")],
    ]) assert.deepEqual(kept(pair), [true, true], pair.join(" / "));
  });
});

describe("T112 — vẫn bỏ", () => {
  const BLOCKED = [
    "Tăng amlodipin", "tăng liều metformin", "Tăng huyết áp, tăng liều amlodipin", "Tăng huyết áp tăng amlodipin",
    "Tăng lên 2 viên", "Uống paracetamol 500mg ngày 3 lần", "Tăng huyết áp đang dùng amlodipin 5mg",
    "Chẩn đoán tăng huyết áp", "Kê đơn amlodipin cho tăng huyết áp", "Tăng huyết áp, SĐT: 0912345678",
  ];
  // "Tăng lên 2 viên" không có tên thuốc, đứng một mình main cũng giữ; chỉ soát ở hàm hasNewOrderIntent
  const LINES = BLOCKED.filter((s) => s !== "Tăng lên 2 viên");

  test("đứng một dòng: dòng xấu không còn nguyên văn", () => {
    for (const line of LINES) assert.deepEqual(kept([line]), [false], line);
  });

  test("nằm trong cặp dòng: dòng xấu vẫn bị bỏ", () => {
    for (const line of LINES) {
      assert.equal(kept(["Tăng huyết áp 5 năm", line])[1], false, `sau: ${line}`);
      assert.equal(kept([line, "Đang dùng amlodipin"])[0], false, `trước: ${line}`);
    }
  });
});

describe("T112 — hasNewOrderIntent", () => {
  const intent = (s) => hasNewOrderIntent(normalizeNoAccent(s));

  test("tên bệnh trong danh sách không phải ý kê thêm", () => {
    for (const d of DISEASES) assert.equal(hasNewOrderIntent(`tang ${d} dang dung thuoc`), false, d);
  });

  test("chỉnh thuốc, liều, tần suất, tên ngoài danh sách vẫn là ý kê thêm", () => {
    for (const s of [
      "Tăng amlodipin", "tăng liều metformin", "Tăng huyết áp tăng amlodipin", "Tăng lên 2 viên",
      "Tăng cân", "Tăng men", "Huyết áp tăng", "Cần tăng huyết áp", "Tăng huyết áp đang uống 2 viên",
      "Tăng huyết áp đang uống nửa viên", "Tăng huyết áp đang dùng thuốc mỗi ngày", "Tăng huyết áp uống sáng tối",
      "Tăng huyết áp đang dùng amlodipin q8h", "Tăng huyết áp đang dùng amlodipin bid", "Tăng men gan uống mỗi 8 giờ",
    ]) assert.equal(intent(s), true, s);
  });
});

describe("T112 — gộp hồ sơ (lib/merge) dùng chung hàm", () => {
  test("A5 giữ 'Tăng huyết áp ... đang dùng amlodipin', vẫn chặn câu tăng thuốc như main", () => {
    assert.equal(containsUnauthorisedDiagnosisOrRx("Tăng huyết áp, đang dùng amlodipin"), false);
    // Một vế không dấu phẩy: main bỏ nhầm, nay giữ
    assert.equal(containsUnauthorisedDiagnosisOrRx("Tăng huyết áp đang dùng amlodipin"), false);
    assert.equal(containsUnauthorisedDiagnosisOrRx("Đang dùng thuốc, tăng uống amlodipin"), true);
    assert.equal(containsUnauthorisedDiagnosisOrRx("Tăng huyết áp đang dùng thuốc tăng uống amlodipin"), true);
  });

  test("'tăng liều amlodipin' (không động từ dùng thuốc) do bộ lọc nháp Claude chặn", () => {
    assert.deepEqual(kept(["Tăng huyết áp, tăng liều amlodipin"]), [false]);
  });
});

const PIECES = [
  "Tiền sử", "tăng", "huyết áp", "tăng huyết áp", "tăng men gan", "tăng đường huyết", "tăng axit uric",
  "liều", "amlodipin", "metformin", "đang dùng", "đang uống", "uống", "2 viên", "500mg", "ngày 2 lần", "lên",
  "cân", "men", "kê", "cho", "thêm", "nên", "cần", "5 năm", "vô căn", ",", "và", "không",
];

describe("T112 — chỉ nới đúng chỗ (ngẫu nhiên 2000 câu)", () => {
  test("không câu nào chặt hơn; câu được nới chỉ có 'tăng' đứng trước tên bệnh", (t) => {
    let seed = 112;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    let relaxed = 0;
    for (let i = 0; i < 2000; i++) {
      const sentence = Array.from({ length: 1 + rnd(6) }, () => PIECES[rnd(PIECES.length)]).join(" ");
      const norm = normalizeNoAccent(sentence);
      const before = NEW_ORDER_PATTERN.test(norm);
      const after = hasNewOrderIntent(norm);
      if (after) assert.ok(before, `Bản mới chặt hơn: ${sentence}`);
      if (before && !after) {
        relaxed++;
        const rest = norm.split(/\btang\b/).slice(1);
        assert.ok(rest.length > 0, sentence);
        for (const part of rest) assert.ok(DISEASES.some((d) => part.startsWith(` ${d}`)), sentence);
      }
    }
    assert.ok(relaxed > 0, "Vòng ngẫu nhiên không sinh được câu nào được nới");
    t.diagnostic(`T112: ${relaxed} câu được nới`);
  });
});
