"use client";

// Khối gộp 4 nguồn thành bản nháp hồ sơ, cho phép bác sĩ chỉnh sửa, lưu nháp trong phiên và gửi duyệt.
// Nhận props: mergedDraft, draftStatus, savedAt, onMergeDraft, onChangeMergedDraft, onSaveDraft, onSubmitDraft.
// Việc sau sẽ nối lưu bản nháp vào PostgreSQL sau giai đoạn 1 (15/12/2026–14/1/2027).

import { getDraftStatusMeta } from "@/lib/doctor-workspace-helpers";
import StatusBadge from "@/components/ui/status-badge";

export default function MergePanel({
  mergedDraft,
  draftStatus,
  savedAt,
  onMergeDraft,
  onChangeMergedDraft,
  onSaveDraft,
  onSubmitDraft,
}) {
  const draftMeta = getDraftStatusMeta(draftStatus, savedAt);

  return (
    <section className="mt-3.5 min-w-0 rounded-xl border border-line bg-paper p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2.5 sm:items-center">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-ink">
            Gộp thành bản nháp hồ sơ
          </h3>
          <p className="mt-1 text-xs text-muted">
            Ghép lời trao đổi + ghi chú viết tay + phiếu xét nghiệm + ghi chú
            bác sĩ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge variant="pill" toneClassName={draftMeta.className}>
            {draftMeta.label}
          </StatusBadge>
          <button
            type="button"
            onClick={onMergeDraft}
            className="rounded-lg border border-brand bg-brand px-3.5 py-2 text-xs font-semibold text-paper"
          >
            ✦ Gộp thông tin
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        <label
          htmlFor="merged-draft"
          className="text-[11px] font-semibold text-muted"
        >
          BẢN NHÁP TỔNG HỢP · BÁC SĨ CÓ THỂ CHỈNH SỬA
        </label>
        <textarea
          id="merged-draft"
          value={mergedDraft}
          onChange={(event) => onChangeMergedDraft(event.target.value)}
          placeholder="Bản nháp sẽ hiện ở đây, kèm nguồn của từng phần để dễ kiểm tra..."
          className="min-h-[180px] w-full resize-y rounded-lg border border-line bg-paper p-2.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none"
        />
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[540px] text-[11px] leading-relaxed text-muted">
          Hệ thống chỉ hỗ trợ chuyển chữ và sắp xếp thông tin; không chẩn đoán,
          không đề xuất toa thuốc. Bác sĩ kiểm tra nội dung trước khi ký.
        </p>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={onSaveDraft}
            className="w-full rounded-lg border border-line bg-paper px-3.5 py-2 text-xs font-semibold text-ink hover:border-brand sm:w-auto"
          >
            Lưu bản nháp
          </button>
          <button
            type="button"
            onClick={onSubmitDraft}
            className="w-full rounded-lg border border-brand bg-brand px-3.5 py-2 text-xs font-semibold text-paper sm:w-auto"
          >
            Gửi duyệt →
          </button>
        </div>
      </div>
    </section>
  );
}
