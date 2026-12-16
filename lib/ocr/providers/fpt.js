// Adapter gọi FPT.AI Vision OCR để đọc chữ viết tay từ ảnh ghi chú ở server.
// Xuất recognizeWithFpt({ bytes, mimeType, env, fetchImpl }); chỉ chấp nhận URL https:// và ẩn thông tin định danh.

import { DEFAULT_FPT_OCR_URL, OCR_TIMEOUT_MS } from "../constants.js";
import { ocrUpstreamError, readProviderApiKey } from "./shared.js";

const IDENTIFYING_FIELDS = new Set([
  "name",
  "fullname",
  "id",
  "address",
  "home",
  "dob",
  "phone",
]);
const METADATA_FIELDS = new Set(["errorcode", "errormessage"]);

// Che chuỗi số định danh 10–12 chữ số (SĐT, CCCD) nếu vô tình xuất hiện trong kết quả OCR
function maskIdentifyingNumbers(text) {
  return text.replace(/(?<!\d)\d{10,12}(?!\d)/g, "[đã ẩn thông tin định danh]");
}

// Trích xuất chuỗi văn bản từ một phần tử kết quả FPT.AI, bỏ qua các trường định danh cá nhân
function extractTextFromEntry(entry) {
  if (typeof entry === "string") {
    return entry.trim();
  }
  if (!entry || typeof entry !== "object") {
    return "";
  }
  if (typeof entry.text === "string" && entry.text.trim()) {
    return entry.text.trim();
  }
  if (typeof entry.content === "string" && entry.content.trim()) {
    return entry.content.trim();
  }

  const lines = [];
  for (const [key, value] of Object.entries(entry)) {
    const normalizedKey = key.toLowerCase();
    if (
      IDENTIFYING_FIELDS.has(normalizedKey) ||
      METADATA_FIELDS.has(normalizedKey)
    ) {
      continue;
    }
    if (typeof value === "string" && value.trim()) {
      lines.push(value.trim());
    }
  }
  return lines.join("\n").trim();
}

// Trích xuất linh hoạt văn bản từ phản hồi JSON của FPT.AI
function extractFptText(payload) {
  if (!payload || typeof payload !== "object") {
    return "";
  }

  const source = payload.data !== undefined ? payload.data : payload;
  const rawText = Array.isArray(source)
    ? source.map(extractTextFromEntry).filter(Boolean).join("\n").trim()
    : extractTextFromEntry(source);

  return rawText ? maskIdentifyingNumbers(rawText).trim() : "";
}

// Gửi tệp ảnh qua FormData tới FPT.AI và chuẩn hóa văn bản đọc được
export async function recognizeWithFpt({
  bytes,
  mimeType,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const keyCheck = readProviderApiKey(env, "FPT_AI_API_KEY");
  if (!keyCheck.ok) {
    return keyCheck;
  }

  const rawUrl =
    typeof env?.FPT_AI_OCR_URL === "string" && env.FPT_AI_OCR_URL.trim()
      ? env.FPT_AI_OCR_URL.trim()
      : DEFAULT_FPT_OCR_URL;

  // Chỉ cho phép https:// thuộc tên miền FPT.AI và không chứa thông tin đăng nhập để khóa chặt SSRF
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return ocrUpstreamError();
  }
  const host = parsedUrl.hostname.toLowerCase();
  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.username ||
    parsedUrl.password ||
    (host !== "api.fpt.ai" && !host.endsWith(".fpt.ai"))
  ) {
    return ocrUpstreamError();
  }

  try {
    const form = new FormData();
    form.append(
      "image",
      new Blob([bytes], { type: mimeType }),
      "handwriting-note"
    );

    const response = await fetchImpl(parsedUrl.toString(), {
      method: "POST",
      headers: {
        "api-key": keyCheck.apiKey,
      },
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(OCR_TIMEOUT_MS),
    });

    if (!response || !response.ok) {
      return ocrUpstreamError();
    }

    const data = await response.json();
    if (
      data?.errorCode !== undefined &&
      data.errorCode !== 0 &&
      String(data.errorCode).trim() !== "0"
    ) {
      return ocrUpstreamError();
    }

    const text = extractFptText(data);
    if (!text) {
      return ocrUpstreamError();
    }

    return { ok: true, text };
  } catch {
    return ocrUpstreamError();
  }
}
