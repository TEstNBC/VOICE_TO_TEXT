// Siết test T69 sau khi tiêm lỗi: câu báo 400 đúng từng trường hợp, soát NFKC, dọn quá hạn trước khi đọc,
// chữ Claude không bị lần tự ghép kế tiếp xoá, và hook useJustApproved chạy thật qua dispatcher giả của React.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { getCaseForUser } from "../lib/cases.js";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { applyAutoDraft, restartDraft } from "../lib/auto-draft/draft-sync.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { loadClaudeDraft, saveClaudeDraft } from "../lib/claude-draft/draft-service.js";
import { planClaudeDraft } from "../lib/claude-draft/accept-plan.js";
import { useJustApproved } from "../hooks/use-just-approved.js";

const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
const CA001 = getCaseForUser(DOCTOR1, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const blocksOf = (draft) => extractEditableBlocksFromDraft(draft).blocks;

function makeCallStore(row = null) {
  const calls = [];
  const fail = (name) => async () => { calls.push(name); throw new Error("không được gọi"); };
  return {
    calls,
    async purgeExpiredDrafts() { calls.push("purge"); return 0; },
    async readDraft() { calls.push("read"); return row; },
    upsertDraft: fail("upsert"), updateStatus: fail("update"), deleteDraft: fail("delete"),
  };
}

describe("tiêu chí 3-5, 8: câu báo và bộ lọc", () => {
  test("mỗi trường hợp 400 trả đúng câu báo của kế hoạch, store không bị gọi", async () => {
    const store = makeCallStore();
    const tooMany = Array.from({ length: 51 }, (_, i) => `Mục ${i}`);
    const cases = [
      [{ banNhap: "   " }, "Bản nháp đang trống."],
      [{ banNhap: SKELETON.replace(/5\/ NỘI NĂNG[\s\S]*?(?=6\/ ĐỊNH HƯỚNG)/, "") }, "Bản nháp thiếu mục: Mục 5 · Mạch lý. Hãy giữ đủ tiêu đề của mẫu."],
      [{ banNhap: SKELETON.replace("Mã ca khám: CA-001", "Mã ca khám: CA-002") }, "Bản nháp ghi mã ca khác với ca đang lưu."],
      [{ banNhap: "x".repeat(60_001) }, "Bản nháp quá dài, hãy rút gọn dưới 11.000 ký tự."],
      [{ banNhap: SKELETON.replace("  [chưa có ý tóm tắt từ ghi âm/viết tay]", `- ${"a".repeat(11_100)}`) }, "Bản nháp quá dài, hãy rút gọn dưới 11.000 ký tự."],
      [{ banNhap: SKELETON, choChuaChac: tooMany }, "Danh sách chỗ chưa chắc hoặc cảnh báo không hợp lệ."],
      [{ banNhap: SKELETON, canhBao: ["x".repeat(501)] }, "Danh sách chỗ chưa chắc hoặc cảnh báo không hợp lệ."],
    ];
    for (const [payload, message] of cases) {
      const res = await saveClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store, ...payload });
      assert.deepEqual([res.status, res.body.error], [400, message]);
    }
    assert.deepEqual(store.calls, []);
  });

  test("SĐT viết bằng chữ số mũ chỉ lộ ra trên bản NFKC: bỏ cả dòng; SĐT fullwidth bị che", () => {
    const draft = SKELETON.replace(
      "  [chưa có ý tóm tắt từ ghi âm/viết tay]",
      "- Liên hệ ⁰⁹¹²³⁴⁵⁶⁷⁸ [Nguồn: ghi âm]\n- Gọi ０９１２３４５６７８ [Nguồn: ghi âm]"
    );
    const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
    assert.equal(res.ok, true);
    assert.deepEqual(res.removed, [{ section: "Mục 2(a) · Nguyên nhân đến khám", count: 1 }]);
    assert.equal(res.text.includes("⁰⁹¹²"), false);
    assert.equal(/0912|５６７/.test(res.text), false);
    assert.ok(blocksOf(res.text).sec2a.includes("Gọi [đã ẩn thông tin định danh]"));
  });

  test("loadClaudeDraft dọn quá hạn trước rồi mới đọc, và trả bản da_nhan", async () => {
    const row = {
      id: "hd_1", status: "da_nhan", banNhap: SKELETON, choChuaChac: [], canhBao: [],
      createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
    };
    const store = makeCallStore(row);
    const res = await loadClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store });
    assert.deepEqual(store.calls, ["purge", "read"]);
    assert.equal(res.body.draft.status, "da_nhan");
  });
});

describe("tiêu chí 11: chữ Claude đã ghép không bị lần tự ghép kế tiếp xoá", () => {
  const claudeSec3 = "  - Glucose: 6,4 mmol/L [Nguồn: phiếu xét nghiệm, Claude đọc]";
  const claudeSec4a = "  Áp huyết: 125/80 mmHg | Nhịp tim: 76 l/p | SpO2: 98%\n  YBS kết luận: [BS điền]";
  const claudeText = replaceEditableBlockInDraft(replaceEditableBlockInDraft(SKELETON, "sec3", claudeSec3), "sec4a", claudeSec4a);

  test("đã có nguồn: đổi lời kể và ghi chú thì ô tự ghép cập nhật, ô Claude điền giữ nguyên", () => {
    const fresh1 = composeLocalDraft({ caseRecord: CA001, speechText: "Ho khan 3 ngày.", doctorNote: "Theo dõi HA buổi sáng." });
    const start = restartDraft(fresh1.draft);
    const applied = planClaudeDraft({ draft: start.draft, sync: start.sync, fresh: fresh1, skeleton: SKELETON, claudeText });
    assert.equal(applied.result, "applied");

    const fresh2 = composeLocalDraft({ caseRecord: CA001, speechText: "Ho khan 3 ngày. Sốt nhẹ về chiều.", doctorNote: "Theo dõi HA buổi sáng." });
    const after = applyAutoDraft({ draft: applied.next.draft, sync: applied.next.sync, fresh: fresh2 });
    const out = blocksOf(after.draft);
    assert.equal(out.sec3, claudeSec3);
    assert.equal(out.sec4a, claudeSec4a);
    assert.equal(out.sec2a, blocksOf(fresh2.draft).sec2a);
    assert.notEqual(out.sec2a, blocksOf(fresh1.draft).sec2a);
    assert.ok(out.sec4fg.includes("Theo dõi HA buổi sáng."));

    // Chạy lại lần nữa với cùng nguồn: không đổi gì
    assert.equal(applyAutoDraft({ ...after, fresh: fresh2 }).draft, after.draft);
  });

  test("nháp trống, chưa có nguồn: đưa Claude vào rồi thêm nguồn thì chữ Claude vẫn còn", () => {
    const fresh0 = composeLocalDraft({ caseRecord: CA001 });
    const applied = planClaudeDraft({ draft: "", sync: null, fresh: fresh0, skeleton: SKELETON, claudeText });
    assert.equal(applied.result, "applied");
    assert.equal(applied.next.draft, claudeText);

    const fresh1 = composeLocalDraft({ caseRecord: CA001, speechText: "Đau đầu 2 ngày." });
    const after = applyAutoDraft({ draft: applied.next.draft, sync: applied.next.sync, fresh: fresh1 });
    const out = blocksOf(after.draft);
    assert.equal(out.sec3, claudeSec3);
    assert.equal(out.sec4a, claudeSec4a);
    assert.ok(after.draft.includes("Đau đầu 2 ngày"));
  });

  test("hook acceptClaudeDraft trả thẳng plan.next (không dựng lại mốc base)", () => {
    const src = readFileSync(new URL("../hooks/use-auto-draft.js", import.meta.url), "utf8");
    const body = src.slice(src.indexOf("const acceptClaudeDraft"), src.indexOf("const handleResolveOffer"));
    assert.ok(body.includes("return plan.next;"));
    assert.equal(/restartDraft\(/.test(body), false);
  });
});

// Dispatcher giả tối thiểu (useRef, useEffect) để chạy hook thật trong node, không cần DOM
function createHookRunner(hook) {
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  const refs = [];
  const effects = [];
  return (props) => {
    let refIndex = 0;
    let effectIndex = 0;
    const pending = [];
    const previous = internals.H;
    internals.H = {
      useRef(initial) {
        if (!(refIndex in refs)) refs[refIndex] = { current: initial };
        return refs[refIndex++];
      },
      useEffect(create, deps) {
        const index = effectIndex++;
        const old = effects[index];
        if (!old || !deps || deps.some((dep, k) => !Object.is(dep, old.deps[k]))) pending.push([index, create, deps]);
      },
    };
    try { hook(props); } finally { internals.H = previous; }
    for (const [index, create, deps] of pending) {
      effects[index]?.cleanup?.();
      effects[index] = { deps, cleanup: create() };
    }
  };
}

describe("tiêu chí 12: hook useJustApproved chạy thật", () => {
  test("không gọi khi mở hoặc đổi sang ca đã duyệt sẵn; gọi đúng một lần khi duyệt ca đang mở", () => {
    const called = [];
    const onApproved = (id) => called.push(id);
    const render = createHookRunner(useJustApproved);

    render({ caseId: "CA-003", workflowStatus: "approved", onApproved });
    render({ caseId: "CA-001", workflowStatus: "pending_review", onApproved });
    render({ caseId: "CA-002", workflowStatus: "approved", onApproved });
    render({ caseId: "CA-002", workflowStatus: "approved", onApproved: (id) => called.push(id) });
    assert.deepEqual(called, []);

    render({ caseId: "CA-001", workflowStatus: "pending_review", onApproved });
    render({ caseId: "CA-001", workflowStatus: "approved", onApproved });
    render({ caseId: "CA-001", workflowStatus: "approved", onApproved: () => called.push("lặp") });
    assert.deepEqual(called, ["CA-001"]);
  });

  test("gọi hàm onApproved mới nhất, không giữ hàm cũ", () => {
    const called = [];
    const render = createHookRunner(useJustApproved);
    render({ caseId: "CA-001", workflowStatus: "draft_saved", onApproved: () => called.push("cũ") });
    render({ caseId: "CA-001", workflowStatus: "approved", onApproved: (id) => called.push(`mới:${id}`) });
    assert.deepEqual(called, ["mới:CA-001"]);
  });
});
