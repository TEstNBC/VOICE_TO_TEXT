// Bộ điều khiển phiên ghi âm Live trên trình duyệt: mở micro, truyền trực tiếp qua WebSocket Soniox stt-rt-v6.
// Không lưu tệp âm thanh, không gom mảng chunk Blob; luôn tắt sạch track micro và chốt phần chữ dở khi dừng/lỗi.

import {
  buildSonioxStartConfig,
  SONIOX_CONNECT_TIMEOUT_MS,
  SONIOX_FINISH_TIMEOUT_MS,
  SONIOX_RECORDER_TIMESLICE_MS,
  SONIOX_WS_SUBPROTOCOL,
  SONIOX_WS_URL,
} from "./constants.js";
import { createTranscriptAssembler } from "./transcript-assembler.js";
import {
  MSG_CONNECT_TIMEOUT,
  MSG_MIC_DENIED,
  MSG_NO_MIC_SUPPORT,
  MSG_SONIOX_ERROR,
  MSG_WS_INTERRUPTED,
  detachAndCloseSocket,
  isMicSupported,
  releaseMedia,
  requestMicWithTimeout,
} from "./live-client-helpers.js";

// Mở một phiên Soniox Live và trả về bộ điều khiển { requestStop, abort } dùng ngay lập tức.
// micTimeoutMs / connectTimeoutMs: hạn chờ quyền micro và chờ WebSocket mở (test truyền hạn ngắn).
export function openSonioxLiveSession({
  temporaryApiKey,
  initialText = "",
  micTimeoutMs = SONIOX_CONNECT_TIMEOUT_MS,
  connectTimeoutMs = SONIOX_CONNECT_TIMEOUT_MS,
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
  let connectTimer = null;
  let micRequest = null;
  let assembler = createTranscriptAssembler(initialText);

  // Tắt MediaRecorder và toàn bộ track micro ngay lập tức, đồng thời gỡ sự kiện gắn kèm
  function stopMedia() {
    releaseMedia(recorder, stream);
    recorder = null;
    stream = null;
  }

  // Đóng WebSocket an toàn và gỡ handler để không nhận sự kiện muộn
  function closeSocket() {
    if (!ws) return;
    const socket = ws;
    ws = null;
    detachAndCloseSocket(socket);
  }

  // Chốt mọi token tạm thời đang có để giữ nguyên 100% văn bản đã nhận
  function flushPending() {
    if (!assembler) return;
    const currentAssembler = assembler;
    assembler = null;
    const flushedText = currentAssembler.flushPendingAsFinal();
    if (flushedText !== initialText) onTranscript?.(flushedText);
  }

  // Bỏ hạn chờ kết nối và huỷ lượt xin quyền micro đang treo (track đến muộn sẽ bị tắt ngay)
  function clearPendingConnect() {
    clearTimeout(connectTimer);
    connectTimer = null;
    micRequest?.cancel();
    micRequest = null;
  }

  // Hoàn tất phiên theo kết quả thành công hoặc lỗi (chỉ chạy một lần)
  function complete(errorMessage = "") {
    if (finished) return;
    finished = true;
    clearPendingConnect();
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
    clearPendingConnect();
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
    if (!isMicSupported()) return complete(MSG_NO_MIC_SUPPORT);

    // Bác sĩ có thể bỏ qua hộp xin quyền micro: có hạn để không treo mãi ở "Đang kết nối..."
    micRequest = requestMicWithTimeout(micTimeoutMs);
    const mic = await micRequest.result;
    micRequest = null;
    if (mic.status === "denied") return complete(MSG_MIC_DENIED);
    if (mic.status === "timeout") return complete(MSG_CONNECT_TIMEOUT);
    if (mic.status !== "ok") return;

    if (aborted || finished) return mic.stream.getTracks().forEach((track) => track.stop());
    stream = mic.stream;
    stream.getTracks().forEach((track) => {
      track.onended = handleMediaEnded;
    });

    try {
      ws = new WebSocket(SONIOX_WS_URL, [SONIOX_WS_SUBPROTOCOL, temporaryApiKey]);
    } catch {
      return complete(MSG_WS_INTERRUPTED);
    }
    // Hạn cho trạng thái CONNECTING: quá hạn thì đóng socket và tắt micro qua complete()
    connectTimer = setTimeout(() => complete(MSG_CONNECT_TIMEOUT), connectTimeoutMs);

    ws.onopen = () => {
      if (aborted || finished) return;
      clearTimeout(connectTimer);
      connectTimer = null;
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
