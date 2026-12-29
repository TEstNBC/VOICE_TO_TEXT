// Các hàm dùng chung cho các adapter đọc chữ viết tay (đọc API key ở server và chuẩn hóa lỗi upstream).
// Giúp tránh lặp lại logic kiểm tra cấu hình và đảm bảo không bao giờ làm lộ khóa gốc khi lỗi.

// Đọc khóa API từ biến môi trường server, trả lỗi 503 chung chung nếu chưa cấu hình
export function readProviderApiKey(env, envKeyName) {
  const apiKey =
    typeof env?.[envKeyName] === "string" ? env[envKeyName].trim() : "";

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "Chưa cấu hình khóa dịch vụ đọc chữ viết tay trên máy chủ.",
    };
  }

  return { ok: true, apiKey };
}

// Trả về lỗi 502 thống nhất khi nhà cung cấp OCR gặp sự cố hoặc phản hồi không hợp lệ
export function ocrUpstreamError() {
  return {
    ok: false,
    status: 502,
    error: "Dịch vụ đọc chữ viết tay tạm thời không phản hồi hợp lệ.",
  };
}
