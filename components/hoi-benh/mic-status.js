"use client";

// Dải trạng thái mic: chấm nhấp nháy khi đang mở, nhãn Demo, hoặc nút "Bật lại mic" khi mất mic.

export default function MicStatus({ mic, onReopen }) {
  const { micState, message } = mic;
  const lost = micState === "lost" || micState === "error";
  let text = "Mic chưa bật";
  if (micState === "connecting") text = "Đang kết nối mic...";
  if (micState === "on") text = "Mic đang mở, bạn cứ nói";
  if (micState === "demo" || lost) text = message || "Mic không hoạt động";

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper p-3 text-sm text-ink">
      <span
        aria-hidden="true"
        className={`size-3 shrink-0 rounded-full ${micState === "on" ? "animate-pulse bg-ok" : lost ? "bg-danger" : "bg-line"}`}
      />
      <span role="status" className="min-w-0 flex-1 break-words">{text}</span>
      {lost ? (
        <button type="button" onClick={onReopen} className="min-h-12 shrink-0 rounded-xl bg-brand px-4 text-sm font-semibold text-paper">
          Bật lại mic
        </button>
      ) : null}
    </div>
  );
}
