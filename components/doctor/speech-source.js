"use client";

// Khối nguồn 01: Lời trao đổi (ghi âm mô phỏng, sóng âm và ô sửa văn bản).
// Nhận props: speechText, isRecording, recordingSeconds, onToggleRecording, onFillSample, onChangeText.
// T3 sẽ nối nhận dạng giọng nói Soniox thật (stt-rt-v6) ở đây và không lưu tệp âm thanh.

import SourceCard from "@/components/ui/source-card";

const WAVE_BAR_INDICES = Array.from({ length: 28 }, (_, index) => index);

export default function SpeechSource({
  speechText,
  isRecording,
  recordingSeconds,
  onToggleRecording,
  onFillSample,
  onChangeText,
}) {
  const speechStatusText = isRecording
    ? "Đang ghi"
    : speechText.trim()
      ? "Đã có văn bản"
      : "Sẵn sàng";

  return (
    <SourceCard
      title="01 · Lời trao đổi"
      description="Ghi âm cuộc trò chuyện và chuyển thành văn bản. Không lưu tệp âm thanh."
      statusText={speechStatusText}
    >
      <div className="mt-3 rounded-lg border border-line bg-page p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Ghi âm cuộc khám</p>
            <p className="mt-0.5 text-[11px] text-muted">
              {isRecording
                ? `Đang nhận giọng nói · ${recordingSeconds} giây`
                : "Mô phỏng phiên khám · sẵn sàng nối Soniox ở T3"}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={onToggleRecording}
              className="rounded-lg border border-danger bg-danger px-3 py-1.5 text-xs font-semibold text-paper"
            >
              {isRecording ? "■ Dừng" : "● Bắt đầu"}
            </button>
            <button
              type="button"
              onClick={onFillSample}
              className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-brand"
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
      </div>

      <div className="mt-3 flex flex-1 flex-col gap-1.5">
        <label
          htmlFor="speech-text"
          className="text-[11px] font-semibold text-muted"
        >
          VĂN BẢN TỪ LỜI TRAO ĐỔI
        </label>
        <textarea
          id="speech-text"
          value={speechText}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Văn bản nhận dạng hiện tại đây; bác sĩ có thể sửa..."
          className="min-h-[104px] w-full flex-1 resize-y rounded-lg border border-line bg-paper p-2.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none"
        />
      </div>
    </SourceCard>
  );
}
