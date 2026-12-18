// Đọc lần lượt nhiều tệp ảnh/PDF của một ca ở trình duyệt: mỗi tệp một yêu cầu POST /api/doc-chu, chạy song song tối đa 2.
// Xuất readFilesWithOcr (gom kết quả theo thứ tự tệp) và joinOcrTexts (ghép văn bản, không đưa tên tệp vào nội dung).

import { OCR_CLIENT_CONCURRENCY } from "./constants.js";
import { MERGE_MAX_TEXT_FIELD_LEN } from "../merge/constants.js";

// Gửi một tệp lên server và chuẩn hóa kết quả thành { ok, text, truncated, mode, provider, error }
async function readOneFile({ caseId, file, fetchImpl, signal }) {
  const formData = new FormData();
  formData.append("caseId", caseId);
  formData.append("image", file);
  formData.append("redactedConfirmed", "true");
  try {
    const response = await fetchImpl("/api/doc-chu", { method: "POST", body: formData, signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: data?.error || "Không thể đọc tệp này lúc này." };
    }
    return {
      ok: true,
      text: typeof data?.text === "string" ? data.text : "",
      truncated: data?.truncated === true,
      mode: data?.mode === "demo" ? "demo" : "live",
      provider: typeof data?.provider === "string" ? data.provider : "",
    };
  } catch {
    if (signal?.aborted) return { ok: false, aborted: true, error: "" };
    return { ok: false, error: "Không kết nối được tới máy chủ." };
  }
}

// Đọc danh sách tệp với số yêu cầu đồng thời giới hạn; trả mảng kết quả cùng thứ tự với files
export async function readFilesWithOcr({
  caseId,
  files,
  fetchImpl = fetch,
  signal,
  concurrency = OCR_CLIENT_CONCURRENCY,
} = {}) {
  const results = new Array(files.length);
  let next = 0;
  async function worker() {
    while (next < files.length && !signal?.aborted) {
      const index = next;
      next += 1;
      results[index] = await readOneFile({ caseId, file: files[index], fetchImpl, signal });
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, files.length) }, () => worker())
  );
  return results;
}

// Ghép văn bản các tệp đọc được; nhiều tệp thì thêm tiêu đề "Tệp n" (không dùng tên tệp vì có thể chứa tên bệnh nhân)
export function joinOcrTexts(results) {
  const okItems = results
    .map((result, index) => ({ result, index }))
    .filter(({ result }) => result?.ok && result.text.trim());
  if (results.length <= 1) return okItems[0]?.result.text ?? "";
  return okItems
    .map(({ result, index }) => `=== Tệp ${index + 1} ===\n${result.text.trim()}`)
    .join("\n\n");
}

// Tóm tắt kết quả nhiều tệp: văn bản ghép, meta hiển thị và các cảnh báo (tệp lỗi, tệp bị cắt)
export function summarizeOcrResults(results) {
  const okResults = results.filter((result) => result?.ok);
  const warnings = results
    .map((result, index) => (result?.ok ? null : `Tệp ${index + 1}: ${result?.error || "không đọc được"}`))
    .filter(Boolean);
  if (okResults.length === 0) {
    return { okCount: 0, text: "", meta: null, warnings };
  }
  // Chế độ Demo trả cùng một văn bản mẫu cho mọi tệp nên chỉ lấy một bản
  const isDemo = okResults.every((result) => result.mode === "demo");
  if (okResults.some((result) => result.truncated)) {
    warnings.push("Có tệp bị cắt vì quá nhiều chữ, hãy chụp tách thành nhiều ảnh nhỏ rồi đọc lại.");
  }
  const text = isDemo ? okResults[0].text : joinOcrTexts(results);
  if (text.length > MERGE_MAX_TEXT_FIELD_LEN) {
    warnings.push("Văn bản dài hơn giới hạn gộp hồ sơ, phần cuối sẽ bị cắt khi gộp; hãy rút bớt hoặc bỏ tệp không cần.");
  }
  return {
    okCount: okResults.length,
    text,
    meta: { mode: isDemo ? "demo" : "live", provider: okResults[0].provider },
    warnings,
  };
}

// Câu thông báo ngắn sau khi đọc xong, tùy có cảnh báo và chế độ Demo
export function buildOcrNotice({ warnings, meta }) {
  if (warnings.length > 0) return "Mới đọc được một phần, hãy rà soát kỹ.";
  return meta.mode === "demo"
    ? "Đã đọc chữ viết tay mẫu (Chế độ Demo)."
    : "Đã trích xuất chữ viết tay để bác sĩ rà soát.";
}
