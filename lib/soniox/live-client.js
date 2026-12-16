// Bộ điều khiển phiên ghi âm Live trên trình duyệt: mở micro, truyền trực tiếp qua WebSocket Soniox stt-rt-v6.
// Không lưu tệp âm thanh, không gom mảng chunk Blob; luôn tắt sạch track micro và chốt phần chữ dở khi dừng/lỗi.

import {
  buildSonioxStartConfig,
  SONIOX_FINISH_TIMEOUT_MS,
  SONIOX_RECORDER_TIMESLICE_MS,
  SONIOX_WS_SUBPROTOCOL,
  SONIOX_WS_URL,
} from "./constants.js";
import { createTranscriptAssembler } from "./transcript-assembler.js";

const MSG_NO_MIC_SUPPORT =
  "Trình duyệt không mở được micro (cần cấp quyền micro và kết nối HTTPS).";
const MSG_MIC_DENIED =
  "Chưa được cấp quyền micro. Bác sĩ có thể cấp quyền hoặc nhập tay bên dưới.";
const MSG_WS_INTERRUPTED =
  "Kết nối nhận dạng giọng nói bị gián đoạn. Văn bản đã nhận vẫn được giữ nguyên.";
const MSG_SONIOX_ERROR =
  "Dịch vụ nhận dạng giọng nói báo lỗi kết nối. Văn bản đã nhận vẫn được giữ nguyên.";

// Mở một phiên Soniox Live và trả về bộ điều khiển { requestStop, abort } dùng ngay lập tức
export function openSonioxLiveSession({
  temporaryApiKey,
  initialText = "",
  onOpen,
  onTranscript,
  onFinish,
  onError,
}) {
  let aborted = false;
  let stopping = false;
  let finished = false;
  let ws = null;
  let stream = null;
  let recorder = null;
  let finishTimer = null;
  let assembler = createTranscriptAssembler(initialText);

  // Tắt MediaRecorder và toàn bộ track micro ngay lập tức, đồng thời gỡ sự kiện gắn kèm
  function stopMedia() {
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") {
        try { recorder.stop(); } catch {}
      }
      recorder = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      stream = null;
    }
  }

  // Đóng WebSocket an toàn và gỡ handler để không nhận sự kiện muộn
  function closeSocket() {
    if (!ws) return;
    const socket = ws;
    ws = null;
    socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      try { socket.close(); } catch {}
    }
  }

  // Chốt mọi token tạm thời đang có để giữ nguyên 100% văn bản đã nhận
  function flushPending() {
    if (!assembler) return;
    const currentAssembler = assembler;
    assembler = null;
    const flushedText = currentAssembler.flushPendingAsFinal();
    if (flushedText !== initialText) onTranscript?.(flushedText);
  }

  // Hoàn tất phiên theo kết quả thành công hoặc lỗi (chỉ chạy một lần)
  function complete(errorMessage = "") {
    if (finished) return;
    finished = true;
    clearTimeout(finishTimer);
    finishTimer = null;
    stopMedia();
    flushPending();
    closeSocket();
    if (aborted) return;
    if (errorMessage) onError?.(errorMessage);
    else onFinish?.();
  }

  // Hủy phiên lập tức khi đổi ca khám hoặc rời màn hình
  function abort() {
    if (aborted) return;
    aborted = true;
    finished = true;
    clearTimeout(finishTimer);
    finishTimer = null;
    stopMedia();
    flushPending();
    closeSocket();
  }

  // Dừng thu âm, tắt micro ngay, gửi khung rỗng "" cho Soniox và chờ chốt tối đa 2 giây
  function requestStop() {
    if (aborted || finished || stopping) return;
    stopping = true;
    stopMedia();
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send("");
      } catch {
        complete("");
        return;
      }
      finishTimer = setTimeout(() => complete(""), SONIOX_FINISH_TIMEOUT_MS);
    } else {
      complete("");
    }
  }

  // Tự dừng êm và giữ nguyên văn bản khi micro rời bị ngắt hoặc bộ thu gặp lỗi
  function handleMediaEnded() {
    if (!aborted && !finished && !stopping) complete("");
  }

  // Khởi động xin quyền micro và thiết lập kết nối WebSocket tới Soniox
  async function start() {
    if (aborted || finished) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      return complete(MSG_NO_MIC_SUPPORT);
    }

    let micStream;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return complete(MSG_MIC_DENIED);
    }

    if (aborted || finished) {
      micStream.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = micStream;
    stream.getTracks().forEach((track) => {
      track.onended = handleMediaEnded;
    });

    try {
      ws = new WebSocket(SONIOX_WS_URL, [SONIOX_WS_SUBPROTOCOL, temporaryApiKey]);
    } catch {
      return complete(MSG_WS_INTERRUPTED);
    }

    ws.onopen = () => {
      if (aborted || finished) return;
      try {
        ws.send(JSON.stringify(buildSonioxStartConfig()));
        recorder = new MediaRecorder(stream);
        recorder.onerror = handleMediaEnded;
        recorder.ondataavailable = (event) => {
          if (!aborted && !stopping && event.data?.size > 0 && ws?.readyState === WebSocket.OPEN) {
            ws.send(event.data);
          }
        };
        recorder.start(SONIOX_RECORDER_TIMESLICE_MS);
      } catch {
        return complete(MSG_NO_MIC_SUPPORT);
      }
      onOpen?.();
    };

    ws.onmessage = (event) => {
      if (aborted || finished) return;
      let payload;
      try { payload = JSON.parse(event.data); } catch { return; }
      if (payload?.error_code || payload?.error_message) return complete(MSG_SONIOX_ERROR);
      if (assembler) onTranscript?.(assembler.ingestResponse(payload));
      if (payload?.finished === true) complete("");
    };

    const handleDisconnect = () => {
      if (!aborted && !finished) complete(stopping ? "" : MSG_WS_INTERRUPTED);
    };
    ws.onerror = handleDisconnect;
    ws.onclose = handleDisconnect;
  }

  queueMicrotask(start);
  return { requestStop, abort };
}
