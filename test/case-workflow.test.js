// Kiểm thử tự động vòng đời 5 trạng thái duyệt hồ sơ (lib/review/case-workflow.js).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createEmptyCaseDraft } from "../lib/doctor-workspace-helpers.js";
import {
  CASE_WORKFLOW_STATUSES,
  WORKFLOW_STEPS,
  canExportWord,
  getWorkflowBadgeMeta,
  isCaseLockedForEditing,
  transitionCaseWorkflow,
} from "../lib/review/case-workflow.js";

describe("case-workflow (5 trạng thái duyệt hồ sơ)", () => {
  test("1. định nghĩa đủ 5 trạng thái chuẩn và danh sách 5 bước WORKFLOW_STEPS", () => {
    assert.deepEqual(Object.values(CASE_WORKFLOW_STATUSES), [
      "empty",
      "draft",
      "pending_review",
      "returned",
      "approved",
    ]);
    assert.equal(WORKFLOW_STEPS.length, 5);
    assert.deepEqual(
      WORKFLOW_STEPS.map((item) => item.status),
      ["empty", "draft", "pending_review", "returned", "approved"]
    );
  });

  test("2. getWorkflowBadgeMeta trả đúng nhãn tiếng Việt và tone class cho cả 5 trạng thái", () => {
    assert.deepEqual(getWorkflowBadgeMeta("empty"), {
      label: "Chưa có bản nháp",
      toneClassName: "border border-line bg-page text-muted",
    });
    assert.deepEqual(getWorkflowBadgeMeta("draft"), {
      label: "Bản nháp",
      toneClassName: "border border-brand-soft-line bg-brand-soft text-brand-ink",
    });
    assert.deepEqual(getWorkflowBadgeMeta("draft", { savedAt: "09:15" }), {
      label: "Bản nháp · Đã lưu 09:15",
      toneClassName: "border border-brand-soft-line bg-brand-soft text-brand-ink",
    });
    assert.deepEqual(getWorkflowBadgeMeta("pending_review"), {
      label: "Chờ bác sĩ duyệt",
      toneClassName: "border border-alert-line bg-alert-soft text-alert-ink",
    });
    assert.deepEqual(getWorkflowBadgeMeta("returned"), {
      label: "Cần chỉnh sửa",
      toneClassName: "border border-alert-line bg-alert-soft text-alert-ink",
    });
    assert.deepEqual(getWorkflowBadgeMeta("returned", { savedAt: "10:05" }), {
      label: "Cần chỉnh sửa · Đã lưu 10:05",
      toneClassName: "border border-alert-line bg-alert-soft text-alert-ink",
    });
    assert.deepEqual(getWorkflowBadgeMeta("approved", { approvedAt: "09:30" }), {
      label: "Đã duyệt & ký · 09:30",
      toneClassName: "bg-ok-soft text-ok-ink",
    });
  });

  test("3. isCaseLockedForEditing chỉ khóa ở pending_review và approved", () => {
    assert.equal(isCaseLockedForEditing("empty"), false);
    assert.equal(isCaseLockedForEditing("draft"), false);
    assert.equal(isCaseLockedForEditing("returned"), false);
    assert.equal(isCaseLockedForEditing("pending_review"), true);
    assert.equal(isCaseLockedForEditing("approved"), true);
  });

  test("4. chuyển đổi trọn vòng: empty -> draft -> pending_review -> returned -> pending_review -> approved -> returned", () => {
    let state = createEmptyCaseDraft();
    assert.equal(state.workflowStatus, "empty");
    assert.equal(canExportWord(state), false);

    // empty -> draft
    let res = transitionCaseWorkflow(state, {
      type: "EDIT_DRAFT",
      text: "- Ho khan 3 ngày. [Nguồn: ghi âm]",
    });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.workflowStatus, "draft");

    // SAVE_DRAFT lưu giờ
    res = transitionCaseWorkflow(state, { type: "SAVE_DRAFT", timestamp: "09:10" });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.workflowStatus, "draft");
    assert.equal(state.savedAt, "09:10");

    // draft -> pending_review
    res = transitionCaseWorkflow(state, { type: "SUBMIT_REVIEW" });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.workflowStatus, "pending_review");
    assert.equal(state.approvalConfirmed, false);

    // pending_review -> returned
    res = transitionCaseWorkflow(state, { type: "RETURN_FOR_REVISION" });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.workflowStatus, "returned");

    // sửa trong trạng thái returned giữ nguyên returned
    res = transitionCaseWorkflow(state, {
      type: "EDIT_DRAFT",
      text: "- Ho khan 3 ngày, không sốt. [Nguồn: ghi âm]",
    });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.workflowStatus, "returned");

    // returned -> pending_review -> tick xác nhận -> approved
    state = transitionCaseWorkflow(state, { type: "SUBMIT_REVIEW" }).state;
    state = transitionCaseWorkflow(state, { type: "TOGGLE_APPROVAL_CONFIRM", checked: true }).state;
    res = transitionCaseWorkflow(state, {
      type: "APPROVE_AND_SIGN",
      timestamp: "09:25",
      doctorLabel: "BS. Nguyễn An",
    });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.workflowStatus, "approved");
    assert.equal(state.approvedAt, "09:25");
    assert.equal(state.approvedBy, "BS. Nguyễn An");
    assert.equal(canExportWord(state), true);

    // ghi nhận thời điểm xuất Word
    res = transitionCaseWorkflow(state, { type: "MARK_EXPORTED", timestamp: "09:26" });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.exportedAt, "09:26");

    // mở khóa từ approved -> returned và xóa sạch dấu ký/xuất cũ
    res = transitionCaseWorkflow(state, { type: "RETURN_FOR_REVISION" });
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.workflowStatus, "returned");
    assert.equal(state.approvalConfirmed, false);
    assert.equal(state.approvedAt, "");
    assert.equal(state.approvedBy, "");
    assert.equal(state.exportedAt, "");
    assert.equal(canExportWord(state), false);
  });

  test("5. chặn gửi duyệt khi bản nháp rỗng hoặc chỉ có khoảng trắng", () => {
    const empty = createEmptyCaseDraft();
    const resEmpty = transitionCaseWorkflow(empty, { type: "SUBMIT_REVIEW" });
    assert.equal(resEmpty.ok, false);
    assert.equal(resEmpty.state.workflowStatus, "empty");

    const blankDraft = { ...empty, workflowStatus: "draft", mergedDraft: "   \n\t  " };
    const resBlank = transitionCaseWorkflow(blankDraft, { type: "SUBMIT_REVIEW" });
    assert.equal(resBlank.ok, false);
  });

  // T89: hành vi cũ (về empty) đã đổi — xóa hết chữ khi đang returned thì GIỮ returned, vẫn không gửi duyệt được
  test("6. khi đang returned mà xóa hết chữ thì vẫn giữ returned và không thể gửi duyệt", () => {
    const returned = {
      ...createEmptyCaseDraft(),
      workflowStatus: "returned",
      mergedDraft: "- Ho khan. [Nguồn: ghi âm]",
    };
    const cleared = transitionCaseWorkflow(returned, { type: "EDIT_DRAFT", text: "   " });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.state.workflowStatus, "returned");

    const submitRes = transitionCaseWorkflow(cleared.state, { type: "SUBMIT_REVIEW" });
    assert.equal(submitRes.ok, false);
  });

  test("7. chặn lưu nháp khi bản nháp rỗng hoặc khi hồ sơ đang bị khóa", () => {
    const empty = createEmptyCaseDraft();
    assert.equal(transitionCaseWorkflow(empty, { type: "SAVE_DRAFT", timestamp: "09:00" }).ok, false);

    const pending = { ...empty, workflowStatus: "pending_review", mergedDraft: "- Ho. [Nguồn: ghi âm]" };
    assert.equal(transitionCaseWorkflow(pending, { type: "SAVE_DRAFT", timestamp: "09:00" }).ok, false);
  });

  test("8. chặn ký xác nhận khi chưa tick approvalConfirmed", () => {
    const pending = {
      ...createEmptyCaseDraft(),
      workflowStatus: "pending_review",
      mergedDraft: "- Ho khan. [Nguồn: ghi âm]",
      approvalConfirmed: false,
    };
    const res = transitionCaseWorkflow(pending, {
      type: "APPROVE_AND_SIGN",
      timestamp: "09:20",
      doctorLabel: "BS. Minh",
    });
    assert.equal(res.ok, false);
    assert.equal(res.state.workflowStatus, "pending_review");
    assert.equal(canExportWord(res.state), false);
  });

  test("9. chặn tick approvalConfirmed khi hồ sơ không ở trạng thái pending_review", () => {
    const draft = { ...createEmptyCaseDraft(), workflowStatus: "draft", mergedDraft: "- Ho. [Nguồn: ghi âm]" };
    const res = transitionCaseWorkflow(draft, { type: "TOGGLE_APPROVAL_CONFIRM", checked: true });
    assert.equal(res.ok, false);
    assert.equal(res.state.approvalConfirmed, false);
  });

  test("10. chặn chỉnh sửa bản nháp (EDIT_DRAFT) khi đang pending_review hoặc approved", () => {
    for (const lockedStatus of ["pending_review", "approved"]) {
      const state = {
        ...createEmptyCaseDraft(),
        workflowStatus: lockedStatus,
        mergedDraft: "- Nội dung gốc. [Nguồn: ghi âm]",
        approvalConfirmed: lockedStatus === "approved",
      };
      const res = transitionCaseWorkflow(state, { type: "EDIT_DRAFT", text: "Bị sửa lén" });
      assert.equal(res.ok, false);
      assert.equal(res.state.mergedDraft, "- Nội dung gốc. [Nguồn: ghi âm]");
    }
  });

  test("11. chặn RETURN_FOR_REVISION khi đang empty hoặc draft và chặn hành động không hợp lệ", () => {
    const draft = { ...createEmptyCaseDraft(), workflowStatus: "draft", mergedDraft: "- Ho. [Nguồn: ghi âm]" };
    assert.equal(transitionCaseWorkflow(draft, { type: "RETURN_FOR_REVISION" }).ok, false);
    assert.equal(transitionCaseWorkflow(draft, { type: "UNKNOWN_ACTION" }).ok, false);
  });

  test("12. canExportWord và MARK_EXPORTED chỉ hợp lệ khi approved + approvalConfirmed=true + có chữ", () => {
    const missingConfirm = {
      ...createEmptyCaseDraft(),
      workflowStatus: "approved",
      approvalConfirmed: false,
      mergedDraft: "- Ho khan. [Nguồn: ghi âm]",
    };
    assert.equal(canExportWord(missingConfirm), false);
    assert.equal(transitionCaseWorkflow(missingConfirm, { type: "MARK_EXPORTED", timestamp: "10:00" }).ok, false);

    const missingText = {
      ...createEmptyCaseDraft(),
      workflowStatus: "approved",
      approvalConfirmed: true,
      mergedDraft: "  ",
    };
    assert.equal(canExportWord(missingText), false);
  });
});
