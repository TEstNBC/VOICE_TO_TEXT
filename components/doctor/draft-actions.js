"use client";

// Phần chân của khối bản nháp: cảnh báo phạm vi hỗ trợ và hai nút Lưu nháp / Chốt để duyệt.

export default function DraftActions({ disabled = false, onSaveDraft, onSubmitDraft }) {
  return (
    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="max-w-[540px] text-sm leading-relaxed text-muted">
        Hệ thống chỉ chuyển chữ và sắp xếp vào mẫu; không chẩn đoán, không kê toa.
      </p>

      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        <button
          type="button"
          onClick={onSaveDraft}
          disabled={disabled}
          className={`min-h-11 w-full rounded-lg border border-line bg-paper px-3.5 py-2 text-sm font-semibold sm:w-auto ${
            disabled ? "cursor-not-allowed text-muted opacity-60" : "text-ink hover:border-brand"
          }`}
        >
          Lưu nháp trên phiên
        </button>
        <button
          type="button"
          onClick={onSubmitDraft}
          disabled={disabled}
          className={`min-h-11 w-full rounded-lg border px-3.5 py-2 text-sm font-semibold sm:w-auto ${
            disabled ? "cursor-not-allowed border-line bg-page text-muted opacity-60" : "border-brand bg-brand text-paper"
          }`}
        >
          Chốt bản nháp để duyệt →
        </button>
      </div>
    </div>
  );
}
