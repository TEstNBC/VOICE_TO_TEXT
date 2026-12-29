// Kiểm tra header CSRF/JSON, đọc stream JSON giới hạn <= 128KB và chuẩn hóa 4 nguồn dữ liệu gộp hồ sơ.
// Xuất validateMergeRequestHeaders, readBoundedJsonBody và normalizeMergeSourcesPayload.

import { attachComputedLabFlags } from "../labs/lab-service.js";
import { normalizeKeptSymptomsPayload } from "../symptoms/symptom-selection.js";
import { MERGE_MAX_BODY_BYTES, MERGE_MAX_LAB_ITEMS, MERGE_MAX_TEXT_FIELD_LEN, MERGE_SOURCE_KEYS } from "./constants.js";

const CONTROL_CHARS_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const MERGE_MAX_LAB_FIELD_LEN = 160;

// Tạo kết quả lỗi thống nhất gồm status, error và body để route và service dùng chung
function failMergeRequest(status, error) {
  return { ok: false, status, error, body: { error } };
}

// Tách host (chữ thường) từ chuỗi URL hợp lệ, trả chuỗi rỗng nếu sai cú pháp
function extractHostFromUrl(rawUrl) {
  try { return new URL(rawUrl).host.toLowerCase(); } catch { return ""; }
}

// Kiểm tra CSRF chặt, Content-Type application/json và Content-Length <= 128KB trước khi đọc body
// multipartMaxBytes chỉ được route nào nhận thêm tệp truyền vào; kiểm CSRF dùng chung cho cả hai định dạng
export function validateMergeRequestHeaders(request, { multipartMaxBytes } = {}) {
  const headers = request?.headers;
  const rawSecFetchSite = headers?.get?.("sec-fetch-site");
  if (rawSecFetchSite !== null && rawSecFetchSite !== undefined) {
    const secFetchSite = rawSecFetchSite.trim().toLowerCase();
    if (secFetchSite !== "same-origin" && secFetchSite !== "none") {
      return failMergeRequest(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
    }
  }

  const origin = headers?.get?.("origin");
  // Fail-closed: vắng cả Sec-Fetch-Site lẫn Origin thì không xác định được nguồn -> từ chối
  if ((rawSecFetchSite === null || rawSecFetchSite === undefined) && (origin === null || origin === undefined)) {
    return failMergeRequest(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
  }
  if (origin !== null && origin !== undefined) {
    const originHost = extractHostFromUrl(origin);
    const forwardedHost = headers?.get?.("x-forwarded-host")?.split(",")[0]?.trim();
    const rawHost = forwardedHost || headers?.get?.("host")?.trim() || "";
    const targetHost = (rawHost || extractHostFromUrl(request?.url)).toLowerCase();
    if (!originHost || !targetHost || originHost !== targetHost) {
      return failMergeRequest(403, "Yêu cầu bị từ chối do khác nguồn (CSRF).");
    }
  }

  const contentType = headers?.get?.("content-type")?.toLowerCase() ?? "";
  const isMultipart = Boolean(multipartMaxBytes) && contentType.startsWith("multipart/form-data");
  if (!isMultipart && !contentType.includes("application/json")) {
    return failMergeRequest(400, "Yêu cầu phải gửi ở định dạng application/json.");
  }

  const rawContentLength = headers?.get?.("content-length");
  if (rawContentLength !== null && rawContentLength !== undefined) {
    const trimmed = rawContentLength.trim();
    const contentLength = trimmed === "" ? NaN : Number(trimmed);
    if (!Number.isFinite(contentLength) || contentLength <= 0) {
      return failMergeRequest(400, "Dung lượng yêu cầu gộp hồ sơ không hợp lệ.");
    }
    if (contentLength > (isMultipart ? multipartMaxBytes : MERGE_MAX_BODY_BYTES)) {
      return failMergeRequest(400, isMultipart ? "Dữ liệu tải lên vượt quá dung lượng cho phép." : "Dữ liệu gộp hồ sơ vượt quá dung lượng cho phép (128KB).");
    }
  }

  return { ok: true };
}

// Đọc luồng JSON theo từng chunk và hủy ngay nếu vượt maxBytes (chống DoS chunked stream)
export async function readBoundedJsonBody(request, maxBytes = MERGE_MAX_BODY_BYTES) {
  if (!request?.body || typeof request.body.getReader !== "function") {
    return failMergeRequest(400, "Dữ liệu yêu cầu gộp hồ sơ không hợp lệ.");
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      if (chunk.byteLength === 0) continue;

      totalBytes += chunk.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return failMergeRequest(400, "Dữ liệu gộp hồ sơ vượt quá dung lượng cho phép (128KB).");
      }
      chunks.push(chunk);
    }
  } catch {
    await reader.cancel().catch(() => {});
    return failMergeRequest(400, "Không thể đọc dữ liệu yêu cầu gộp hồ sơ.");
  } finally {
    try { reader.releaseLock(); } catch { /* Bỏ qua nếu reader đã giải phóng */ }
  }

  if (totalBytes === 0) return failMergeRequest(400, "Dữ liệu gộp hồ sơ đang rỗng.");

  // Ghép đủ byte thô trước khi giải mã UTF-8 để không hỏng ký tự tiếng Việt 3 byte nằm giữa 2 chunk
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let parsed;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(combined);
    parsed = JSON.parse(text);
  } catch {
    return failMergeRequest(400, "Dữ liệu JSON gộp hồ sơ không hợp lệ.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return failMergeRequest(400, "Dữ liệu JSON gộp hồ sơ phải là một đối tượng.");
  }
  return { ok: true, body: parsed };
}

// Chuẩn hóa trường văn bản (bỏ ký tự điều khiển lạ trừ \n, \t và cắt giới hạn độ dài)
function normalizeTextField(value, fieldLabel) {
  if (value === undefined || value === null) return { ok: true, value: "" };
  if (typeof value !== "string") return failMergeRequest(400, `Trường ${fieldLabel} phải là chuỗi văn bản.`);
  const cleaned = value.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS_PATTERN, "").slice(0, MERGE_MAX_TEXT_FIELD_LEN);
  return { ok: true, value: cleaned };
}

// Làm sạch từng trường chuỗi của chỉ số xét nghiệm (xóa ký tự điều khiển, gom xuống dòng/tab về 1 dấu cách)
function cleanLabField(rawValue, allowNumber = false) {
  let str = "";
  if (typeof rawValue === "string") str = rawValue;
  else if (allowNumber && typeof rawValue === "number" && Number.isFinite(rawValue)) str = String(rawValue);
  else return "";
  return str.replace(CONTROL_CHARS_PATTERN, "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MERGE_MAX_LAB_FIELD_LEN);
}

// Chuẩn hóa một dòng xét nghiệm hợp lệ và bỏ hoàn toàn cờ do client gửi lên
function sanitizeRawLabItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const name = cleanLabField(item.name);
  const value = cleanLabField(item.value, true);
  if (!name || !value) return null;
  return { name, value, unit: cleanLabField(item.unit), reference: cleanLabField(item.reference) };
}

// Chuẩn hóa 4 nguồn dữ liệu đầu vào, tự tính lại cờ xét nghiệm ở server và xác định tập nguồn đang có dữ liệu
export function normalizeMergeSourcesPayload(rawBody) {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return failMergeRequest(400, "Dữ liệu gộp hồ sơ không hợp lệ.");
  }

  const speechCheck = normalizeTextField(rawBody.speechText, "lời trao đổi");
  if (!speechCheck.ok) return speechCheck;
  const handwritingCheck = normalizeTextField(rawBody.handwritingText, "ghi chú viết tay");
  if (!handwritingCheck.ok) return handwritingCheck;
  const doctorCheck = normalizeTextField(rawBody.doctorNote, "ghi chú bác sĩ");
  if (!doctorCheck.ok) return doctorCheck;
  const keptCheck = normalizeKeptSymptomsPayload(rawBody.keptSymptoms);
  if (!keptCheck.ok) return failMergeRequest(keptCheck.status, keptCheck.error);
  const keptSymptoms = keptCheck.value;

  const rawLabs = rawBody.labItems ?? [];
  if (!Array.isArray(rawLabs)) return failMergeRequest(400, "Danh sách chỉ số xét nghiệm không hợp lệ.");

  const cleanedLabs = [];
  for (const item of rawLabs) {
    const clean = sanitizeRawLabItem(item);
    if (clean && cleanedLabs.push(clean) >= MERGE_MAX_LAB_ITEMS) break;
  }
  const computedLabs = attachComputedLabFlags(cleanedLabs);

  const activeSources = new Set();
  if (Array.isArray(keptSymptoms) ? keptSymptoms.length > 0 : speechCheck.value.trim()) activeSources.add(MERGE_SOURCE_KEYS.SPEECH);
  if (handwritingCheck.value.trim()) activeSources.add(MERGE_SOURCE_KEYS.HANDWRITING);
  if (computedLabs.length > 0) activeSources.add(MERGE_SOURCE_KEYS.LAB);
  if (doctorCheck.value.trim()) activeSources.add(MERGE_SOURCE_KEYS.DOCTOR);

  if (activeSources.size === 0 && !(Array.isArray(keptSymptoms) && speechCheck.value.trim())) {
    return failMergeRequest(400, "Chưa có dữ liệu từ nguồn nào để gộp bản nháp.");
  }

  return {
    ok: true, speechText: speechCheck.value, handwritingText: handwritingCheck.value,
    computedLabs, doctorNote: doctorCheck.value, keptSymptoms, activeSources,
  };
}
