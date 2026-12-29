"use client";

// Đầu Khu vực cho Claude: tiêu đề, nút thu gọn/mở và cảnh báo chỉ dùng dữ liệu giả (tách khỏi claude-chrome-panel).

import { CLAUDE_CHROME_FAKE_DATA_WARNING, CLAUDE_CHROME_PANEL_TITLE } from "@/lib/claude-chrome/constants";

export default function ClaudeChromeHeader({ caseId, isOpen, onToggle }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink">{CLAUDE_CHROME_PANEL_TITLE} · ca {caseId}</h2>
          <p className="mt-0.5 break-words text-sm text-muted">
            Dùng tiện ích Claude in Chrome đọc ảnh/lời thoại trên trang này hoặc tự dán kết quả dự phòng.
          </p>
        </div>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="min-h-11 shrink-0 rounded-lg border border-line bg-page px-3.5 py-2 text-sm font-semibold text-ink hover:border-brand"
        >
          {isOpen ? "Thu gọn khu vực" : "Mở khu vực cho Claude"}
        </button>
      </div>

      <p className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm font-semibold leading-relaxed text-alert-ink">
        {CLAUDE_CHROME_FAKE_DATA_WARNING}
      </p>
    </>
  );
}
