"use client";

// Thanh "Lưu tạm cho Claude" (T68): hiển thị đồng ý lưu, cảnh báo dữ liệu giả, tiến độ gửi, hạn xoá và nút lưu/xoá.
// Nhận trạng thái từ useTempSources cùng nguồn đang mở của ca hiện tại; luôn gắn key={caseId} khi dùng để tự đóng hộp xác nhận khi đổi ca.

import { useState } from "react";
import {
  formatExpiry,
  getSaveBlockReason,
  isSnapshotStale,
  needsReplaceConfirm,
  summarizeTempSources,
} from "@/lib/temp-sources/source-summary";

const BTN_PRIMARY =
  "min-h-11 w-full sm:w-auto rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-60";
const BTN_SECONDARY =
  "min-h-11 w-full sm:w-auto rounded-lg border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink hover:border-brand disabled:cursor-not-allowed disabled:opacity-60";
const BTN_DANGER =
  "min-h-11 w-full sm:w-auto rounded-lg border border-alert-line bg-alert-soft px-4 py-2 text-sm font-semibold text-alert-ink hover:border-danger disabled:cursor-not-allowed disabled:opacity-60";

// Ghép câu tóm tắt bản đã lưu kèm hạn xoá sớm nhất theo đúng mẫu hiển thị
function buildSavedSummaryText(summary) {
  const parts = [];
  if (summary.handwritingCount > 0) parts.push(`${summary.handwritingCount} tệp ghi chú`);
  if (summary.labCount > 0) parts.push(`${summary.labCount} phiếu xét nghiệm`);
  if (summary.hasTranscript) parts.push("lời trao đổi");
  const expiry = formatExpiry(summary.earliestExpiresAt);
  const detail = parts.join(", ");
  if (expiry && detail) return `Đã lưu tạm cho Claude đến ${expiry}: ${detail}.`;
  if (expiry) return `Đã lưu tạm cho Claude đến ${expiry}.`;
  return detail ? `Đã lưu tạm cho Claude: ${detail}.` : "Đã lưu tạm cho Claude.";
}

// Tính dòng trạng thái chính theo thứ tự ưu tiên: đang gửi/dừng/xoá -> chưa đủ tệp -> đã lưu -> thông báo
function buildStatusLine({ busy, progress, loadStatus, summary, message }) {
  if (busy === "saving") {
    return progress ? `Đang gửi ${progress.current}/${progress.total}...` : "Đang gửi...";
  }
  if (busy === "stopping") return "Đang dừng và xoá...";
  if (busy === "deleting") return "Đang xoá bản lưu tạm...";
  if (loadStatus === "error") return "Chưa biết trên máy chủ có bản lưu tạm hay không.";
  if (loadStatus !== "ready") return "Đang kiểm tra bản lưu tạm...";
  if (summary.hasAny && summary.isIncomplete) return "Bản lưu chưa đủ tệp, hãy lưu lại.";
  if (summary.hasAny) return buildSavedSummaryText(summary);
  return message || "Chưa có bản lưu tạm trên máy chủ.";
}

// Khối giao diện lưu tạm nguồn ca khám cho Claude (hỏi xác nhận ngay trong thanh, hiển thị gọn trên màn hình 360px)
export default function TempSourceBar({
  files = [],
  handwritingRedacted = false,
  labFile = null,
  labRedacted = false,
  text = "",
  isRecordingBusy = false,
  isLocked = false,
  sources = [],
  loadStatus = "idle",
  snapshot = null,
  busy = "",
  progress = null,
  message = "",
  errorMessage = "",
  onSave,
  onRemove,
  onReload,
}) {
  const [confirmReplace, setConfirmReplace] = useState(false);

  const current = { files, handwritingRedacted, labFile, labRedacted, text };
  const summary = summarizeTempSources(sources);
  const blockReason = getSaveBlockReason({ ...current, isLocked, isRecordingBusy });
  const isReady = loadStatus === "ready";
  const isStale = Boolean(summary.hasAny && !summary.isIncomplete && snapshot && isSnapshotStale(snapshot, current));
  const isUnknownAfterReload = Boolean(summary.hasAny && !summary.isIncomplete && !snapshot);

  const canSave = !busy && isReady && !blockReason;
  const isStoppingOrDeleting = busy === "stopping" || busy === "deleting";
  const canRemove =
    busy === "saving" ||
    (!isStoppingOrDeleting && (summary.hasAny || loadStatus === "error" || Boolean(errorMessage)));

  const statusLine = buildStatusLine({ busy, progress, loadStatus, summary, message });

  // Nếu lần lưu mới ít nguồn hơn bản đang lưu trên máy chủ thì hỏi xác nhận ngay trong thanh trước khi thay thế
  function handleSaveClick() {
    if (!canSave) return;
    if (summary.hasAny && needsReplaceConfirm(summary, current)) {
      setConfirmReplace(true);
      return;
    }
    setConfirmReplace(false);
    onSave?.({ files, labFile, text });
  }

  function handleConfirmReplace() {
    setConfirmReplace(false);
    if (canSave) onSave?.({ files, labFile, text });
  }

  return (
    <section className="min-w-0 rounded-xl border border-brand-soft-line bg-paper p-4 shadow-xs">
      <h2 className="break-words text-base font-bold text-ink">Lưu tạm cho Claude</h2>
      <p className="mt-1 break-words text-sm leading-relaxed text-ink">
        Bấm lưu là đồng ý gửi ảnh, phiếu xét nghiệm và lời trao đổi của ca này lên máy chủ. Bản lưu được mã hoá, hết hạn sau tối đa 72 giờ. Lần lưu mới thay toàn bộ bản cũ.
      </p>
      <p className="mt-1 break-words text-sm text-muted">
        Claude chưa đọc được bản lưu này cho tới khi kết nối xong.
      </p>
      <p className="mt-2 break-words rounded-lg border border-line bg-page px-3 py-2 text-sm leading-relaxed text-muted">
        Chỉ dùng dữ liệu giả. Lời trao đổi được tự che số điện thoại, CCCD, email; tên người, ngày sinh có thể không được che hết. Hãy tự xoá trước khi lưu.
      </p>

      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
        <button type="button" className={BTN_PRIMARY} disabled={!canSave} onClick={handleSaveClick}>
          Lưu tạm cho Claude
        </button>
        <button
          type="button"
          className={busy === "saving" ? BTN_DANGER : BTN_SECONDARY}
          disabled={!canRemove}
          onClick={() => {
            setConfirmReplace(false);
            onRemove?.();
          }}
        >
          {busy === "saving" ? "Dừng và xoá" : "Xoá bản lưu tạm"}
        </button>
        {loadStatus === "error" ? (
          <button type="button" className={BTN_SECONDARY} disabled={Boolean(busy)} onClick={onReload}>
            Thử lại
          </button>
        ) : null}
      </div>

      {confirmReplace && canSave ? (
        <div className="mt-3 min-w-0 rounded-lg border border-alert-line bg-alert-soft p-3 text-sm text-alert-ink">
          <p className="break-words leading-relaxed">
            Bản lưu mới có ít nguồn hơn bản đang lưu trên máy chủ. Bạn có muốn thay toàn bộ bản cũ không?
          </p>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <button type="button" className={BTN_DANGER} onClick={handleConfirmReplace}>
              Thay bản cũ
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={() => setConfirmReplace(false)}>
              Giữ bản cũ
            </button>
          </div>
        </div>
      ) : null}

      <div role="status" className="mt-3 flex min-w-0 flex-col gap-1 text-sm leading-relaxed">
        <p className={`break-words font-medium ${summary.isIncomplete ? "text-alert-ink" : "text-ink"}`}>
          {statusLine}
        </p>
        {!busy && isStale ? (
          <p className="break-words text-alert-ink">
            Nội dung đang mở khác bản lưu. Bản cũ vẫn còn trên máy chủ; hãy lưu lại hoặc xoá.
          </p>
        ) : null}
        {!busy && isUnknownAfterReload ? (
          <p className="break-words text-muted">
            Không so được bản lưu với nội dung đang mở; hãy lưu lại nếu đã sửa.
          </p>
        ) : null}
        {!busy && isReady && blockReason ? <p className="break-words text-muted">{blockReason}</p> : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm leading-relaxed text-alert-ink"
        >
          {errorMessage}
        </div>
      ) : null}
    </section>
  );
}
