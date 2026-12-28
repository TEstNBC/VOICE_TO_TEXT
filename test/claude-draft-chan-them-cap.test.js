// Kiểm thử T88 vòng sửa 1: soát cặp 2 dòng trên kết quả luật cũ như main trước rồi mới chặn thêm mẫu T88,
// đảm bảo tập dòng giữ lại của sanitizeClaudeDraft luôn là tập con của main và không làm mất dòng hợp lệ lân cận.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import {
  filterSingleLine,
  filterSingleLineBase,
  isExtraBlockedLine,
} from "../lib/claude-draft/draft-line-filter.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";

const CA001 = getCaseForUser({ id: "user_bacsi1_demo", role: "doctor" }, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const bullet = (line) => `- ${line} [Nguồn: ghi âm]`;

// Trả mảng true/false: dòng nào còn trong ô 2(a) sau sanitizeClaudeDraft
function keptInDraft(lines) {
  const draft = replaceEditableBlockInDraft(SKELETON, "sec2a", lines.map(bullet).join("\n"));
  const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
  assert.equal(res.ok, true, res.error);
  const sec2a = extractEditableBlocksFromDraft(res.text).blocks.sec2a || "";
  return lines.map((line) => sec2a.includes(line));
}

describe("T88 vòng sửa 1 — soát cặp như main rồi mới bỏ thêm mẫu T88", () => {
  test("mọi cặp và bộ 3 dòng main bỏ ở Lỗi 1 đều bị bỏ qua sanitizeClaudeDraft", () => {
    const mainDroppedPairs = [
      ["SĐT 0912", "345678 KL: viêm phổi"],
      ["Liên hệ 0912 345", "678 tăng amlodipin"],
      ["CCCD 001203", "004567 Td viêm họng"],
      ["Bệnh nhân Nguyễn", "Văn An, KL viêm phổi"],
      ["Amoxicillin", "500mg Td: viêm họng"],
    ];
    for (const pair of mainDroppedPairs) {
      assert.deepEqual(keptInDraft(pair), [false, false], `Phải bỏ cả hai dòng như main: ${pair.join(" / ")}`);
    }
    // 3 dòng: main giữ dòng 1, bỏ dòng 2 và 3; nhánh cũng giữ dòng 1 và bỏ dòng 2, 3
    assert.deepEqual(keptInDraft(["Ho khan 3 ngày", "KL viêm phổi, gọi 0912", "345 678"]), [true, false, false]);
  });

  test("filterSingleLineBase giữ dòng chỉ khớp T88 để bước cặp soát được, isExtraBlockedLine và filterSingleLine chặn đúng", () => {
    const t88Only = bullet("345678 KL: viêm phổi");
    const baseKept = filterSingleLineBase(t88Only, "sec2a");
    assert.notEqual(baseKept, null);
    assert.equal(isExtraBlockedLine(baseKept), true);
    assert.equal(filterSingleLine(t88Only, "sec2a"), null);
  });

  test("dòng T88 đứng cạnh dòng triệu chứng hợp lệ không làm mất dòng hợp lệ; chèn giữa cặp T88 vẫn chặn cả cặp", () => {
    assert.deepEqual(
      keptInDraft(["Ho khan 3 ngày, sốt nhẹ về chiều", "KL: viêm phổi", "Đau đầu vùng trán 2 ngày nay"]),
      [true, false, true],
    );
    assert.deepEqual(keptInDraft(["Paracetamol", "KL: viêm phổi", "500"]), [false, false, false]);
  });
});
