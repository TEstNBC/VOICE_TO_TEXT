// Các hằng nhãn trạng thái và hàm trợ giúp thuần (không phải React hook) cho use-soniox-recorder.js.
// Tách riêng để hook ghi âm dưới 200 dòng mà giữ nguyên 100% thứ tự xử lý và nội dung thông báo.

import { DEMO_STREAM_INTERVAL_MS, splitDemoSpeechChunks } from "../lib/soniox/demo-stream.js";
import { openSonioxLiveSession } from "../lib/soniox/live-client.js";

export const RECORDER_LABELS = {
  connecting: "Đang kết nối...",
  recordingDemo: "Đang ghi (Demo)",
  doneDemo: "Đã hoàn tất (Demo)",
  stoppedDemo: "Đã dừng (Demo)",
  notifyDoneDemo: "Đã hoàn tất ghi âm mô phỏng (Chế độ Demo).",
  notifyStoppedDemo: "Đã dừng ghi âm mô phỏng.",
  recordingLive: "Đang ghi (Soniox Live)",
  stoppingLive: "Đang chốt chữ...",
  finalizedLive: "Đã chốt văn bản",
};

// Xóa đồng hồ đếm giây và bộ hẹn giờ phát cụm từ mô phỏng ở chế độ Demo
export function resetRecorderTimers(timersRef) {
  clearInterval(timersRef.current.seconds);
  clearInterval(timersRef.current.demo);
  timersRef.current = { seconds: null, demo: null };
}

// Hủy yêu cầu xin khóa tạm đang bay (nếu có) và giải phóng tham chiếu AbortController
export function abortPendingKeyFetch(fetchAbortRef) {
  if (fetchAbortRef.current) {
    fetchAbortRef.current.abort();
    fetchAbortRef.current = null;
  }
}

// Hủy phiên Soniox Live đang chạy trước khi đổi sessionId để kịp chốt phần chữ dở vào ca cũ
export function abortActiveLiveSession(liveSessionRef) {
  if (liveSessionRef.current) {
    const activeLive = liveSessionRef.current;
    liveSessionRef.current = null;
    activeLive.abort();
  }
}

// Xin khóa phiên ghi âm tạm thời qua /api/soniox-key và chuẩn hóa kết quả Demo, Live hoặc thông báo lỗi
export async function requestSonioxSessionKey(caseId, signal) {
  let response;
  let data = {};
  try {
    response = await fetch("/api/soniox-key", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseId }),
      signal,
    });
    data = await response.json().catch(() => ({}));
  } catch {
    return {
      ok: false,
      aborted: Boolean(signal?.aborted),
      error: "Không kết nối được tới máy chủ để khởi tạo phiên ghi âm.",
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      aborted: false,
      error: data?.error || "Không thể bắt đầu ghi âm lúc này.",
    };
  }
  if (data?.mode === "demo") {
    return { ok: true, mode: "demo" };
  }
  if (data?.mode === "live" && typeof data?.temporaryApiKey === "string") {
    return { ok: true, mode: "live", temporaryApiKey: data.temporaryApiKey };
  }
  return {
    ok: false,
    aborted: false,
    error: "Phản hồi cấu hình nhận dạng giọng nói không hợp lệ.",
  };
}

// Ghép phần lời nói mô phỏng đang phát nối tiếp sau văn bản có sẵn của ca khám
export function appendStreamedTranscript(baseText, streamedText) {
  return baseText ? `${baseText}\n${streamedText}` : streamedText;
}

// Tạo bộ hẹn giờ phát từng cụm từ ở chế độ Demo theo đúng chu kỳ DEMO_STREAM_INTERVAL_MS
export function startDemoTranscriptTimer({
  initialText,
  sampleSpeech,
  isActive,
  onChunk,
  onComplete,
}) {
  const baseText = (initialText ?? "").trimEnd();
  const chunks = splitDemoSpeechChunks(sampleSpeech);
  const spoken = [];
  let index = 0;

  return setInterval(() => {
    if (!isActive()) return;
    if (index >= chunks.length) {
      onComplete();
      return;
    }
    spoken.push(chunks[index]);
    index += 1;
    onChunk(appendStreamedTranscript(baseText, spoken.join(" ")));
  }, DEMO_STREAM_INTERVAL_MS);
}

// Mở phiên Soniox Live kèm chốt chặn kiểm tra phiên ghi âm còn khớp sessionId trước mọi callback
export function startGuardedLiveSession({
  temporaryApiKey,
  initialText,
  isActive,
  onActiveOpen,
  onActiveTranscript,
  onActiveFinish,
  onActiveError,
}) {
  return openSonioxLiveSession({
    temporaryApiKey,
    initialText: initialText ?? "",
    onOpen: () => {
      if (isActive()) onActiveOpen();
    },
    onTranscript: (text) => {
      if (isActive()) onActiveTranscript(text);
    },
    onFinish: () => {
      if (isActive()) onActiveFinish();
    },
    onError: (message) => {
      if (isActive()) onActiveError(message);
    },
  });
}
