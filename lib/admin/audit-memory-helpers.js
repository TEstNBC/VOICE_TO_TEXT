// Hàm thuần của bộ đệm nhật ký quản trị: làm sạch chuỗi, chuẩn hóa thời gian, tạo khóa chống trùng, che IP, rút gọn User-Agent.
// Tách khỏi audit-memory.js cho gọn; audit-memory.js vẫn re-export maskIpAddress và summarizeUserAgent.

const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/g;

// Làm sạch chuỗi ngắn an toàn (bỏ ký tự điều khiển, cắt tối đa 160 ký tự)
export function sanitizeAuditText(value, maxLength = 160) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(CONTROL_CHARS_PATTERN, "").trim().slice(0, maxLength);
}

// Chuẩn hóa thời gian sự kiện về chuỗi ISO hợp lệ
export function normalizeTimestamp(input, fallbackMs = Date.now()) {
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return input.toISOString();
  }
  if (typeof input === "string" && !Number.isNaN(Date.parse(input))) {
    return new Date(input).toISOString();
  }
  return new Date(fallbackMs).toISOString();
}

// Xác định mốc thời gian (ms) để so cửa sổ chống trùng: ưu tiên now, kế đến createdAt, cuối cùng Date.now()
export function resolveAuditTimeMs(createdAt, now) {
  if (typeof now === "number" && Number.isFinite(now)) {
    return now;
  }
  if (createdAt instanceof Date && !Number.isNaN(createdAt.getTime())) {
    return createdAt.getTime();
  }
  if (typeof createdAt === "string" && !Number.isNaN(Date.parse(createdAt))) {
    return Date.parse(createdAt);
  }
  return Date.now();
}

// Tạo khóa nhận diện sự kiện từ 4 trường đã làm sạch (khớp dữ liệu lưu thực tế)
export function buildAuditDedupeKey({ action, actorEmail, targetLabel, detail }) {
  return JSON.stringify([action, actorEmail, targetLabel, detail]);
}

// Che đoạn cuối của địa chỉ IPv4 để tránh hiển thị IP đầy đủ; IPv6 hoặc rỗng trả về "Nội bộ"
export function maskIpAddress(ip) {
  if (typeof ip !== "string" || ip.trim() === "") {
    return "Nội bộ";
  }
  const normalized = ip.trim().replace(/^::ffff:/i, "");
  const ipv4Match = normalized.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    return `${ipv4Match[1]}.${ipv4Match[2]}.${ipv4Match[3]}.*`;
  }
  return "Nội bộ";
}

// Rút gọn chuỗi User-Agent dài thành tên trình duyệt ngắn gọn, an toàn
export function summarizeUserAgent(ua) {
  if (typeof ua !== "string" || ua.trim() === "") {
    return "Trình duyệt web";
  }
  const text = ua.trim();
  if (/edg\//i.test(text)) {
    return "Edge";
  }
  if (/firefox\//i.test(text)) {
    return "Firefox";
  }
  if (/chrome\//i.test(text) && !/opr\//i.test(text)) {
    return "Chrome";
  }
  if (/safari\//i.test(text) && !/chrome\//i.test(text)) {
    return "Safari";
  }
  return "Trình duyệt web";
}