// Phân loại lỗi từ AI ngoài (Gemini, Claude) thành mã lý do chuẩn và câu báo tiếng Việt cho bác sĩ.
// Chỉ so khớp các mã cố định trong thân lỗi JSON, tuyệt đối không trả thân lỗi gốc, khóa, URL hay tên model ra ngoài.

const OVERLOADED_STATUSES = new Set([500, 502, 503, 504, 529]);

// Đọc thân lỗi JSON trong try/catch để so khớp từ khóa cố định; đọc hỏng thì trả chuỗi rỗng để rơi về mã HTTP
async function readErrorBodyForMatch(response) {
  if (!response || typeof response.json !== "function") return "";
  try {
    const data = await response.json();
    if (data === null || data === undefined) return "";
    return typeof data === "string" ? data : JSON.stringify(data);
  } catch {
    return "";
  }
}

// Phân loại phản hồi HTTP lỗi từ AI ngoài thành mã lý do ngắn gọn
export async function classifyUpstreamResponse(response) {
  if (!response || typeof response !== "object") return "unknown";

  const status = typeof response.status === "number" ? response.status : 0;
  const bodyText = await readErrorBodyForMatch(response);

  // Xét FREE_TIER_VERIFICATION_REQUIRED trên 403 trước nhánh bad_key
  if (status === 403 && bodyText.includes("FREE_TIER_VERIFICATION_REQUIRED")) {
    return "billing";
  }

  if (status === 401 || status === 403) {
    return "bad_key";
  }

  if (status === 402) {
    return "billing";
  }

  if (status === 400) {
    if (bodyText.includes("API_KEY_INVALID")) return "bad_key";
    if (bodyText.includes("FAILED_PRECONDITION") || /credit balance/i.test(bodyText)) {
      return "billing";
    }
    return "bad_request";
  }

  if (status === 404) return "bad_model";
  if (status === 429) return "quota";
  if (OVERLOADED_STATUSES.has(status)) return "overloaded";
  if (status === 413 || status === 415) return "bad_request";

  return "unknown";
}

// Phân loại ngoại lệ khi gọi mạng tới AI ngoài: hết giờ chờ là timeout, còn lại là network
export function classifyUpstreamException(error) {
  const name = error?.name;
  if (name === "TimeoutError" || name === "AbortError") {
    return "timeout";
  }
  // AI trả 200 nhưng thân không phải JSON: không phải lỗi mạng
  if (name === "SyntaxError") return "unknown";
  return "network";
}

const REASON_MESSAGES = {
  bad_key: "khóa AI bị từ chối, nhờ quản trị kiểm tra khóa trên máy chủ.",
  billing: "tài khoản AI chưa dùng được (gói cước hoặc khu vực).",
  bad_model: "tên model AI không còn dùng được.",
  quota: "đã hết lượt dùng AI, thử lại sau.",
  overloaded: "dịch vụ AI đang quá tải, thử lại sau ít phút.",
  bad_request: "AI không nhận tệp hoặc nội dung này.",
  timeout: "AI trả lời quá lâu.",
  network: "máy chủ không kết nối được tới AI.",
  empty: "AI không trả về nội dung nào.",
  too_long: "nội dung quá dài vượt giới hạn xử lý một lần, vui lòng tách nhỏ từng trang và thử lại.",
};

// Trả câu thông báo tiếng Việt cho bác sĩ, luôn bắt đầu bằng tên dịch vụ
export function describeUpstreamError(serviceName, reason) {
  const label =
    typeof serviceName === "string" && serviceName.trim()
      ? serviceName.trim()
      : "Dịch vụ AI";
  const detail = typeof reason === "string" ? REASON_MESSAGES[reason] : undefined;
  if (!detail) {
    return `${label} tạm thời không phản hồi hợp lệ.`;
  }
  return `${label}: ${detail}`;
}
