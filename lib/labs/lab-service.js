// Nghiệp vụ chọn nhà cung cấp, phân quyền ca khám, xác thực tệp ảnh/PDF và tự tính cờ chỉ số xét nghiệm ở server.
// Xuất resolveLabProvider, attachComputedLabFlags và readLabSheet.

import { describeUpstreamError } from "../ai/upstream-error.js";
import { getCaseForUser } from "../cases.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { recognizeWithClaude } from "../ocr/providers/claude.js";
import { recognizeWithFptLlm } from "../ocr/providers/fpt-llm.js";
import { recognizeWithGemini } from "../ocr/providers/gemini.js";
import { recognizeLabWithOpenAiCompat } from "../ocr/providers/openai-compatible.js";
import { parseAiLabJson } from "./ai-lab-parser.js";
import { LAB_MAX_TOKENS, LAB_OCR_PROMPT, LAB_PROVIDERS, LAB_TIMEOUT_MS } from "./constants.js";
import { validateLabFile, validateLabFileMeta } from "./lab-file-validator.js";
import { attachComputedLabFlags } from "./computed-flags.js";

export { attachComputedLabFlags };

const LAB_ADAPTERS = {
  claude: recognizeWithClaude,
  gemini: recognizeWithGemini,
  "fpt-llm": recognizeWithFptLlm,
  "openai-compatible": recognizeLabWithOpenAiCompat,
};

// Trả lỗi HTTP thống nhất gồm mã status và thân JSON { error }
function failLab(status, error) {
  return { status, body: { error } };
}

// Chọn nhà cung cấp đọc phiếu xét nghiệm (ưu tiên LAB_PROVIDER; nếu trống lấy theo OCR_PROVIDER và tự chuyển fpt -> claude, fpt-llm dùng luôn fpt-llm)
export function resolveLabProvider(env = process.env) {
  const rawLabProvider = String(env?.LAB_PROVIDER ?? "").trim().toLowerCase();
  if (rawLabProvider) {
    if (!LAB_PROVIDERS.includes(rawLabProvider)) {
      return { ok: false, status: 503, error: "Cấu hình nhà cung cấp đọc phiếu xét nghiệm không hợp lệ." };
    }
    return { ok: true, providerName: rawLabProvider, adapter: LAB_ADAPTERS[rawLabProvider] };
  }

  const rawOcrProvider = String(env?.OCR_PROVIDER ?? "claude").trim().toLowerCase() || "claude";
  // FPT.AI không hỗ trợ đọc bảng/PDF nên khi LAB_PROVIDER để trống sẽ tự chuyển sang claude
  if (rawOcrProvider === "claude" || rawOcrProvider === "fpt") {
    return { ok: true, providerName: "claude", adapter: LAB_ADAPTERS.claude };
  }
  // fpt-llm (FPT AI chuẩn OpenAI) đọc được ảnh bảng nên dùng luôn cho phiếu
  if (rawOcrProvider === "fpt-llm") {
    return { ok: true, providerName: "fpt-llm", adapter: LAB_ADAPTERS["fpt-llm"] };
  }
  // T119: openai-compatible đọc được ảnh bảng nên dùng luôn cho phiếu (model theo LAB_OPENAI_COMPAT_MODEL)
  if (rawOcrProvider === "openai-compatible") {
    return { ok: true, providerName: "openai-compatible", adapter: LAB_ADAPTERS["openai-compatible"] };
  }
  if (rawOcrProvider === "gemini") {
    return { ok: true, providerName: "gemini", adapter: LAB_ADAPTERS.gemini };
  }
  return { ok: false, status: 503, error: "Cấu hình nhà cung cấp đọc phiếu xét nghiệm không hợp lệ." };
}

// Kiểm tra quyền bác sĩ theo ca khám, chốt che thông tin, xác thực ảnh/PDF (cả Demo lẫn Live) và trích xuất bảng chỉ số
export async function readLabSheet({
  user,
  caseId,
  file,
  redactedConfirmed,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const authError = checkOcrDoctorAuth(user, "đọc phiếu xét nghiệm");
  if (authError) return authError;
  if (typeof caseId !== "string" || !caseId.trim()) return failLab(400, "Mã ca khám không hợp lệ.");

  // Kiểm tra quyền xem ca khám bắt buộc qua hàm dùng chung getCaseForUser -> canViewCase
  const caseCheck = getCaseForUser(user, caseId.trim());
  if (caseCheck.status !== 200) return { status: caseCheck.status, body: caseCheck.body };

  // Bắt buộc xác nhận phiếu đã che họ tên và SĐT ở cả Demo lẫn Live
  if (redactedConfirmed !== "true") {
    return failLab(400, "Vui lòng xác nhận phiếu đã được che họ tên và số điện thoại trước khi gửi.");
  }

  const safeEnv = env ?? {};
  const providerCheck = resolveLabProvider(safeEnv);
  if (!providerCheck.ok) return failLab(providerCheck.status, providerCheck.error);

  if (!file || typeof file !== "object" || typeof file.arrayBuffer !== "function") {
    return failLab(400, "Vui lòng chọn tệp phiếu xét nghiệm hợp lệ.");
  }

  // Kiểm tra siêu dữ liệu trước khi gọi arrayBuffer() để tránh cấp phát RAM cho tệp vượt 5MB
  if (typeof file.size === "number") {
    const metaCheck = validateLabFileMeta({ size: file.size, type: file.type });
    if (!metaCheck.ok) return failLab(metaCheck.status, metaCheck.error);
  }

  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return failLab(400, "Không thể đọc dữ liệu tệp phiếu xét nghiệm tải lên.");
  }

  // Xác thực magic bytes thật của ảnh/PDF chạy ở cả Demo lẫn Live
  const fileCheck = validateLabFile({ bytes, declaredMime: file.type });
  if (!fileCheck.ok) return failLab(fileCheck.status, fileCheck.error);
  // fpt-llm chỉ đọc ảnh: chặn PDF trước cả Demo để Demo giống Live
  if (fileCheck.mime === "application/pdf" && ["fpt-llm", "openai-compatible"].includes(providerCheck.providerName)) {
    const who = providerCheck.providerName === "fpt-llm" ? "Dịch vụ FPT" : "Nhà cung cấp AI này";
    return failLab(400, `${who} chưa đọc được PDF. Vui lòng chụp ảnh (PNG/JPG/WebP) rồi gửi lại.`);
  }

  const isDemoMode = String(safeEnv.DEMO_MODE ?? "").trim().toLowerCase() === "true";
  if (isDemoMode) {
    const sampleLabs = caseCheck.body.case?.sampleSources?.labs ?? [];
    const strippedSamples = sampleLabs.map((item) => ({
      name: item?.name ?? "",
      value: item?.value ?? "",
      unit: item?.unit ?? "",
      reference: item?.reference ?? "",
    }));
    return {
      status: 200,
      body: { mode: "demo", provider: providerCheck.providerName, items: attachComputedLabFlags(strippedSamples), durationMs: 0 },
    };
  }

  const startMs = Date.now();
  const adapterOptions = {
    bytes,
    mimeType: fileCheck.mime,
    env: safeEnv,
    fetchImpl,
    prompt: LAB_OCR_PROMPT,
    maxTokens: LAB_MAX_TOKENS,
    timeoutMs: LAB_TIMEOUT_MS,
  };
  if (providerCheck.providerName === "gemini") adapterOptions.responseMimeType = "application/json";

  const result = await providerCheck.adapter(adapterOptions);
  if (!result.ok) {
    // Lỗi 400 không có mã lý do là adapter tự từ chối tệp (vd FPT chưa đọc PDF): giữ nguyên câu hướng dẫn
    if (result.status === 400 && !result.reason) return failLab(400, result.error);
    if (result.status === 503) return failLab(503, "Chưa cấu hình đầy đủ dịch vụ đọc phiếu xét nghiệm trên máy chủ.");
    return failLab(
      result.status || 502,
      describeUpstreamError("Dịch vụ đọc phiếu xét nghiệm", result.reason)
    );
  }

  // AI bị cắt giữa chừng thì bảng thiếu chỉ số: báo lỗi thay vì đưa bảng thiếu cho bác sĩ
  if (result.truncated) {
    return failLab(502, describeUpstreamError("Dịch vụ đọc phiếu xét nghiệm", "too_long"));
  }

  const parsedItems = parseAiLabJson(result.text);
  if (parsedItems.length === 0) {
    return failLab(422, "Không trích xuất được chỉ số xét nghiệm nào từ tệp đã chọn. Vui lòng kiểm tra lại ảnh hoặc PDF.");
  }

  return {
    status: 200,
    body: {
      mode: "live",
      provider: providerCheck.providerName,
      items: attachComputedLabFlags(parsedItems),
      durationMs: Date.now() - startMs,
    },
  };
}
