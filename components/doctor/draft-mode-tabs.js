"use client";

// Các nút đổi cách xem bản nháp: tờ mẫu Word, văn bản thuần hoặc nháp từ Claude (khi có).

const BASE_MODES = [["word", "📄 Tờ mẫu Word"], ["plain", "📝 Văn bản thuần"]];

export default function DraftModeTabs({ activeMode, showClaude = false, onChange }) {
  const modes = showClaude ? [...BASE_MODES, ["claude", "🤖 Nháp từ Claude"]] : BASE_MODES;

  return (
    <div role="group" aria-label="Chế độ xem bản nháp" className="flex flex-wrap gap-1.5">
      {modes.map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          aria-pressed={activeMode === mode}
          onClick={() => onChange(mode)}
          className={`min-h-11 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
            activeMode === mode ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-page text-muted hover:text-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
