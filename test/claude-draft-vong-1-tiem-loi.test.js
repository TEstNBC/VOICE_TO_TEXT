// Kiểm thử bổ sung T69 vòng 1 sau khi tiêm lỗi: từng dòng đứng riêng (không để soát cặp dòng che lấp)
// cho Kirin/Hy Lạp, dòng giả tiêu đề, "YBS nhận định"; giữ offer Claude ở ô bác sĩ đã sửa; và chống chặn nhầm dòng hợp lệ.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { applyAutoDraft, restartDraft } from "../lib/auto-draft/draft-sync.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { planClaudeDraft } from "../lib/claude-draft/accept-plan.js";

const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
const CA001 = getCaseForUser(DOCTOR1, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);

// Đưa đúng MỘT dòng vào một ô để chỉ bộ lọc từng dòng quyết định (không có cặp dòng liền kề)
function runOne(blockKey, line) {
  return sanitizeClaudeDraft({ banNhap: replaceEditableBlockInDraft(SKELETON, blockKey, line), caseRecord: CA001 });
}

function assertDropped(blockKey, line) {
  const res = runOne(blockKey, line);
  assert.equal(res.ok, true, `Không được báo lỗi cấu trúc: ${line}`);
  assert.equal(res.removed.length, 1, `Phải bỏ dòng: ${line}`);
  assert.equal(res.removed[0].count, 1, `Phải đếm 1 dòng bị bỏ: ${line}`);
}

function assertKept(blockKey, line) {
  const res = runOne(blockKey, line);
  const plain = line.replace(/\s*\[Nguồn:[^\]]*\]/, "").trim();
  assert.deepEqual(res.removed, [], `Chặn nhầm dòng hợp lệ (${blockKey}): ${line}`);
  assert.ok(res.text.includes(plain), `Dòng hợp lệ phải còn trong nháp (${blockKey}): ${line}`);
}

describe("T69 vòng 1 (tiêm lỗi) — từng dòng đứng riêng", () => {
  test("mục 4: chữ Kirin/Hy Lạp lẫn trong từ Latin bị bỏ ngay cả khi đứng một mình", () => {
    for (const line of [
      "- K\u0435 đơn: Paracetamol [Nguồn: ghi âm]",
      "- Aml\u03BFdipin 5mg [Nguồn: viết tay]",
      "- Ho kh\u0430n buổi sáng [Nguồn: ghi âm]",
      "- Pneum\u03BFnia",
    ]) {
      assertDropped("sec2a", line);
    }
    assertKept("sec3", "- Creatinin 80 \u00B5mol/L [Nguồn: phiếu xét nghiệm]");
    assertKept("sec3", "- Bilirubin 14 \u03BCmol/L [Nguồn: phiếu xét nghiệm]");
  });

  test("mục 2: dòng giả tiêu đề đứng riêng bị bỏ, Word không xếp nhầm mục", () => {
    for (const line of ["(b) Đề nghị", "6/ Amlodipin sáng", "3/4 ngày nay đau đầu", "Đề nghị kiểm tra mỡ máu", "(c) Stick 3"]) {
      assertDropped("sec2a", line);
      const parsed = parseDraftForVietYTemplate(runOne("sec2a", line).text.split("\n"));
      assert.equal(JSON.stringify(parsed).includes(line), false, `Không được còn trong bản Word: ${line}`);
    }
    for (const line of ["Glucose: 9 mmol/L", "pH nước tiểu: 5", "(d) Nhiệt"]) {
      assertDropped("sec4a", line);
    }
  });

  test("mục 1: dòng 'YBS nhận định:' do Claude viết bị bỏ (chỗ bác sĩ điền)", () => {
    assertDropped("sec4c", "YBS nhận định: đường huyết cao");
    assertDropped("sec4a", "YBS kết luận: Huyết áp ổn");
  });
});

describe("T69 vòng 1 (tiêm lỗi) — offer Claude ở ô bác sĩ đã sửa", () => {
  test("mục 3: ô 2(a) bác sĩ đã sửa, nguồn đổi → offer vẫn là của Claude, không bị thay bằng offer tự ghép", () => {
    const fresh1 = composeLocalDraft({ caseRecord: CA001, speechText: "Ho khan 3 ngày.", doctorNote: "" });
    const base = restartDraft(fresh1.draft);
    const edited = replaceEditableBlockInDraft(base.draft, "sec2a", "- BS tự ghi: ho khan về đêm");
    const claudeText = replaceEditableBlockInDraft(SKELETON, "sec2a", "- Đau đầu 2 ngày [Nguồn: ghi âm, Claude đọc]");

    const planned = planClaudeDraft({ draft: edited, sync: base.sync, fresh: fresh1, skeleton: SKELETON, claudeText });
    assert.equal(planned.result, "applied");
    assert.equal(planned.next.sync.offers.sec2a?.from, "claude");

    const fresh2 = composeLocalDraft({ caseRecord: CA001, speechText: "Ho khan 3 ngày. Thêm đau họng.", doctorNote: "" });
    const after1 = applyAutoDraft({ ...planned.next, fresh: fresh2 });
    const after2 = applyAutoDraft({ ...after1, fresh: fresh1 });
    for (const state of [after1, after2]) {
      assert.equal(state.sync.offers.sec2a?.from, "claude");
      assert.ok(state.sync.offers.sec2a.text.includes("Đau đầu 2 ngày"));
      assert.ok(extractEditableBlocksFromDraft(state.draft).blocks.sec2a.includes("BS tự ghi: ho khan về đêm"));
    }
  });
});

describe("T69 vòng 1 — không chặn nhầm dòng hợp lệ ở đúng ô của nó", () => {
  test("xét nghiệm, sinh hiệu, lời kể, nhiệt, PI và dòng khung nguyên văn đều được giữ", () => {
    const keep = [
      ["sec3", "Glucose: 7,2 mmol/L [Nguồn: phiếu xét nghiệm]"],
      ["sec3", "- WBC 12,4 × 10⁹/L [Nguồn: phiếu xét nghiệm]"],
      ["sec3", "Hb 13,5 g/dL"],
      ["sec3", "Creatinin 80 µmol/L"],
      ["sec4c", "Glucose huyết: 7,2 mmol/L [Nguồn: phiếu xét nghiệm]"],
      ["sec4a", "Áp huyết: T: 128/82 / P: 126/80 mmHg"],
      ["sec2a", "BN kể đau đầu 3 ngày, sốt nhẹ về chiều"],
      ["sec2a", "Tiền sử tăng huyết áp 5 năm"],
      ["sec4fg", "Tiền sử tăng huyết áp 5 năm [Nguồn: ghi âm]"],
      ["sec4d", "Trán (36,50–36,90°C): 36,7"],
      ["sec4e", "Phổi (TAY >3,5–<9): PI(T): 4,2 | PI(P): 4,5"],
    ];
    for (const [key, line] of keep) assertKept(key, line);

    const res = sanitizeClaudeDraft({ banNhap: SKELETON, caseRecord: CA001 });
    assert.deepEqual(res.removed, []);
    assert.equal(res.text, SKELETON);
  });

  // Chặn nhầm phát hiện khi kiểm thử (25/12/2026), đã sửa: hai dòng hợp lệ này phải được giữ
  test("WBC viết hoa, không gạch đầu dòng, không nhãn nguồn vẫn phải giữ", () => {
    assertKept("sec3", "WBC 12,4 × 10⁹/L");
    assertKept("sec3", "ALT 40 U/L");
  });

  test("'Tiền sử ...' không nhãn nguồn trong chính ô 4(g) vẫn phải giữ", () => {
    assertKept("sec4fg", "Tiền sử tăng huyết áp 5 năm");
    assertKept("sec4fg", "- Tiền sử tăng huyết áp 5 năm");
  });
});
