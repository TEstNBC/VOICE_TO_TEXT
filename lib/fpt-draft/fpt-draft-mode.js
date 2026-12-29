// T114: cờ bật nút "Soạn nháp bằng FPT" (thử thay Claude). Mặc định TẮT; chỉ bật khi FPT_DRAFT_ENABLED=true.
// Không phụ thuộc AI_API_ENABLED vì FPT chỉ nhận dữ liệu giả trong giai đoạn thử.

export const FPT_DRAFT_DISABLED_ERROR = "Chức năng soạn nháp bằng FPT đang tắt.";

export function isFptDraftEnabled(env = process.env) {
  return String(env?.FPT_DRAFT_ENABLED ?? "").trim().toLowerCase() === "true";
}
