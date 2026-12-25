// Hàm thuần gộp, lọc trắng DTO, khử trùng theo id, sắp xếp giảm dần theo thời gian và cắt trần 40 dòng nhật ký quản trị.
// Hỗ trợ fallback sang bộ đệm RAM khi không truyền queryAdminAuditEvents hoặc khi truy vấn PostgreSQL gặp lỗi.

const DEFAULT_LOG_LIMIT = 40;
const ALLOWED_CATEGORIES = new Set(["admin", "security", "session", "mcp"]);
const ALLOWED_TONES = new Set(["info", "ok", "alert"]);

// Chuẩn hóa mốc thời gian về chuỗi ISO hợp lệ (trả chuỗi rỗng nếu không phân tích được)
function toSafeIsoString(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  return "";
}

// Lọc trắng từng dòng nhật ký về đúng 9 trường an toàn để không lọt bất kỳ trường nhạy cảm nào
function toSafeAuditLogEntry(item) {
  if (!item || typeof item !== "object") {
    return null;
  }
  const id = typeof item.id === "string" ? item.id.trim() : "";
  if (!id) {
    return null;
  }
  const category = ALLOWED_CATEGORIES.has(item.category) ? item.category : "admin";
  const tone = ALLOWED_TONES.has(item.tone) ? item.tone : "info";
  const createdAt = toSafeIsoString(item.createdAt) || new Date(0).toISOString();

  return {
    id,
    category,
    action: String(item.action ?? "Thao tác quản trị"),
    actorEmail: String(item.actorEmail ?? "Hệ thống"),
    actorRole: item.actorRole === "doctor" ? "doctor" : "admin",
    targetLabel: String(item.targetLabel ?? ""),
    detail: String(item.detail ?? ""),
    tone,
    createdAt,
  };
}

// Gộp nhật ký DB, bộ đệm RAM và phiên đăng nhập; khử trùng theo id, sắp xếp mới nhất lên đầu và cắt tối đa limit dòng
export function mergeAdminAccessLogs({
  dbAuditEvents = [],
  ramAuditEvents = [],
  sessionLogs = [],
  limit = DEFAULT_LOG_LIMIT,
} = {}) {
  const seenIds = new Set();
  const merged = [];
  const sources = [
    ...(Array.isArray(dbAuditEvents) ? dbAuditEvents : []),
    ...(Array.isArray(ramAuditEvents) ? ramAuditEvents : []),
    ...(Array.isArray(sessionLogs) ? sessionLogs : []),
  ];

  for (const raw of sources) {
    const safeEntry = toSafeAuditLogEntry(raw);
    if (!safeEntry || seenIds.has(safeEntry.id)) {
      continue;
    }
    seenIds.add(safeEntry.id);
    merged.push(safeEntry);
  }

  const maxItems = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_LOG_LIMIT;
  return merged
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
    .slice(0, maxItems);
}

// Đọc nhật ký DB qua dep tùy chọn (chỉ gọi khi được truyền vào; lỗi DB tự fallback sang RAM) rồi gộp với phiên đăng nhập
export async function loadMergedAdminAccessLogs({
  deps,
  ramAuditEvents = [],
  sessionLogs = [],
} = {}) {
  let dbAuditEvents = [];
  if (typeof deps?.queryAdminAuditEvents === "function") {
    try {
      const rows = await deps.queryAdminAuditEvents();
      if (Array.isArray(rows)) {
        dbAuditEvents = rows;
      }
    } catch {
      // Lỗi đọc bảng nhật ký DB: tự động giữ nguyên dữ liệu từ bộ đệm RAM
      dbAuditEvents = [];
    }
  }
  return mergeAdminAccessLogs({ dbAuditEvents, ramAuditEvents, sessionLogs, limit: DEFAULT_LOG_LIMIT });
}
