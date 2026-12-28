// T106: bật riêng mục 2 (đọc chữ viết tay) và mục 3 (đọc phiếu xét nghiệm) bằng FPT qua FPT_OCR_ENABLED=true,
// không mở gộp hồ sơ, lọc triệu chứng hay chuỗi agent (các phần đó vẫn theo AI_API_ENABLED).
// Chỉ cho qua khi nhà cung cấp đã chọn cho đúng mục đó là "fpt-llm", để cờ này không bao giờ gọi Claude/Gemini.

import { resolveLabProvider } from "../labs/lab-service.js";
import { resolveOcrProvider } from "../ocr/providers/index.js";

export const FPT_OCR_KINDS = ["ocr", "lab"];

// kind = "ocr" (mục 2) hoặc "lab" (mục 3)
export function isFptOcrOnlyEnabled(env = process.env, kind = "") {
  const safeEnv = env ?? {};
  if (String(safeEnv.FPT_OCR_ENABLED ?? "").trim().toLowerCase() !== "true") return false;
  if (!FPT_OCR_KINDS.includes(kind)) return false;
  const resolved = kind === "lab" ? resolveLabProvider(safeEnv) : resolveOcrProvider(safeEnv);
  return Boolean(resolved?.ok && resolved.providerName === "fpt-llm");
}
