"use client";

// Khối nguồn 01: Lời trao đổi (ghi âm Soniox stt-rt-v6 hoặc chế độ Demo, sóng âm và ô sửa văn bản).
// Nhận props: speechText, phase, mode, recordingSeconds, statusLabel, errorMessage, isLocked,
// onStartRecording, onStopRecording, onCancelConnecting, onFillSample, onChangeText.

import SourceCard from "@/components/ui/source-card";
import ModeBadge from "@/components/ui/mode-badge";
import SpeechExportTools from "@/components/doctor/speech-export-tools";
import {
  CANCEL_CONNECT_BUTTON_CLASS, getRecordButtonMeta, getRecorderSubtitle,
} from "@/components/doctor/speech-source-helpers";

const WAVE_BAR_INDICES = Array.from({ length: 28 }, (_, index) => index);

// Khối giao diện ghi âm và chỉnh sửa lời trao đổi khám bệnh
export default function SpeechSource({
  speechText,
  phase = "idle",
  mode = null,
  recordingSeconds = 0,
  statusLabel = "",
  errorMessage = "",
  isLocked = false,
  onStartRecording,
  onStopRecording,
  onCancelConnecting,
  onFillSample,
  onChangeText,
  footer = null,
}) {
  const isRecording = phase === "recording";
  const isBusy = phase !== "idle";
  const isActionDisabled = isBusy || isLocked;
  const buttonMeta = getRecordButtonMeta(phase);
  const recordDisabled = buttonMeta.disabled || isLocked;
  const recordClassName = isLocked
    ? "cursor-not-allowed rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold text-muted opacity-60"
    : buttonMeta.className;

  const cardStatusText = statusLabel
    ? statusLabel
    : isRecording
      ? "Đang ghi"
      : speechText.trim()
        ? "Đã có văn bản"
        : "Sẵn sàng";

  // Xử lý bấm nút chính: bắt đầu khi rảnh, dừng khi đang ghi
  function handlePrimaryAction() {
    if (isRecording) {
      onStopRecording?.();
      return;
    }
    if (phase === "idle") {
      onStartRecording?.();
    }
  }

  return (
    <SourceCard
      title="1 · Lời trao đổi"
      description="Ghi âm cuộc trò chuyện và chuyển thành văn bản. Không lưu tệp âm thanh."
      statusText={cardStatusText}
    >
      <div className="mt-3 min-w-0 rounded-lg border border-line bg-page p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-[145px] flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-sm font-semibold text-ink">Ghi âm cuộc khám</p>
              {mode === "demo" && <ModeBadge mode="demo" label="Chế độ Demo" />}
              {mode === "live" && <ModeBadge mode="live" label="Soniox Live" />}
            </div>
            <p className="mt-0.5 break-words text-sm text-muted">
              {getRecorderSubtitle(phase, mode, recordingSeconds)}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handlePrimaryAction}
              disabled={recordDisabled}
              className={recordClassName}
            >
              {buttonMeta.label}
            </button>
            {phase === "connecting" && onCancelConnecting && (
              <button type="button" onClick={onCancelConnecting} className={CANCEL_CONNECT_BUTTON_CLASS}>
                Huỷ kết nối
              </button>
            )}
            <button
              type="button"
              onClick={onFillSample}
              disabled={isActionDisabled}
              className={`min-h-11 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm font-semibold ${
                isActionDisabled
                  ? "cursor-not-allowed text-muted opacity-60"
                  : "text-ink hover:border-brand"
              }`}
            >
              Điền mẫu
            </button>
          </div>
        </div>

        <div
          className={`wave mt-2.5 overflow-hidden${isRecording ? " on" : ""}`}
          aria-hidden="true"
        >
          {WAVE_BAR_INDICES.map((barIndex) => (
            <i key={barIndex} />
          ))}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink"
          >
            {errorMessage}
          </div>
        )}
      </div>

      <div className="mt-3 flex min-w-0 flex-1 flex-col gap-1.5">
        <label
          htmlFor="speech-text"
          className="text-sm font-semibold text-muted"
        >
          VĂN BẢN TỪ LỜI TRAO ĐỔI
        </label>
        <textarea
          id="speech-text"
          value={speechText}
          readOnly={isLocked}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Văn bản nhận dạng hiện tại đây; bác sĩ có thể sửa..."
          className={`min-h-[104px] w-full flex-1 resize-y rounded-lg border border-line p-2.5 text-base leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${
            isLocked ? "bg-page" : "bg-paper"
          }`}
        />

        <SpeechExportTools text={speechText} />
        {footer}
      </div>
    </SourceCard>
  );
}
