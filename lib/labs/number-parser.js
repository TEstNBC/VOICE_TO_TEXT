// Hàm thuần phân tích giá trị số dương/không âm trong phiếu xét nghiệm (hỗ trợ dấu phẩy và dấu chấm thập phân).
// Xuất parseLabNumber(raw); trả về null cho chuỗi mơ hồ, số âm, phân tách hàng nghìn lẫn lộn hoặc dữ liệu không hợp lệ.

const DECIMAL_NUMBER_PATTERN = /^\d+(?:\.\d+)?$/;

// Chuyển chuỗi hoặc số không âm sang Number hữu hạn; trả null nếu mơ hồ hoặc chứa ký tự toán tử/hàng nghìn
export function parseLabNumber(raw) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }

  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Không tự đoán phân tách hàng nghìn khi chuỗi chứa đồng thời cả dấu chấm và dấu phẩy
  if (trimmed.includes(".") && trimmed.includes(",")) {
    return null;
  }

  const separatorCount = (trimmed.match(/[.,]/g) ?? []).length;
  if (separatorCount > 1) {
    return null;
  }

  const normalized = trimmed.replace(",", ".");
  if (!DECIMAL_NUMBER_PATTERN.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
