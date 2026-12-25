"use client";

// Khu hiển thị ảnh/PDF từ RAM cho tiện ích Claude in Chrome đọc trực tiếp trên trang.
// Chỉ hiển thị SAU khi bác sĩ tích xác nhận đã che họ tên/SĐT; dùng createObjectURL và luôn revokeObjectURL khi dọn.

import { useEffect, useState } from "react";

const ZOOM_BUTTON_BASE =
  "min-h-11 min-w-11 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors";

// Tạo URL tạm trên RAM từ đối tượng File và tự thu hồi ngay khi đổi tệp, bỏ tệp, đổi ca hoặc rời trang
function useFileObjectUrl(file) {
  const [entry, setEntry] = useState({ file: null, url: "" });

  useEffect(() => {
    if (!file || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setEntry({ file, url: objectUrl });
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  return entry.file === file ? entry.url : "";
}

// Khung xem một ảnh hoặc PDF (ẩn hoàn toàn tên tệp gốc, hỗ trợ phóng to 100%/200% trong khung cuộn)
function MediaPreviewCard({ file, label }) {
  const [zoom, setZoom] = useState(100);
  const objectUrl = useFileObjectUrl(file);
  const isPdf = file?.type === "application/pdf";

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-paper p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-ink">{label}</p>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Phóng to ${label}`}>
          {[100, 200].map((level) => {
            const isActive = zoom === level;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={isActive}
                onClick={() => setZoom(level)}
                className={`${ZOOM_BUTTON_BASE} ${
                  isActive
                    ? "border-brand bg-brand text-paper"
                    : "border-line bg-page text-ink hover:border-brand"
                }`}
              >
                {level}%
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-h-[82vh] min-w-0 w-full overflow-auto rounded-lg border border-line bg-page">
        {!objectUrl ? (
          <p className="p-3 text-sm text-muted">Đang chuẩn bị khung xem tài liệu...</p>
        ) : isPdf ? (
          <iframe
            src={objectUrl}
            title={label}
            className={
              zoom === 200
                ? "block min-h-[70vh] w-[200%] max-w-none border-0"
                : "block min-h-[70vh] w-full border-0"
            }
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element -- URL tạm trên RAM (blob:), không gửi qua máy chủ ảnh */
          <img
            src={objectUrl}
            alt={label}
            className={
              zoom === 200
                ? "block h-auto w-[200%] max-w-none"
                : "block h-auto w-full max-w-full"
            }
          />
        )}
      </div>
    </div>
  );
}

// Danh sách toàn bộ ảnh/PDF đủ điều kiện hiển thị của mục 2 (viết tay) và mục 3 (phiếu xét nghiệm)
export default function ClaudeChromeMedia({
  handwritingFiles = [],
  handwritingRedacted = false,
  labFile = null,
  labRedacted = false,
}) {
  const visibleHandwriting = handwritingRedacted ? handwritingFiles : [];
  const hasVisibleLab = Boolean(labRedacted && labFile);
  const hasUnconfirmedFiles =
    (handwritingFiles.length > 0 && !handwritingRedacted) || (Boolean(labFile) && !labRedacted);

  if (visibleHandwriting.length === 0 && !hasVisibleLab && !hasUnconfirmedFiles) {
    return null;
  }

  return (
    <div className="mt-3 flex min-w-0 flex-col gap-3">
      {hasUnconfirmedFiles ? (
        <p
          role="status"
          className="break-words rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm leading-relaxed text-alert-ink"
        >
          Đã có tệp được chọn nhưng chưa tích xác nhận đã che họ tên và số điện thoại ở mục 2 hoặc mục 3 nên tài liệu chưa hiển thị tại đây.
        </p>
      ) : null}

      {visibleHandwriting.map((file, index) => (
        <MediaPreviewCard
          key={`hw-${index}-${file.size}-${file.lastModified ?? 0}`}
          file={file}
          label={`Ảnh chữ viết tay ${index + 1}`}
        />
      ))}

      {hasVisibleLab ? (
        <MediaPreviewCard
          key={`lab-${labFile.size}-${labFile.lastModified ?? 0}`}
          file={labFile}
          label="Ảnh phiếu xét nghiệm 1"
        />
      ) : null}
    </div>
  );
}
