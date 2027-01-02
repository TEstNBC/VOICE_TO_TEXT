"use client";

// Khối duyệt hồ sơ, thanh tiến trình 5 trạng thái, xác nhận ký (không tick sẵn) và xuất file Word (.docx).
// Thiết kế đáp ứng từ màn hình 360px không tràn ngang, chỉ dùng các token màu @theme của dự án.

import { CASE_WORKFLOW_STATUSES, WORKFLOW_STEPS, getWorkflowBadgeMeta } from "@/lib/review/case-workflow";
import StatusBadge from "@/components/ui/status-badge";

// Trả về class màu cho từng ô trên thanh tiến trình 5 trạng thái
function getStepCardClass(stepStatus, activeStatus) {
  if (stepStatus !== activeStatus) return "border-line bg-page text-muted";
  if (activeStatus === CASE_WORKFLOW_STATUSES.APPROVED) return "border-ok bg-ok-soft text-ok-ink";
  if (activeStatus === CASE_WORKFLOW_STATUSES.PENDING_REVIEW || activeStatus === CASE_WORKFLOW_STATUSES.RETURNED) {
    return "border-alert-line bg-alert-soft text-alert-ink";
  }
  if (activeStatus === CASE_WORKFLOW_STATUSES.DRAFT) return "border-brand bg-brand-soft text-brand-ink";
  return "border-brand-soft-line bg-paper text-ink";
}

// Hiển thị thanh tiến trình 5 bước, khung xác nhận ký duyệt và nút xuất file Word (.docx)
export default function ReviewPanel({
  caseId,
  workflowStatus = "empty",
  savedAt = "",
  approvalConfirmed = false,
  approvedAt = "",
  approvedBy = "",
  exportedAt = "",
  canExport = false,
  isExporting = false,
  exportError = "",
  onToggleApprovalConfirm,
  onReturnForRevision,
  onApproveAndSign,
  onExportWord,
}) {
  const badgeMeta = getWorkflowBadgeMeta(workflowStatus, { savedAt, approvedAt });
  const isPendingReview = workflowStatus === CASE_WORKFLOW_STATUSES.PENDING_REVIEW;
  const isReturned = workflowStatus === CASE_WORKFLOW_STATUSES.RETURNED;
  const isApproved = workflowStatus === CASE_WORKFLOW_STATUSES.APPROVED;

  return (
    <section id="muc-duyet" className="mt-4 min-w-0 scroll-mt-3 rounded-xl border border-line bg-paper p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 sm:items-center">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-ink">Duyệt bản nháp &amp; tải file Word (.docx)</h3>
          <p className="mt-1 text-sm text-muted">
            Sau khi chỉnh sửa bản nháp trên mẫu Word, bác sĩ xác nhận duyệt để tải file .docx đúng form gốc Phòng khám Việt Y về máy làm tiếp các bước kê toa &amp; in ấn.
          </p>
        </div>
        <StatusBadge variant="pill" toneClassName={badgeMeta.toneClassName}>
          {badgeMeta.label}
        </StatusBadge>
      </div>

      {/* Thanh tiến trình 5 trạng thái: 2 cột ở 360px (bước 5 trải hết hàng cuối), 5 cột từ sm: trở lên */}
      <ol aria-label="Tiến trình 5 trạng thái duyệt hồ sơ" className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        {WORKFLOW_STEPS.map((item) => (
          <li
            key={item.status}
            aria-current={item.status === workflowStatus ? "step" : undefined}
            className={`min-w-0 rounded-lg border px-2.5 py-2 text-sm font-semibold leading-snug last:col-span-2 sm:last:col-span-1 ${getStepCardClass(item.status, workflowStatus)}`}
          >
            <span className="block break-words">{item.shortLabel}</span>
          </li>
        ))}
      </ol>

      {!isPendingReview && !isApproved ? (
        <div
          className={`mt-3 rounded-lg border px-3 py-2.5 text-sm leading-relaxed ${
            isReturned ? "border-alert-line bg-alert-soft text-alert-ink" : "border-line bg-page text-muted"
          }`}
        >
          {isReturned
            ? "Hồ sơ đang ở trạng thái Cần chỉnh sửa. Hãy sửa trực tiếp trên tờ mẫu Word rồi bấm \"Chốt bản nháp để duyệt →\" để xác nhận lại."
            : "Hãy kiểm tra và chỉnh sửa bản nháp trên tờ mẫu Word rồi bấm \"Chốt bản nháp để duyệt →\" để mở bước duyệt & tải file .docx."}
        </div>
      ) : null}

      {isPendingReview ? (
        <div className="mt-3 space-y-3 rounded-lg border border-alert-line bg-alert-soft p-3">
          <label
            htmlFor={`approval-confirm-${caseId}`}
            className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border border-line bg-paper px-2.5 py-2 text-sm leading-relaxed text-ink"
          >
            <input
              id={`approval-confirm-${caseId}`}
              type="checkbox"
              checked={approvalConfirmed}
              onChange={(event) => onToggleApprovalConfirm?.(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
            />
            <span className="min-w-0 break-words">
              Tôi đã kiểm tra đối chiếu nội dung bản nháp với các nguồn gốc và chịu trách nhiệm chuyên môn trước khi ký.
            </span>
          </label>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={() => onReturnForRevision?.(false)}
              className="min-h-11 w-full rounded-lg border border-line bg-paper px-3.5 py-2 text-sm font-semibold text-ink hover:border-brand sm:w-auto"
            >
              ↩ Mở lại để sửa mẫu Word
            </button>
            <button
              type="button"
              onClick={onApproveAndSign}
              disabled={!approvalConfirmed}
              className={`min-h-11 w-full rounded-lg border px-3.5 py-2 text-sm font-semibold sm:w-auto ${
                approvalConfirmed
                  ? "border-ok bg-ok text-paper"
                  : "cursor-not-allowed border-line bg-page text-muted opacity-60"
              }`}
            >
              ✓ Duyệt bản nháp Word
            </button>
          </div>
        </div>
      ) : null}

      {isApproved ? (
        <div className="mt-3 space-y-3 rounded-lg border border-line bg-ok-soft p-3">
          <div className="space-y-1 text-sm text-ok-ink">
            <p className="break-words font-semibold">
              Bác sĩ ký xác nhận: {approvedBy || "Bác sĩ phụ trách"}
              {approvedAt ? ` · Lúc ${approvedAt}` : ""}
            </p>
            <p className="text-sm leading-relaxed">
              Nội dung đã được duyệt và khóa toàn vẹn để tải file Word Phòng khám Việt Y (.docx) trên RAM, không lưu file trên máy chủ.
              {exportedAt ? ` Lần tải gần nhất: ${exportedAt}.` : ""}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={() => onReturnForRevision?.(true)}
              disabled={isExporting}
              className={`min-h-11 w-full rounded-lg border border-line bg-paper px-3.5 py-2 text-sm font-semibold sm:w-auto ${
                isExporting ? "cursor-not-allowed text-muted opacity-60" : "text-ink hover:border-brand"
              }`}
            >
              ↩ Mở lại để sửa mẫu Word
            </button>
            <button
              type="button"
              onClick={onExportWord}
              disabled={!canExport || isExporting}
              className={`min-h-11 w-full rounded-lg border px-3.5 py-2 text-sm font-semibold sm:w-auto ${
                !canExport || isExporting
                  ? "cursor-not-allowed border-line bg-page text-muted opacity-60"
                  : "border-brand bg-brand text-paper"
              }`}
            >
              {isExporting ? "Đang tạo file Word..." : "↓ Tải file Word Phòng khám Việt Y (.docx)"}
            </button>
          </div>
        </div>
      ) : null}

      {exportError ? (
        <div
          role="alert"
          className="mt-2.5 min-w-0 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink"
        >
          {exportError}
        </div>
      ) : null}
    </section>
  );
}
