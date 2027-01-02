"use client";

// Thanh thu phóng tờ Word: [−] 100% [+] và "Vừa khung".

const BUTTON_CLASS = "min-h-11 rounded-lg border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60";
const PLAIN_CLASS = "border-line bg-paper text-ink hover:border-brand";

export default function WordPaperToolbar({ zoomState, hint = "" }) {
  const { zoom, isFit, canZoomIn, canZoomOut, zoomIn, zoomOut, resetZoom, fitToFrame } = zoomState;
  // Dính đầu khung cuộn của cột phải: cửa sổ thấp có cuộn lồng nhau thì dòng thu phóng vẫn thấy
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-paper py-1 lg:sticky lg:top-0 lg:z-30">
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      {/* Đẩy nhóm thu phóng sang phải ngay cả khi thanh không có dòng hướng dẫn */}
      <div role="group" aria-label="Thu phóng tờ Word" className="ml-auto flex items-center gap-1">
        <button type="button" id="word-zoom-out" aria-label="Thu nhỏ" disabled={!canZoomOut} onClick={zoomOut} className={`${BUTTON_CLASS} ${PLAIN_CLASS}`}>−</button>
        <button type="button" id="word-zoom-reset" aria-label={`Đang ở ${Math.round(zoom * 100)}%, bấm để về 100%`} onClick={resetZoom} className={`${BUTTON_CLASS} ${PLAIN_CLASS} min-w-16 tabular-nums`}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" id="word-zoom-in" aria-label="Phóng to" disabled={!canZoomIn} onClick={zoomIn} className={`${BUTTON_CLASS} ${PLAIN_CLASS}`}>+</button>
        <button type="button" id="word-zoom-fit" aria-pressed={isFit} onClick={fitToFrame} className={`${BUTTON_CLASS} ${isFit ? "border-brand bg-brand-soft text-brand-ink" : PLAIN_CLASS}`}>
          Vừa khung
        </button>
      </div>
    </div>
  );
}
