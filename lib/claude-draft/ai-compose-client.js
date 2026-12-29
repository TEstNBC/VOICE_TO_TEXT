// Gọi POST /api/nhap-ai từ trình duyệt (nút "Soạn nháp bằng <nhà cung cấp> (thử)").
// Gửi { caseId, provider }; chuẩn hoá về { ok, removedCount, label, error }.
// Lỗi kết nối trả câu cố định, không lộ chi tiết hệ thống.
// Không lưu gì ở trình duyệt: nội dung bản nháp do server giữ trong hsba_draft (tối đa 72 giờ).

export const AI_COMPOSE_API_URL = "/api/nhap-ai";
export const AI_COMPOSE_NETWORK_ERROR = "Không kết nối được tới máy chủ.";
export const AI_COMPOSE_DEFAULT_ERROR = "Chưa soạn được bản nháp lúc này, vui lòng thử lại.";

export async function composeDraftWithProviderRequest({ caseId, provider, fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(AI_COMPOSE_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ caseId: String(caseId ?? ""), provider: String(provider ?? "") }),
    });
    const raw = await response.json().catch(() => null);
    const data = raw && typeof raw === "object" ? raw : {};
    if (!response.ok || data.ok !== true) {
      const error = typeof data.error === "string" && data.error.trim() ? data.error : AI_COMPOSE_DEFAULT_ERROR;
      return { ok: false, status: response.status, error };
    }
    const removed = Number(data.removedCount);
    return {
      ok: true,
      status: response.status,
      removedCount: Number.isFinite(removed) && removed > 0 ? removed : 0,
      label: typeof data.label === "string" ? data.label.trim() : "",
    };
  } catch {
    return { ok: false, status: 0, error: AI_COMPOSE_NETWORK_ERROR };
  }
}
