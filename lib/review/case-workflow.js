// Quản lý vòng đời 5 trạng thái duyệt hồ sơ trong phiên làm việc của bác sĩ (không phụ thuộc React/DOM).
// Xuất CASE_WORKFLOW_STATUSES, WORKFLOW_STEPS, getWorkflowBadgeMeta, isCaseLockedForEditing, canExportWord và transitionCaseWorkflow.

export const CASE_WORKFLOW_STATUSES = {
  EMPTY: "empty",
  DRAFT: "draft",
  PENDING_REVIEW: "pending_review",
  RETURNED: "returned",
  APPROVED: "approved",
};

// Danh sách 5 bước chuẩn dùng cho thanh tiến trình trạng thái trên màn hình bác sĩ
export const WORKFLOW_STEPS = [
  { status: CASE_WORKFLOW_STATUSES.EMPTY, step: 1, shortLabel: "1. Chưa có nháp", label: "Chưa có bản nháp" },
  { status: CASE_WORKFLOW_STATUSES.DRAFT, step: 2, shortLabel: "2. Bản nháp", label: "Bản nháp" },
  { status: CASE_WORKFLOW_STATUSES.PENDING_REVIEW, step: 3, shortLabel: "3. Chờ duyệt", label: "Chờ bác sĩ duyệt" },
  { status: CASE_WORKFLOW_STATUSES.RETURNED, step: 4, shortLabel: "4. Cần chỉnh sửa", label: "Cần chỉnh sửa" },
  { status: CASE_WORKFLOW_STATUSES.APPROVED, step: 5, shortLabel: "5. Đã duyệt & ký", label: "Đã duyệt & ký" },
];

const CLEARED_SIGN_FIELDS = { approvalConfirmed: false, approvedAt: "", approvedBy: "", exportedAt: "" };

// Tạo kết quả chuyển trạng thái thất bại, giữ nguyên state cũ kèm thông báo tiếng Việt
function failStep(state, error) {
  return { ok: false, error, state };
}

// Trả về nhãn tiếng Việt và class màu theo đúng token @theme cho từng trạng thái hồ sơ
export function getWorkflowBadgeMeta(workflowStatus, { savedAt = "", approvedAt = "" } = {}) {
  if (workflowStatus === CASE_WORKFLOW_STATUSES.DRAFT) {
    return {
      label: savedAt ? `Bản nháp · Đã lưu ${savedAt}` : "Bản nháp",
      toneClassName: "border border-brand-soft-line bg-brand-soft text-brand-ink",
    };
  }
  if (workflowStatus === CASE_WORKFLOW_STATUSES.PENDING_REVIEW) {
    return { label: "Chờ bác sĩ duyệt", toneClassName: "border border-alert-line bg-alert-soft text-alert-ink" };
  }
  if (workflowStatus === CASE_WORKFLOW_STATUSES.RETURNED) {
    return { label: savedAt ? `Cần chỉnh sửa · Đã lưu ${savedAt}` : "Cần chỉnh sửa", toneClassName: "border border-alert-line bg-alert-soft text-alert-ink" };
  }
  if (workflowStatus === CASE_WORKFLOW_STATUSES.APPROVED) {
    return {
      label: approvedAt ? `Đã duyệt & ký · ${approvedAt}` : "Đã duyệt & ký",
      toneClassName: "bg-ok-soft text-ok-ink",
    };
  }
  return { label: "Chưa có bản nháp", toneClassName: "border border-line bg-page text-muted" };
}

// Xác định hồ sơ có đang khóa chỉnh sửa 4 nguồn và bản nháp tổng hợp hay không
export function isCaseLockedForEditing(workflowStatus) {
  return workflowStatus === CASE_WORKFLOW_STATUSES.PENDING_REVIEW || workflowStatus === CASE_WORKFLOW_STATUSES.APPROVED;
}

// Chỉ cho phép xuất file Word khi hồ sơ đã duyệt, đã tick xác nhận ký và có nội dung bản nháp
export function canExportWord(state) {
  return Boolean(
    state &&
      state.workflowStatus === CASE_WORKFLOW_STATUSES.APPROVED &&
      state.approvalConfirmed === true &&
      typeof state.mergedDraft === "string" &&
      state.mergedDraft.trim() !== ""
  );
}

// Hàm thuần chuyển đổi trạng thái hồ sơ theo hành động, kiểm tra chặt mọi điều kiện chuyển bước
export function transitionCaseWorkflow(prevState, action) {
  const state = prevState && typeof prevState === "object" ? prevState : {};
  const status = state.workflowStatus || CASE_WORKFLOW_STATUSES.EMPTY;
  const hasDraft = typeof state.mergedDraft === "string" && state.mergedDraft.trim() !== "";
  const timestamp = typeof action?.timestamp === "string" ? action.timestamp.trim() : "";

  switch (action?.type) {
    case "EDIT_DRAFT": {
      if (isCaseLockedForEditing(status)) {
        return failStep(state, "Hồ sơ đang chờ duyệt hoặc đã ký nên tạm khóa chỉnh sửa.");
      }
      const nextText = typeof action.text === "string" ? action.text : "";
      // Đang "Cần chỉnh sửa" thì xóa hết chữ vẫn giữ RETURNED (không lùi về EMPTY) để không mất dấu hồ sơ bị trả lại
      if (!nextText.trim() && status === CASE_WORKFLOW_STATUSES.RETURNED) {
        return {
          ok: true,
          state: { ...state, ...CLEARED_SIGN_FIELDS, mergedDraft: nextText, draftStatus: "editing", workflowStatus: CASE_WORKFLOW_STATUSES.RETURNED, savedAt: "" },
        };
      }
      if (!nextText.trim()) {
        return {
          ok: true,
          state: { ...state, ...CLEARED_SIGN_FIELDS, mergedDraft: nextText, draftStatus: "empty", workflowStatus: CASE_WORKFLOW_STATUSES.EMPTY, savedAt: "" },
        };
      }
      const nextStatus = status === CASE_WORKFLOW_STATUSES.RETURNED ? CASE_WORKFLOW_STATUSES.RETURNED : CASE_WORKFLOW_STATUSES.DRAFT;
      return {
        ok: true,
        state: { ...state, ...CLEARED_SIGN_FIELDS, mergedDraft: nextText, draftStatus: "editing", workflowStatus: nextStatus, savedAt: "" },
      };
    }

    case "SAVE_DRAFT": {
      if (isCaseLockedForEditing(status)) return failStep(state, "Hồ sơ đang bị khóa chỉnh sửa nên không thể lưu bản nháp.");
      if (!hasDraft) return failStep(state, "Hãy gộp hoặc nhập bản nháp trước khi lưu.");
      // Lưu nháp khi đang "Cần chỉnh sửa" giữ nguyên RETURNED; các trạng thái khác về DRAFT
      const savedStatus = status === CASE_WORKFLOW_STATUSES.RETURNED ? CASE_WORKFLOW_STATUSES.RETURNED : CASE_WORKFLOW_STATUSES.DRAFT;
      return {
        ok: true,
        state: { ...state, ...CLEARED_SIGN_FIELDS, draftStatus: "saved", workflowStatus: savedStatus, savedAt: timestamp },
      };
    }

    case "SUBMIT_REVIEW": {
      if (!hasDraft) return failStep(state, "Hãy tạo bản nháp trước khi gửi duyệt.");
      if (status !== CASE_WORKFLOW_STATUSES.DRAFT && status !== CASE_WORKFLOW_STATUSES.RETURNED) {
        return failStep(state, "Chỉ có thể gửi duyệt từ trạng thái Bản nháp hoặc Cần chỉnh sửa.");
      }
      return {
        ok: true,
        state: { ...state, ...CLEARED_SIGN_FIELDS, draftStatus: "submitted", workflowStatus: CASE_WORKFLOW_STATUSES.PENDING_REVIEW },
      };
    }

    case "TOGGLE_APPROVAL_CONFIRM": {
      if (status !== CASE_WORKFLOW_STATUSES.PENDING_REVIEW) {
        return failStep(state, "Chỉ có thể xác nhận kiểm tra khi hồ sơ đang chờ bác sĩ duyệt.");
      }
      // Xóa dấu ký cũ (nếu còn sót) để trạng thái chờ duyệt không mang approvedAt/exportedAt sai lệch
      return { ok: true, state: { ...state, ...CLEARED_SIGN_FIELDS, approvalConfirmed: Boolean(action.checked) } };
    }

    case "RETURN_FOR_REVISION": {
      if (status !== CASE_WORKFLOW_STATUSES.PENDING_REVIEW && status !== CASE_WORKFLOW_STATUSES.APPROVED) {
        return failStep(state, "Chỉ có thể trả lại chỉnh sửa khi hồ sơ đang chờ duyệt hoặc đã duyệt.");
      }
      return {
        ok: true,
        state: { ...state, ...CLEARED_SIGN_FIELDS, draftStatus: "editing", workflowStatus: CASE_WORKFLOW_STATUSES.RETURNED },
      };
    }

    case "APPROVE_AND_SIGN": {
      if (status !== CASE_WORKFLOW_STATUSES.PENDING_REVIEW) {
        return failStep(state, "Hồ sơ cần ở trạng thái Chờ bác sĩ duyệt trước khi ký xác nhận.");
      }
      if (!hasDraft) return failStep(state, "Bản nháp đang rỗng nên chưa thể ký xác nhận.");
      if (state.approvalConfirmed !== true) {
        return failStep(state, "Vui lòng đánh dấu xác nhận đã kiểm tra đối chiếu trước khi ký.");
      }
      const doctorLabel = typeof action.doctorLabel === "string" ? action.doctorLabel.trim() : "";
      return {
        ok: true,
        state: { ...state, workflowStatus: CASE_WORKFLOW_STATUSES.APPROVED, approvedAt: timestamp, approvedBy: doctorLabel },
      };
    }

    case "MARK_EXPORTED": {
      if (!canExportWord(state)) {
        return failStep(state, "Hồ sơ chưa được bác sĩ duyệt và ký xác nhận nên chưa thể xuất file Word.");
      }
      return { ok: true, state: { ...state, exportedAt: timestamp } };
    }

    default:
      return failStep(state, "Thao tác chuyển trạng thái hồ sơ không hợp lệ.");
  }
}
