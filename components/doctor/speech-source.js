"use client";

// Khối nguồn 01: Lời trao đổi (ghi âm Soniox stt-rt-v6 hoặc chế độ Demo, sóng âm và ô sửa văn bản).
// Nhận props: speechText, phase, mode, recordingSeconds, statusLabel, errorMessage, isLocked,
// onStartRecording, onStopRecording, onFillSample, onChangeText.

import SourceCard from "@/components/ui/source-card";

const WAVE_BAR_INDICES = Array.from({ length: 28 }, (_, index) => index);

// Xác định nhãn, màu và trạng thái khóa của nút ghi âm theo từng giai đoạn phase
function getRecordButtonMeta(phase) {
  if (phase === "connecting") {
    return {
      label: "Đang kết nối...",
      disabled: true,
      className:
        "cursor-not-allowed rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-muted",
    };
  }
  if (phase === "recording") {
    return {
      label: "■ Dừng",
      disabled: false,
      className:
        "rounded-lg border border-danger bg-danger px-3 py-1.5 text-xs font-semibold text-paper",
    };
  }
  if (phase === "stopping") {
    return {
      label: "Đang chốt chữ...",
      disabled: true,
      className:
        "cursor-not-allowed rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-muted",
    };
  }
  return {
    label: "● Bắt đầu",
    disabled: false,
    className:
      "rounded-lg border border-danger bg-danger px-3 py-1.5 text-xs font-semibold text-paper",
  };
}

// Tạo dòng trạng thái ngắn hiển thị dưới tiêu đề hộp ghi âm
function getRecorderSubtitle(phase, mode, recordingSeconds) {
  if (phase === "connecting") {
    return "Đang khởi tạo kết nối nhận dạng giọng nói...";
  }
  if (phase === "recording") {
    const modeSuffix = mode === "demo" ? " (Demo)" : " (Soniox Live)";
    return `Đang nhận giọng nói${modeSuffix} · ${recordingSeconds} giây`;
  }
  if (phase === "stopping") {
    return "Đang tắt micro và chốt phần văn bản cuối...";
  }
  if (mode === "demo") {
    return "Đang chạy chế độ mô phỏng · không gọi dịch vụ ngoài";
  }
  if (mode === "live") {
    return "Sẵn sàng ghi âm thời gian thực với Soniox stt-rt-v6";
  }
  return "Sẵn sàng nhận dạng giọng nói Soniox / Demo";
}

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
  onFillSample,
  onChangeText,
}) {
  const isRecording = phase === "recording";
  const isBusy = phase !== "idle";
  const isActionDisabled = isBusy || isLocked;
  const buttonMeta = getRecordButtonMeta(phase);
  const recordDisabled = buttonMeta.disabled || isLocked;
  const recordClassName = isLocked
    ? "cursor-not-allowed rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-muted opacity-60"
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
      title="01 · Lời trao đổi"
      description="Ghi âm cuộc trò chuyện và chuyển thành văn bản. Không lưu tệp âm thanh."
      statusText={cardStatusText}
    >
      <div className="mt-3 min-w-0 rounded-lg border border-line bg-page p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-[145px] flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-xs font-semibold text-ink">Ghi âm cuộc khám</p>
              {mode === "demo" && (
                <span className="rounded-full border border-brand-soft-line bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand-ink">
                  Chế độ Demo
                </span>
              )}
              {mode === "live" && (
                <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10px] font-semibold text-ok-ink">
                  Soniox Live
                </span>
              )}
            </div>
            <p className="mt-0.5 break-words text-[11px] text-muted">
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
            <button
              type="button"
              onClick={onFillSample}
              disabled={isActionDisabled}
              className={`rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-semibold ${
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
            className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-xs leading-relaxed text-alert-ink"
          >
            {errorMessage}
          </div>
        )}
      </div>

      <div className="mt-3 flex min-w-0 flex-1 flex-col gap-1.5">
        <label
          htmlFor="speech-text"
          className="text-[11px] font-semibold text-muted"
        >
          VĂN BẢN TỪ LỜI TRAO ĐỔI
        </label>
        <textarea
          id="speech-text"
          value={speechText}
          readOnly={isLocked}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Văn bản nhận dạng hiện tại đây; bác sĩ có thể sửa..."
          className={`min-h-[104px] w-full flex-1 resize-y rounded-lg border border-line p-2.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${
            isLocked ? "bg-page" : "bg-paper"
          }`}
        />
      </div>
    </SourceCard>
  );
}
