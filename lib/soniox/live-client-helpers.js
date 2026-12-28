// Thông báo lỗi và hàm dọn dẹp micro/WebSocket thuần dùng cho phiên Soniox Live (live-client.js).
// Tách riêng để file chính gọn; không đổi hành vi.

export const MSG_NO_MIC_SUPPORT =
  "Trình duyệt không mở được micro (cần cấp quyền micro và kết nối HTTPS).";
export const MSG_MIC_DENIED =
  "Chưa được cấp quyền micro. Bác sĩ có thể cấp quyền hoặc nhập tay bên dưới.";
export const MSG_WS_INTERRUPTED =
  "Kết nối nhận dạng giọng nói bị gián đoạn. Văn bản đã nhận vẫn được giữ nguyên.";
export const MSG_SONIOX_ERROR =
  "Dịch vụ nhận dạng giọng nói báo lỗi kết nối. Văn bản đã nhận vẫn được giữ nguyên.";
export const MSG_CONNECT_TIMEOUT =
  "Chưa kết nối được micro/máy chủ ghi âm. Hãy kiểm tra quyền micro rồi thử lại.";

// Kiểm tra trình duyệt có hỗ trợ mở micro và MediaRecorder không
export function isMicSupported() {
  return !(
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  );
}

// Tắt MediaRecorder và toàn bộ track micro ngay lập tức, đồng thời gỡ sự kiện gắn kèm
export function releaseMedia(recorder, stream) {
  if (recorder) {
    recorder.ondataavailable = null;
    recorder.onerror = null;
    if (recorder.state !== "inactive") {
      try { recorder.stop(); } catch {}
    }
  }
  if (stream) {
    stream.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
  }
}

// Gỡ handler rồi đóng WebSocket an toàn để không nhận sự kiện muộn
export function detachAndCloseSocket(socket) {
  socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
  if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
    try { socket.close(); } catch {}
  }
}

// Tắt mọi track của một luồng micro (dùng cho luồng đến muộn, chưa gắn vào phiên)
function stopStreamTracks(stream) {
  try { stream?.getTracks?.().forEach((track) => track.stop()); } catch {}
}

// Xin quyền micro có hạn: trả { result, cancel }. result luôn kết thúc với status
// "ok" | "denied" | "timeout" | "cancelled". Nếu quyền được cấp SAU khi đã hết hạn/huỷ
// thì tắt ngay các track vừa nhận để micro không bật ngầm.
export function requestMicWithTimeout(timeoutMs) {
  let settled = false;
  let timer = null;
  let resolveResult;
  const result = new Promise((resolve) => { resolveResult = resolve; });
  const settle = (value) => {
    if (settled) return false;
    settled = true;
    clearTimeout(timer);
    resolveResult(value);
    return true;
  };
  timer = setTimeout(() => settle({ status: "timeout" }), timeoutMs);
  Promise.resolve()
    .then(() => navigator.mediaDevices.getUserMedia({ audio: true }))
    .then(
      (stream) => { if (!settle({ status: "ok", stream })) stopStreamTracks(stream); },
      () => { settle({ status: "denied" }); }
    );
  return { result, cancel: () => settle({ status: "cancelled" }) };
}
