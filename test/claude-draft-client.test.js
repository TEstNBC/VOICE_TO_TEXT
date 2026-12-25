// Kiểm thử PHẦN B (T69): client giao tiếp /api/nhap-claude, tách thẻ [?], ghép từng ô planClaudeDraft, isJustApproved và tranh chấp trạng thái.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { restartDraft } from "../lib/auto-draft/draft-sync.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { fetchClaudeDraft, patchClaudeDraft, removeClaudeDraft, splitUncertainParts } from "../lib/claude-draft/client.js";
import { planClaudeDraft } from "../lib/claude-draft/accept-plan.js";
import { isJustApproved } from "../hooks/use-just-approved.js";
import { createClaudeDraftController } from "../hooks/use-claude-draft.js";

const CASE_1 = SAMPLE_CASES[0];
const SKELETON_1 = composeVietYDraft({ caseRecord: CASE_1 });
const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function buildClaudeSample({
  sec2a = "  - Đau đầu 2 ngày, mất ngủ [Nguồn: ghi âm]",
  sec3 = "  - Glucose: 6,4 mmol/L [Nguồn: phiếu xét nghiệm, Claude đọc]",
  sec4a = "  Áp huyết: 125/80 mmHg | Nhịp tim: 76 l/p | SpO2: 98%\n  YBS kết luận: [BS điền]",
  sec4fg,
} = {}) {
  let draft = replaceEditableBlockInDraft(SKELETON_1, "sec2a", sec2a);
  draft = replaceEditableBlockInDraft(draft, "sec3", sec3);
  draft = replaceEditableBlockInDraft(draft, "sec4a", sec4a);
  return sec4fg !== undefined ? replaceEditableBlockInDraft(draft, "sec4fg", sec4fg) : draft;
}

describe("client.js: fetchClaudeDraft, patchClaudeDraft, removeClaudeDraft và splitUncertainParts", () => {
  test("gọi đúng phương thức/body cho GET, PATCH, DELETE (có id và không id) và ẩn chi tiết lỗi mạng", async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, method: init?.method, cache: init?.cache, body: init?.body ? JSON.parse(init.body) : null });
      if (init?.method === "GET") return jsonRes(200, { draft: { id: "hd_1", status: "da_nhan", banNhap: SKELETON_1 } });
      return jsonRes(200, { ok: true });
    };

    const getRes = await fetchClaudeDraft({ caseId: "CA-001", fetchImpl });
    assert.equal(getRes.ok && getRes.data.draft.id === "hd_1" && getRes.data.draft.status === "da_nhan", true);
    assert.deepEqual([calls[0].url, calls[0].method, calls[0].cache], ["/api/nhap-claude?caseId=CA-001", "GET", "no-store"]);

    await patchClaudeDraft({ caseId: "CA-001", id: "hd_1", status: "da_nhan", fetchImpl });
    assert.deepEqual(calls[1].body, { caseId: "CA-001", id: "hd_1", status: "da_nhan" });
    await removeClaudeDraft({ caseId: "CA-001", id: "hd_1", fetchImpl });
    assert.deepEqual(calls[2].body, { caseId: "CA-001", id: "hd_1" });
    await removeClaudeDraft({ caseId: "CA-001", fetchImpl });
    assert.deepEqual(calls[3].body, { caseId: "CA-001" });
    assert.equal("id" in calls[3].body, false);

    const netErr = await fetchClaudeDraft({ caseId: "CA-001", fetchImpl: async () => { throw new Error("socket secret"); } });
    assert.equal(netErr.ok || netErr.data.error.includes("secret"), false);
  });

  test("splitUncertainParts tách đúng [?], [36,5?], [không rõ], bỏ qua thẻ hệ thống và bảo toàn văn bản", () => {
    assert.deepEqual(splitUncertainParts(""), []);
    const sample = "Trán: [36,5?] °C, mạch [?], chữ [không rõ nét] - Ho [Nguồn: ghi âm]\n[Người nói 1]: [đã ẩn thông tin định danh]";
    const parts = splitUncertainParts(sample);
    assert.equal(parts.map((p) => p.text).join(""), sample);
    assert.deepEqual(parts.filter((p) => p.uncertain).map((p) => p.text), ["[36,5?]", "[?]", "[không rõ nét]"]);
  });
});

describe("accept-plan.js: planClaudeDraft (tiêu chí 11)", () => {
  test("chặn invalid, pending offers và needs_confirm; cho thay toàn bộ khi allowReplace = true", () => {
    const claudeText = buildClaudeSample();
    assert.equal(planClaudeDraft({ draft: "", skeleton: SKELETON_1, claudeText: "   " }).result, "invalid");
    assert.equal(planClaudeDraft({ draft: "", skeleton: SKELETON_1, claudeText: claudeText.replace("5/ NỘI NĂNG", "MỤC LẠ") }).result, "invalid");

    const withOffer = { base: {}, ai: {}, offers: { sec2a: { text: "mới", from: "auto" } } };
    const pending = planClaudeDraft({ draft: SKELETON_1, sync: withOffer, skeleton: SKELETON_1, claudeText });
    assert.equal(pending.result, "pending");
    assert.equal(pending.next.sync, withOffer);

    const broken = "Ghi chú tự do bác sĩ gõ không có tiêu đề mẫu";
    assert.equal(planClaudeDraft({ draft: broken, skeleton: SKELETON_1, claudeText, allowReplace: false }).result, "needs_confirm");
    const replaced = planClaudeDraft({ draft: broken, skeleton: SKELETON_1, claudeText, allowReplace: true });
    assert.equal(replaced.result === "applied" && replaced.next.draft === claudeText, true);
  });

  test("điền ô trống; giữ nguyên ô tự ghép, ô bác sĩ sửa và ghi chú 4(g), đưa bản khác của Claude vào offers", () => {
    const fresh = composeLocalDraft({ caseRecord: CASE_1, speechText: "Ho khan 3 ngày.", doctorNote: "Theo dõi HA buổi sáng." });
    const baseState = restartDraft(fresh.draft);
    const doctorEdited4b = "  pH nước tiểu: 6,8 | pH nước bọt: 7,1\n  YBS kết luận: Ổn định";
    const currentDraft = replaceEditableBlockInDraft(baseState.draft, "sec4b", doctorEdited4b);
    const applied = planClaudeDraft({
      draft: currentDraft, sync: baseState.sync, fresh, skeleton: SKELETON_1,
      claudeText: buildClaudeSample({ sec4fg: "  - Tiền sử viêm dạ dày [Nguồn: viết tay]" }),
    });
    assert.equal(applied.result, "applied");
    const outBlocks = extractEditableBlocksFromDraft(applied.next.draft).blocks;
    const prevBlocks = extractEditableBlocksFromDraft(currentDraft).blocks;

    assert.ok(outBlocks.sec3.includes("Glucose: 6,4 mmol/L") && outBlocks.sec4a.includes("125/80 mmHg"));
    assert.deepEqual([outBlocks.sec2a, outBlocks.sec4b, outBlocks.sec4fg], [prevBlocks.sec2a, doctorEdited4b, prevBlocks.sec4fg]);
    assert.ok(applied.next.sync.offers.sec2a?.text.includes("Đau đầu 2 ngày"));
    assert.ok(applied.next.sync.offers.sec4fg?.text.includes("Tiền sử viêm dạ dày"));
    assert.equal(applied.next.sync.offers.sec4b, undefined);

    const noClaude4g = planClaudeDraft({ draft: currentDraft, sync: baseState.sync, fresh, skeleton: SKELETON_1, claudeText: buildClaudeSample() });
    assert.equal(extractEditableBlocksFromDraft(noClaude4g.next.draft).blocks.sec4fg, prevBlocks.sec4fg);
    assert.equal(noClaude4g.next.sync.offers.sec4fg, undefined);
  });
});

describe("isJustApproved và createClaudeDraftController (tiêu chí 12 & bảng tranh chấp)", () => {
  test("isJustApproved sai khi mở/đổi sang ca đã duyệt sẵn, đúng khi duyệt ca đang mở", () => {
    assert.equal(isJustApproved(null, { caseId: "CA-001", workflowStatus: "approved" }), false);
    assert.equal(isJustApproved({ caseId: "CA-001", workflowStatus: "pending_review" }, { caseId: "CA-002", workflowStatus: "approved" }), false);
    assert.equal(isJustApproved({ caseId: "CA-001", workflowStatus: "approved" }, { caseId: "CA-001", workflowStatus: "approved" }), false);
    assert.equal(isJustApproved({ caseId: "CA-001", workflowStatus: "approved" }, { caseId: "CA-001", workflowStatus: "returned" }), false);
    assert.equal(isJustApproved({ caseId: "CA-001", workflowStatus: "pending_review" }, { caseId: "CA-001", workflowStatus: "approved" }), true);
  });

  test("xử lý 503, lỗi PATCH bật needsAck, 409 tải lại bản mới, discard theo id và duyệt khi PATCH đang bay", async () => {
    let serverDraft = { id: "hd_old", status: "cho_duyet", banNhap: SKELETON_1 };
    let [nextGet, nextPatch, nextDel, holdPatch, releasePatch] = [503, 503, 409, false, null];

    const ctrl = createClaudeDraftController({
      fetchImpl: async (_url, init) => {
        if (init?.method === "GET") return nextGet === 200 ? jsonRes(200, { draft: serverDraft }) : jsonRes(nextGet, { error: "Lỗi máy chủ" });
        if (init?.method === "PATCH") {
          if (holdPatch) { holdPatch = false; await new Promise((r) => { releasePatch = r; }); }
          return nextPatch === 200 ? jsonRes(200, { updated: true }) : jsonRes(nextPatch, { error: "Xung đột" });
        }
        return nextDel === 200 ? jsonRes(200, { deleted: true }) : jsonRes(nextDel, { error: "Chưa xoá được" });
      },
    });

    await ctrl.loadCase("CA-001");
    assert.equal(ctrl.getState("CA-001").errorMessage, "Chưa kiểm tra được nháp từ Claude.");
    nextGet = 200;
    await ctrl.reload("CA-001");
    assert.equal(ctrl.getState("CA-001").draft?.id, "hd_old");

    await ctrl.markReceived("CA-001");
    assert.equal(ctrl.getState("CA-001").needsAck && ctrl.getState("CA-001").errorMessage === "Đã đưa vào bản nháp nhưng chưa ghi được trạng thái.", true);
    await ctrl.loadCase("CA-001");
    assert.equal(ctrl.getState("CA-001").needsAck, true);

    nextPatch = 200;
    await ctrl.markReceived("CA-001");
    assert.equal(ctrl.getState("CA-001").draft?.status === "da_nhan" && !ctrl.getState("CA-001").needsAck, true);

    serverDraft = { id: "hd_new", status: "cho_duyet", banNhap: SKELETON_1 };
    await ctrl.discard("CA-001");
    assert.equal(ctrl.getState("CA-001").draft?.id === "hd_new" && ctrl.getState("CA-001").draft?.status === "cho_duyet", true);

    nextPatch = 503;
    nextDel = 503;
    holdPatch = true;
    const patchPromise = ctrl.markReceived("CA-001");
    const removeFail = ctrl.remove("CA-001");
    releasePatch();
    await Promise.all([patchPromise, removeFail]);
    assert.equal(!ctrl.getState("CA-001").needsAck && ctrl.getState("CA-001").errorMessage === "Chưa xoá được", true);
    assert.equal(ctrl.getState("CA-002").errorMessage, "");

    nextDel = 200;
    await ctrl.remove("CA-001");
    assert.equal(ctrl.getState("CA-001").draft === null && ctrl.getState("CA-001").errorMessage === "", true);
  });

  test("quét tĩnh PHẦN B: mọi tệp dưới 200 dòng và tuân thủ quy chuẩn an toàn trình duyệt", () => {
    const files = ["lib/claude-draft/client.js", "lib/claude-draft/accept-plan.js", "lib/claude-draft/draft-controller.js", "lib/claude-draft/draft-line-filter.js", "hooks/use-auto-draft.js", "hooks/use-just-approved.js", "hooks/use-claude-draft.js", "test/claude-draft-client.test.js"];
    const forbiddenStorage = new RegExp("\\b(?:local" + "Storage|session" + "Storage|process\\.env)\\b");
    const forbiddenConfirm = new RegExp("window\\.con" + "firm");
    for (const rel of files) {
      const src = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
      assert.ok(src.split(/\r?\n/).length < 200, `Quá 200 dòng: ${rel}`);
      if (!rel.startsWith("test/")) {
        assert.equal(/\bconsole\./.test(src) || forbiddenStorage.test(src), false, rel);
        if (rel !== "hooks/use-auto-draft.js") assert.equal(forbiddenConfirm.test(src), false, rel);
      }
    }
  });
});
