// T114/T116: giới hạn lượt soạn nháp (mọi nhà cung cấp dùng chung) trong bộ nhớ tiến trình (đủ cho một máy chủ VPS):
// mỗi (bác sĩ, ca) chỉ một lượt đang chạy, và mỗi bác sĩ tối đa 6 lượt trong 10 phút.

const MAX_RUNS_PER_WINDOW = 6;
const WINDOW_MS = 10 * 60 * 1000;

const running = new Set();
const startsByUser = new Map();

// Xin một lượt: trả { ok:true, release } hoặc { ok:false } (đang soạn hoặc quá nhanh). Gọi release() trong finally.
export function acquireDraftSlot(userId, caseId, now = Date.now()) {
  const key = `${userId}|${caseId}`;
  if (running.has(key)) return { ok: false };
  const recent = (startsByUser.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= MAX_RUNS_PER_WINDOW) {
    startsByUser.set(userId, recent);
    return { ok: false };
  }
  recent.push(now);
  startsByUser.set(userId, recent);
  running.add(key);
  return { ok: true, release: () => running.delete(key) };
}

export function resetDraftLimitsForTest() {
  running.clear();
  startsByUser.clear();
}
