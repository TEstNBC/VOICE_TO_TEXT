// Bộ đệm vòng trong RAM lưu tối đa 50 sự kiện quản trị & cảnh báo truy cập (không lưu mật khẩu/nội dung khám).
// Cung cấp hàm che địa chỉ IP, rút gọn User-Agent, ghi/đọc bộ đệm và móc hàm ghi bền bất đồng bộ (bắn và quên).

const MAX_AUDIT_ENTRIES = 50;
const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/g;
const ALLOWED_TONES = new Set(["info", "ok", "alert"]);

// Lấy hoặc khởi tạo mảng bộ đệm dùng chung trên globalThis
function getAuditStore() {
  if (!Array.isArray(globalThis.__troLyBacSiAdminAudit)) {
    globalThis.__troLyBacSiAdminAudit = [];
  }
  return globalThis.__troLyBacSiAdminAudit;
}

// Tăng bộ đếm tuần tự trên globalThis để id sự kiện không bao giờ trùng trong cùng 1ms
function getNextAuditSeq() {
  const prev = Number.isFinite(globalThis.__troLyBacSiAdminAuditSeq) ? globalThis.__troLyBacSiAdminAuditSeq : 0;
  return (globalThis.__troLyBacSiAdminAuditSeq = prev + 1);
}

// Làm sạch chuỗi ngắn an toàn (bỏ ký tự điều khiển, cắt tối đa 160 ký tự)
function sanitizeAuditText(value, maxLength = 160) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(CONTROL_CHARS_PATTERN, "").trim().slice(0, maxLength);
}

// Chuẩn hóa thời gian sự kiện về chuỗi ISO hợp lệ
function normalizeTimestamp(input) {
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return input.toISOString();
  }
  if (typeof input === "string" && !Number.isNaN(Date.parse(input))) {
    return new Date(input).toISOString();
  }
  return new Date().toISOString();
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

// Đăng ký người ghi bền bất đồng bộ (ví dụ ghi PostgreSQL ở tầng ứng dụng); truyền null để gỡ đăng ký
export function setAdminAuditPersister(fn) {
  globalThis.__troLyBacSiAdminAuditPersister = typeof fn === "function" ? fn : null;
}

// Ghi một sự kiện quản trị hoặc cảnh báo 403 vào bộ đệm vòng (chỉ nhận trường chữ cố định)
export function recordAdminAuditEvent({
  action,
  actorEmail,
  targetLabel = "",
  detail = "",
  tone = "info",
  createdAt,
} = {}) {
  const safeTone = ALLOWED_TONES.has(tone) ? tone : "info";
  const timestamp = normalizeTimestamp(createdAt);
  const store = getAuditStore();
  const nextSeq = getNextAuditSeq();
  const entry = Object.freeze({
    id: `audit_${Date.now()}_${nextSeq}`,
    category: safeTone === "alert" ? "security" : "admin",
    action: sanitizeAuditText(action) || "Thao tác quản trị",
    actorEmail: sanitizeAuditText(actorEmail) || "Hệ thống",
    actorRole: safeTone === "alert" ? "doctor" : "admin",
    targetLabel: sanitizeAuditText(targetLabel),
    detail: sanitizeAuditText(detail),
    tone: safeTone,
    createdAt: timestamp,
  });

  store.unshift(entry);
  if (store.length > MAX_AUDIT_ENTRIES) {
    store.length = MAX_AUDIT_ENTRIES;
  }

  const persister = globalThis.__troLyBacSiAdminAuditPersister;
  if (typeof persister === "function") {
    // Bắn và quên: lỗi DB không được làm hỏng thao tác chính và tuyệt đối không log nội dung
    Promise.resolve()
      .then(() => persister(entry))
      .catch(() => {});
  }
  return entry;
}

// Trả về bản sao danh sách sự kiện quản trị hiện có trong bộ đệm vòng
export function listAdminAuditEvents() {
  return [...getAuditStore()];
}

// Xóa sạch bộ đệm sự kiện, bộ đếm tuần tự và người ghi bền giả lập (chỉ dùng trong unit test để cô lập dữ liệu)
export function clearAdminAuditEventsForTest() {
  globalThis.__troLyBacSiAdminAudit = [];
  globalThis.__troLyBacSiAdminAuditSeq = 0;
  globalThis.__troLyBacSiAdminAuditPersister = null;
}
