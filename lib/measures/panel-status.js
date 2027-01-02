// Hàm thuần xác định nhãn trạng thái góc phải và cờ cần mở khối "Số đo" trên màn nhỏ.
// Chữ cảnh báo bắt đầu bằng "Chờ" hoặc "Đang" để getSourceStatusToneClass tô màu cam.

export function getMeasuresPanelStatus({
  pendingCount = 0,
  conflictCount = 0,
  hasAny = false,
} = {}) {
  if (pendingCount > 0) {
    return { statusText: "Chờ xác nhận số nghe được", needsAttention: true };
  }
  if (conflictCount > 0) {
    return { statusText: "Đang có số lệch", needsAttention: true };
  }
  return {
    statusText: hasAny ? "Đã có số" : "Chưa nhập",
    needsAttention: false,
  };
}
