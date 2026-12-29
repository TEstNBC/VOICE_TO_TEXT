// Nghiệp vụ phân quyền ca khám, xác nhận che thông tin, kiểm tra ảnh và điều phối OCR ở server.
// Xuất checkOcrDoctorAuth, recognizeHandwriting và re-export validateOcrRequestHeaders, readBoundedMultipartFormData.

import { getCaseForUser } from "../cases.js";
import { OCR_MAX_TOKENS } from "./constants.js";
import {
  validateHandwritingFileMeta,
  validateHandwritingImage,
} from "./file-validator.js";
import { resolveOcrProvider } from "./providers/index.js";
export {
  readBoundedMultipartFormData,
  validateOcrRequestHeaders,
} from "./request-validator.js";

// Kiểm tra đối tượng user đã đăng nhập với mã id hợp lệ hay chưa
function hasValidUser(user) {
  return (
    Boolean(user) &&
    typeof user === "object" &&
    typeof user.id === "string" &&
    user.id.trim() !== ""
  );
}

// Kiểm tra đăng nhập và vai bác sĩ; trả về lỗi 401/403 nếu không đạt, null nếu hợp lệ
export function checkOcrDoctorAuth(user, featureLabel = "đọc chữ viết tay") {
  if (!hasValidUser(user)) {
    return { status: 401, body: { error: "Chưa đăng nhập." } };
  }

  if (user.role !== "doctor") {
    return {
      status: 403,
      body: {
        error: `Tài khoản này không có quyền sử dụng chức năng ${featureLabel}.`,
      },
    };
  }

  return null;
}

// Kiểm tra quyền bác sĩ theo ca khám, chốt che thông tin, xác thực ảnh (kể cả Demo) và gọi OCR
export async function recognizeHandwriting({
  user,
  caseId,
  file,
  redactedConfirmed,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const authError = checkOcrDoctorAuth(user);
  if (authError) {
    return authError;
  }

  if (typeof caseId !== "string" || !caseId.trim()) {
    return { status: 400, body: { error: "Mã ca khám không hợp lệ." } };
  }

  // Kiểm quyền xem ca khám bắt buộc qua hàm dùng chung getCaseForUser -> canViewCase
  const caseCheck = getCaseForUser(user, caseId.trim());
  if (caseCheck.status !== 200) {
    return { status: caseCheck.status, body: caseCheck.body };
  }

  // Bắt buộc bác sĩ xác nhận đã che họ tên và SĐT trước khi gửi (chạy trước cả Demo và Live)
  if (redactedConfirmed !== "true") {
    return {
      status: 400,
      body: {
        error:
          "Vui lòng xác nhận ảnh đã được che họ tên và số điện thoại trước khi gửi.",
      },
    };
  }

  const safeEnv = env ?? {};
  const providerCheck = resolveOcrProvider(safeEnv);
  if (!providerCheck.ok) {
    return {
      status: providerCheck.status,
      body: { error: providerCheck.error },
    };
  }

  if (
    !file ||
    typeof file !== "object" ||
    typeof file.arrayBuffer !== "function"
  ) {
    return {
      status: 400,
      body: { error: "Vui lòng chọn tệp ảnh ghi chú hợp lệ." },
    };
  }

  // Kiểm tra dung lượng trước khi đọc arrayBuffer để tránh cấp phát RAM cho tệp vượt quá 5MB
  if (typeof file.size === "number") {
    const metaCheck = validateHandwritingFileMeta({
      size: file.size,
      type: file.type,
    });
    if (!metaCheck.ok) {
      return { status: metaCheck.status, body: { error: metaCheck.error } };
    }
  }

  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return {
      status: 400,
      body: { error: "Không thể đọc dữ liệu tệp ảnh tải lên." },
    };
  }

  // Xác thực magic bytes bắt buộc chạy trước cả chế độ Demo
  const imgCheck = validateHandwritingImage({ bytes, declaredMime: file.type });
  if (!imgCheck.ok) {
    return { status: imgCheck.status, body: { error: imgCheck.error } };
  }

  // FPT.AI và fpt-llm chỉ đọc ảnh; PDF cần Claude hoặc Gemini (chặn trước cả Demo để Demo giống Live)
  if (imgCheck.mime === "application/pdf" && ["fpt", "fpt-llm", "openai-compatible"].includes(providerCheck.providerName)) {
    return {
      status: 400,
      body: { error: "Nhà cung cấp đọc chữ hiện tại chưa đọc được PDF. Vui lòng chụp ảnh (PNG/JPG/WebP) rồi gửi lại." },
    };
  }

  const isDemoMode =
    String(safeEnv.DEMO_MODE ?? "")
      .trim()
      .toLowerCase() === "true";

  if (isDemoMode) {
    return {
      status: 200,
      body: {
        mode: "demo",
        provider: providerCheck.providerName,
        text: caseCheck.body.case?.sampleSources?.handwriting ?? "",
        durationMs: 0,
      },
    };
  }

  const startMs = Date.now();
  const result = await providerCheck.adapter({
    bytes,
    mimeType: imgCheck.mime,
    env: safeEnv,
    fetchImpl,
    maxTokens: OCR_MAX_TOKENS,
  });

  if (!result.ok) {
    return { status: result.status, body: { error: result.error } };
  }

  return {
    status: 200,
    body: {
      mode: "live",
      provider: providerCheck.providerName,
      text: result.text,
      truncated: result.truncated === true,
      durationMs: Date.now() - startMs,
    },
  };
}
