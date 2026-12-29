// Gọi POST /api/nhap-fpt từ trình duyệt (nút "Soạn nháp bằng FPT (thử)").
// Chuẩn hoá về { ok, removedCount, error }; lỗi kết nối trả câu cố định, không lộ chi tiết hệ thống.
// Không lưu gì ở trình duyệt: nội dung bản nháp do server giữ trong hsba_draft (tối đa 72 giờ).

export const FPT_COMPOSE_API_URL = "/api/nhap-fpt";
export const FPT_COMPOSE_NETWORK_ERROR = "Không kết nối được tới máy chủ.";
export const FPT_COMPOSE_DEFAULT_ERROR = "Chưa soạn được bản nháp bằng FPT lúc này, vui lòng thử lại.";

export async function composeDraftWithFptRequest({ caseId, fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(FPT_COMPOSE_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ caseId: String(caseId ?? "") }),
    });
    const raw = await response.json().catch(() => null);
    const data = raw && typeof raw === "object" ? raw : {};
    if (!response.ok || data.ok !== true) {
      const error = typeof data.error === "string" && data.error.trim() ? data.error : FPT_COMPOSE_DEFAULT_ERROR;
      return { ok: false, status: response.status, error };
    }
    const removed = Number(data.removedCount);
    return { ok: true, status: response.status, removedCount: Number.isFinite(removed) && removed > 0 ? removed : 0 };
  } catch {
    return { ok: false, status: 0, error: FPT_COMPOSE_NETWORK_ERROR };
  }
}
