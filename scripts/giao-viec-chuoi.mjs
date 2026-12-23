// Logic thuần cho chuỗi agent tự chuyển (không chạy tiến trình nào ở đây, dễ test).
import fs from "node:fs";

// Dấu hiệu hết hạn mức: chỉ dùng cụm đủ rõ, tránh bắt nhầm output build/test
const QUOTA_MARKERS = [
  "rate limit", "usage limit", "limit reached", "too many requests",
  "quota exceeded", "exceeded your current quota", "insufficient quota", "insufficient_quota",
  "resource_exhausted", "resource exhausted", "out of credits", "out of tokens",
  "credit balance is too low", "hết hạn mức", "hết token", "hết lượt",
];
// Số 429 chỉ tính khi có ngữ cảnh đứng trước (vế "too many requests" phía sau đã nằm trong danh sách trên)
const HTTP_429 = /\b(?:http(?:\/[\d.]+)?|status(?:[ _-]?code)?|error(?:[ _-]?code)?|code)\b["']?\s*[:=]?\s*429\b/;
// Lỗi hạn mức nằm ở cuối output; phần đầu có thể chỉ là agent đọc lại mã hoặc brief
const TAIL_CHARS = 4000;

export function isQuotaError(text) {
  if (typeof text !== "string" || text === "") return false;
  const t = text.slice(-TAIL_CHARS).toLowerCase();
  return HTTP_429.test(t) || QUOTA_MARKERS.some((m) => t.includes(m));
}

const ROLES = ["code", "test"];
const PREFERS = ["claude", "agy"];

// Mặc định chỉ dùng Claude; agy chỉ được thêm vào chuỗi khi bật withAgy (cờ --co-agy)
export function buildChain({ role = "code", prefer = "claude", withAgy = false } = {}) {
  if (!ROLES.includes(role)) throw new Error(`Vai tro khong hop le: ${role}`);
  if (!PREFERS.includes(prefer)) throw new Error(`Uu tien khong hop le: ${prefer}`);
  if (prefer === "agy" && !withAgy) throw new Error("Uu tien agy can --co-agy");
  const claude = ["sonnet", "haiku"].map((model) => ({ engine: "claude", model }));
  const agyModels =
    role === "code"
      ? ["gemini-4-neon-medium", "gemini-4-carbon-medium"]
      : ["gemini-4-carbon-medium", "gemini-4-neon-medium"];
  const agy = agyModels.map((model) => ({ engine: "agy", model }));
  let ordered = claude;
  if (withAgy) ordered = prefer === "claude" ? [...claude, ...agy] : [...agy, ...claude];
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
