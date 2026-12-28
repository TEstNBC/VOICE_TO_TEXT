// Chốt chặn dùng chung cho MỌI công cụ MCP: vai doctor -> scope -> giới hạn 60 lần/10 phút -> mã ca + quyền xem ca
// (getCaseForUser/canViewCase) -> chạy công cụ -> luôn ghi nhật ký metadata (mcp_call) trong finally.
// Thông điệp lỗi là câu cố định, không bao giờ lặp lại đầu vào, nội dung khám hay lỗi gốc.

import { getCaseForUser } from "../cases.js";
import { checkMcpRateLimit } from "./rate-limit.js";

// Mã ca hợp lệ dạng CA-001; chỉ chuỗi khớp mẫu này mới được ghi vào cột case_ref
export const CASE_ID_RE = /^CA-\d{3,6}$/;

export const MSG = {
  notDoctor: "Tài khoản này không dùng được connector. Chỉ bác sĩ mới dùng được.",
  scope: "Kết nối chưa được cấp quyền cho công cụ này. Hãy kết nối lại và cho phép đủ quyền.",
  rate: "Đã gọi quá 60 lần trong 10 phút. Hãy chờ ít phút rồi thử lại.",
  caseId: "Mã ca không hợp lệ. Hãy dùng dạng CA-001.",
  caseDenied: "Không tìm thấy ca này trong danh sách ca của bạn.",
  failed: "Chưa xử lý được yêu cầu lúc này, vui lòng thử lại.",
};

// Các trạng thái kết quả do công cụ tự trả (missing = thiếu nguồn, không phải lỗi hệ thống)
const TOOL_STATUSES = new Set(["ok", "missing", "invalid", "error"]);
const ERROR_STATUSES = new Set(["invalid", "error", "forbidden", "not_found", "not_doctor", "rate_limited"]);

// Dựng kết quả chỉ có 1 khối văn bản
export function textResult(text) {
  return [{ type: "text", text }];
}

function isDoctor(user) {
  return (
    Boolean(user) &&
    typeof user === "object" &&
    typeof user.id === "string" &&
    user.id.trim() !== "" &&
    user.role === "doctor"
  );
}

// Kiểm mã ca: trả { caseId } hoặc { status, text } khi bị từ chối
function checkCase(user, rawCaseId, caseArg) {
  if (caseArg === "none") return { caseId: "" };
  const hasValue = typeof rawCaseId === "string" && rawCaseId.trim() !== "";
  if (!hasValue && caseArg === "optional") return { caseId: "" };
  const caseId = hasValue ? rawCaseId.trim().toUpperCase() : "";
  if (!CASE_ID_RE.test(caseId)) return { status: "invalid", text: MSG.caseId };
  // Quyền "bác sĩ chỉ xem ca của mình" luôn đi qua hàm dùng chung getCaseForUser -> canViewCase
  const found = getCaseForUser(user, caseId);
  if (found.status === 200) return { caseId, caseRecord: found.body.case };
  return { status: found.status === 404 ? "not_found" : "forbidden", caseRef: caseId, text: MSG.caseDenied };
}

// Ghi nhật ký an toàn: chỉ các khoá metadata cố định, lỗi ghi bị nuốt để không làm hỏng câu trả lời
async function safeLog(logCall, entry) {
  if (typeof logCall !== "function") return;
  try {
    await logCall(entry);
  } catch {
    // Bỏ qua có chủ ý: mất 1 dòng nhật ký không được làm lộ lỗi hay chặn bác sĩ
  }
}

// Chạy một công cụ qua đủ các lớp chặn. spec = { name, scope, caseArg: "none" | "optional" | "required" }
export async function runTool({ spec, args = {}, user, scopes = [], deps = {} }, execute) {
  const now = typeof deps.now === "function" ? deps.now : Date.now;
  const checkRate = typeof deps.checkRate === "function" ? deps.checkRate : checkMcpRateLimit;
  const startedMs = now();
  let status = "error";
  let caseRef = "";
  let content = textResult(MSG.failed);

  try {
    if (!isDoctor(user)) {
      status = "not_doctor";
      content = textResult(MSG.notDoctor);
    } else if (!Array.isArray(scopes) || !scopes.includes(spec.scope)) {
      status = "forbidden";
      content = textResult(MSG.scope);
    } else if (!checkRate(user.id, startedMs).ok) {
      status = "rate_limited";
      content = textResult(MSG.rate);
    } else {
      const checked = checkCase(user, args?.ma_ca, spec.caseArg ?? "none");
      caseRef = checked.caseId || checked.caseRef || "";
      if (checked.status) {
        status = checked.status;
        content = textResult(checked.text);
      } else {
        const out = await execute({ user, caseId: checked.caseId, caseRecord: checked.caseRecord ?? null, args });
        const outStatus = TOOL_STATUSES.has(out?.status) ? out.status : "error";
        const outContent = Array.isArray(out?.content) && out.content.length > 0 ? out.content : null;
        status = outContent ? outStatus : "error";
        content = outContent ?? textResult(MSG.failed);
      }
    }
  } catch {
    status = "error";
    content = textResult(MSG.failed);
  } finally {
    await safeLog(deps.logCall, {
      userId: typeof user?.id === "string" ? user.id : "",
      tool: spec.name,
      caseRef,
      status,
      durationMs: Math.max(0, Math.round(now() - startedMs)),
    });
  }

  return ERROR_STATUSES.has(status) ? { content, isError: true } : { content };
}
