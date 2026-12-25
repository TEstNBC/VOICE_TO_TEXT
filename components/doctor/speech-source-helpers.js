// Hàm thuần cho khối ghi âm speech-source.js: nhãn/màu nút chính và dòng trạng thái theo phase.
// Tách riêng để speech-source.js dưới 200 dòng; không đổi chữ hiển thị.

// Xác định nhãn, màu và trạng thái khóa của nút ghi âm theo từng giai đoạn phase
export function getRecordButtonMeta(phase) {
  if (phase === "connecting") {
    return {
      label: "Đang kết nối...",
      disabled: true,
      className:
        "cursor-not-allowed min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold text-muted",
    };
  }
  if (phase === "recording") {
    return {
      label: "■ Dừng",
      disabled: false,
      className:
        "min-h-11 rounded-lg border border-danger bg-danger px-3 py-1.5 text-sm font-semibold text-paper",
    };
  }
  if (phase === "stopping") {
    return {
      label: "Đang chốt chữ...",
      disabled: true,
      className:
        "cursor-not-allowed min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold text-muted",
    };
  }
  return {
    label: "● Bắt đầu",
    disabled: false,
    className:
      "min-h-11 rounded-lg border border-danger bg-danger px-3 py-1.5 text-sm font-semibold text-paper",
  };
}

// Tạo dòng trạng thái ngắn hiển thị dưới tiêu đề hộp ghi âm
export function getRecorderSubtitle(phase, mode, recordingSeconds) {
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

// Nút "Huỷ kết nối" hiện khi đang kết nối: cao ≥ 44px (min-h-11), không vỡ ở màn 360px
export const CANCEL_CONNECT_BUTTON_CLASS =
  "min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold text-ink hover:border-brand";
