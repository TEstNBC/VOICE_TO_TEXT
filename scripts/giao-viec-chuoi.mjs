// Logic thuần cho chuỗi agent tự chuyển (không chạy tiến trình nào ở đây, dễ test).
import fs from "node:fs";

// Dấu hiệu hết hạn mức (so khớp không phân biệt hoa thường)
const QUOTA_MARKERS = [
  "quota", "rate limit", "usage limit", "limit reached", "exhausted",
  "resource_exhausted", "429", "too many requests", "out of credits",
  "out of tokens", "credit balance", "insufficient",
  "hết hạn mức", "hết token", "hết lượt",
];

export function isQuotaError(text) {
  if (typeof text !== "string" || text === "") return false;
  const t = text.toLowerCase();
  return QUOTA_MARKERS.some((m) => t.includes(m));
}

const ROLES = ["code", "test"];
const PREFERS = ["claude", "agy"];

export function buildChain({ role = "code", prefer = "claude" } = {}) {
  if (!ROLES.includes(role)) throw new Error(`Vai tro khong hop le: ${role}`);
  if (!PREFERS.includes(prefer)) throw new Error(`Uu tien khong hop le: ${prefer}`);
  const claude = ["sonnet", "haiku"].map((model) => ({ engine: "claude", model }));
  const agyModels =
    role === "code"
      ? ["gemini-4-neon-medium", "gemini-4-carbon-medium"]
      : ["gemini-4-carbon-medium", "gemini-4-neon-medium"];
  const agy = agyModels.map((model) => ({ engine: "agy", model }));
  const ordered = prefer === "claude" ? [...claude, ...agy] : [...agy, ...claude];
  return ordered.map((x) => ({ ...x, key: `${x.engine}:${x.model}` }));
}

// Trả trạng thái MỚI, không sửa object cũ
export function markCooldown(state, key, now, minutes = 120) {
  return { ...state, [key]: now + minutes * 60000 };
}

export function isCoolingDown(state, key, now) {
  return Boolean(state) && state[key] > now;
}

// Nếu tất cả đang cooldown thì thử lại cả chuỗi (người dùng có thể đã nạp thêm)
export function pickRunnable(chain, state, now) {
  const ok = chain.filter((c) => !isCoolingDown(state, c.key, now));
  return ok.length === 0 ? chain : ok;
}

export function decideOutcome({ exitCode, output, changed }) {
  if (exitCode === 0 && changed) return "ok";
  if (isQuotaError(output)) return "quota";
  return "failed";
}

export function loadCooldown(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

export function saveCooldown(file, state) {
  fs.writeFileSync(file, JSON.stringify(state, null, 2), "utf8");
}
