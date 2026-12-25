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
