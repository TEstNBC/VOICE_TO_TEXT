"use client";

// Khối gộp 4 nguồn thành bản nháp hồ sơ qua /api/gop-ho-so, cho phép bác sĩ chỉnh sửa, lưu nháp và gửi duyệt.
// Dùng badge 5 trạng thái từ getWorkflowBadgeMeta và khóa readOnly khi hồ sơ đang chờ duyệt hoặc đã ký.

import { getWorkflowBadgeMeta } from "@/lib/review/case-workflow";
import StatusBadge from "@/components/ui/status-badge";

// Hiển thị khối gộp hồ sơ, badge 5 trạng thái, thông báo lỗi và ô chỉnh sửa bản nháp
export default function MergePanel({
  mergedDraft,
  workflowStatus = "empty",
  savedAt = "",
  approvedAt = "",
  isLocked = false,
  isSourceBusy = false,
  isMerging = false,
  mergeMeta = null,
  errorMessage = "",
  onMergeDraft,
  onChangeMergedDraft,
  onSaveDraft,
  onSubmitDraft,
}) {
  const workflowMeta = getWorkflowBadgeMeta(workflowStatus, { savedAt, approvedAt });
  const hasDraft = Boolean(mergedDraft?.trim());
  const disableMerge = isMerging || isSourceBusy || isLocked;
  const disableDraftActions = isMerging || isSourceBusy || isLocked || !hasDraft;

  return (
    <section className="mt-3.5 min-w-0 rounded-xl border border-line bg-paper p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2.5 sm:items-center">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-ink">Gộp thành bản nháp hồ sơ</h3>
          <p className="mt-1 text-xs text-muted">
            Ghép lời trao đổi + ghi chú viết tay + phiếu xét nghiệm + ghi chú bác sĩ.
          </p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusBadge variant="pill" toneClassName={workflowMeta.toneClassName}>
            {workflowMeta.label}
          </StatusBadge>
          {mergeMeta ? (
            <span
              className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                mergeMeta.mode === "demo"
                  ? "border border-brand-soft-line bg-brand-soft text-brand-ink"
                  : "bg-ok-soft text-ok-ink"
              }`}
            >
              {mergeMeta.mode === "demo"
                ? `Chế độ Demo${mergeMeta.provider ? ` · ${mergeMeta.provider}` : ""}`
                : `Live${mergeMeta.provider ? ` · ${mergeMeta.provider}` : ""}`}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onMergeDraft}
            disabled={disableMerge}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold ${
              disableMerge
                ? "cursor-not-allowed border-line bg-page text-muted opacity-60"
                : "border-brand bg-brand text-paper"
            }`}
          >
            {isMerging ? "Đang gộp hồ sơ..." : "✦ Gộp thông tin"}
          </button>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-2.5 min-w-0 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-xs leading-relaxed text-alert-ink"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="mt-3 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <label htmlFor="merged-draft" className="text-[11px] font-semibold text-muted">
            BẢN NHÁP TỔNG HỢP · {isLocked ? "ĐANG KHÓA CHỈNH SỬA" : "BÁC SĨ CÓ THỂ CHỈNH SỬA"}
          </label>
          {isLocked ? (
            <span className="text-[11px] text-alert-ink">
              Hồ sơ đang chờ duyệt hoặc đã ký; hãy trả lại/mở khóa bên dưới nếu cần sửa.
            </span>
          ) : null}
        </div>
        <textarea
          id="merged-draft"
          value={mergedDraft}
          readOnly={isLocked || isMerging}
          onChange={(event) => onChangeMergedDraft(event.target.value)}
          placeholder="Bản nháp sẽ hiện ở đây, kèm nguồn của từng dòng để dễ kiểm tra..."
          className={`min-h-[180px] w-full resize-y rounded-lg border border-line p-2.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${
            isLocked ? "bg-page" : "bg-paper"
          }`}
        />
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[540px] text-[11px] leading-relaxed text-muted">
          Hệ thống chỉ hỗ trợ chuyển chữ và sắp xếp thông tin; không chẩn đoán, không đề xuất toa thuốc. Bác sĩ kiểm tra nội dung trước khi ký.
        </p>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={disableDraftActions}
            className={`w-full rounded-lg border border-line bg-paper px-3.5 py-2 text-xs font-semibold sm:w-auto ${
              disableDraftActions
                ? "cursor-not-allowed text-muted opacity-60"
                : "text-ink hover:border-brand"
            }`}
          >
            Lưu bản nháp
          </button>
          <button
            type="button"
            onClick={onSubmitDraft}
            disabled={disableDraftActions}
            className={`w-full rounded-lg border px-3.5 py-2 text-xs font-semibold sm:w-auto ${
              disableDraftActions
                ? "cursor-not-allowed border-line bg-page text-muted opacity-60"
                : "border-brand bg-brand text-paper"
            }`}
          >
            Gửi duyệt →
          </button>
        </div>
      </div>
    </section>
  );
}
