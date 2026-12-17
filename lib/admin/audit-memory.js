// Bộ đệm vòng trong RAM lưu tối đa 50 sự kiện quản trị & cảnh báo truy cập (không lưu mật khẩu/nội dung khám).
// Cung cấp hàm che địa chỉ IP, rút gọn User-Agent, ghi/đọc bộ đệm và móc hàm ghi bền bất đồng bộ (bắn và quên).

const MAX_AUDIT_ENTRIES = 50;
// Cửa sổ chống ghi đôi CẢNH BÁO (tone "alert") giống hệt nhau, ví dụ Next.js render trang /admin hai lần liên tiếp.
// Thao tác quản trị (tone info/ok) KHÔNG bị chống trùng: mọi lần đổi vai trò, thu hồi phiên đều phải có dòng nhật ký riêng.
export const AUDIT_DEDUPE_WINDOW_MS = 3000;
const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/g;
const ALLOWED_TONES = new Set(["info", "ok", "alert"]);

// Lấy hoặc khởi tạo mảng bộ đệm dùng chung trên globalThis
function getAuditStore() {
  if (!Array.isArray(globalThis.__troLyBacSiAdminAudit)) {
    globalThis.__troLyBacSiAdminAudit = [];
  }
  return globalThis.__troLyBacSiAdminAudit;
}

// Lấy hoặc khởi tạo Map chống trùng ngắn hạn trên globalThis (khóa -> { recordedAtMs, entry })
function getAuditDedupeStore() {
  if (!(globalThis.__troLyBacSiAdminAuditDedupe instanceof Map)) {
    globalThis.__troLyBacSiAdminAuditDedupe = new Map();
  }
  return globalThis.__troLyBacSiAdminAuditDedupe;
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
function normalizeTimestamp(input, fallbackMs = Date.now()) {
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return input.toISOString();
  }
  if (typeof input === "string" && !Number.isNaN(Date.parse(input))) {
    return new Date(input).toISOString();
  }
  return new Date(fallbackMs).toISOString();
}

// Xác định mốc thời gian (ms) để so cửa sổ chống trùng: ưu tiên now, kế đến createdAt, cuối cùng Date.now()
function resolveAuditTimeMs(createdAt, now) {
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
function buildAuditDedupeKey({ action, actorEmail, targetLabel, detail }) {
  return JSON.stringify([action, actorEmail, targetLabel, detail]);
}

// Dọn các khóa quá cửa sổ 3 giây và trả về bản ghi trước đó nếu sự kiện bị trùng ngắn hạn
function findRecentDuplicateAudit(dedupeKey, nowMs) {
  const dedupeStore = getAuditDedupeStore();
  for (const [key, item] of dedupeStore.entries()) {
    if (nowMs - item.recordedAtMs >= AUDIT_DEDUPE_WINDOW_MS) {
      dedupeStore.delete(key);
    }
  }
  const existing = dedupeStore.get(dedupeKey);
  if (existing && nowMs - existing.recordedAtMs < AUDIT_DEDUPE_WINDOW_MS) {
    return existing.entry;
  }
  return null;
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
  now,
} = {}) {
  const safeTone = ALLOWED_TONES.has(tone) ? tone : "info";
  const safeAction = sanitizeAuditText(action) || "Thao tác quản trị";
  const safeActorEmail = sanitizeAuditText(actorEmail) || "Hệ thống";
  const safeTargetLabel = sanitizeAuditText(targetLabel);
  const safeDetail = sanitizeAuditText(detail);
  const nowMs = resolveAuditTimeMs(createdAt, now);
  const dedupeKey = buildAuditDedupeKey({
    action: safeAction,
    actorEmail: safeActorEmail,
    targetLabel: safeTargetLabel,
    detail: safeDetail,
  });

  // Chỉ cảnh báo (alert) trùng trong vòng 3 giây mới bị bỏ qua; trả về đúng bản ghi đã ghi trước đó
  const isDedupable = safeTone === "alert";
  const duplicateEntry = isDedupable ? findRecentDuplicateAudit(dedupeKey, nowMs) : null;
  if (duplicateEntry) {
    return duplicateEntry;
  }

  const timestamp = normalizeTimestamp(createdAt, nowMs);
  const store = getAuditStore();
  const nextSeq = getNextAuditSeq();
  const entry = Object.freeze({
    // Đoạn ngẫu nhiên chống trùng id giữa nhiều tiến trình (nextSeq chỉ đếm riêng từng tiến trình); id trùng làm mất một dòng
    id: `audit_${nowMs}_${nextSeq}_${globalThis.crypto.randomUUID().slice(0, 8)}`,
    category: safeTone === "alert" ? "security" : "admin",
    action: safeAction,
    actorEmail: safeActorEmail,
    actorRole: safeTone === "alert" ? "doctor" : "admin",
    targetLabel: safeTargetLabel,
    detail: safeDetail,
    tone: safeTone,
    createdAt: timestamp,
  });

  if (isDedupable) getAuditDedupeStore().set(dedupeKey, { recordedAtMs: nowMs, entry });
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

// Xóa sạch bộ đệm sự kiện, bảng chống trùng, bộ đếm tuần tự và người ghi bền giả lập (chỉ dùng trong unit test để cô lập dữ liệu)
export function clearAdminAuditEventsForTest() {
  globalThis.__troLyBacSiAdminAudit = [];
  globalThis.__troLyBacSiAdminAuditSeq = 0;
  globalThis.__troLyBacSiAdminAuditDedupe = new Map();
  globalThis.__troLyBacSiAdminAuditPersister = null;
}
