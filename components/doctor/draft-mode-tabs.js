"use client";

// Hai nút đổi cách xem bản nháp: tờ mẫu Word hoặc văn bản thuần.

const MODES = [["word", "📄 Tờ mẫu Word"], ["plain", "📝 Văn bản thuần"]];

export default function DraftModeTabs({ activeMode, onChange }) {
  return (
    <div role="group" aria-label="Chế độ xem bản nháp" className="flex flex-wrap gap-1.5">
      {MODES.map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          aria-pressed={activeMode === mode}
          onClick={() => onChange(mode)}
          className={`min-h-10 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
            activeMode === mode ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-page text-muted hover:text-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
