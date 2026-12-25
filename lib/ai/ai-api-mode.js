// Quản lý cờ bật/tắt gọi API AI ngoài (mặc định tắt để phù hợp chính sách không dùng API trả phí ngoài).
// Chỉ cho phép khi AI_API_ENABLED=true hoặc DEMO_MODE=true (Demo không gọi mạng); agent-runs có ngoại lệ chế độ giả cục bộ.

import { isAgentChainMock } from "../agents/agent-run-service.js";

export const AI_API_DISABLED_ERROR = "Website đang tắt chức năng gọi AI qua API.";

function isTrueFlag(value) {
  return String(value ?? "").trim().toLowerCase() === "true";
}

// Kiểm tra website có đang bật gọi route AI hay không (AI_API_ENABLED=true hoặc DEMO_MODE=true)
export function isAiApiEnabled(env = process.env) {
  const safeEnv = env ?? {};
  return isTrueFlag(safeEnv.AI_API_ENABLED) || isTrueFlag(safeEnv.DEMO_MODE);
}

// Hàm chặn dùng chung ở các route AI sau bước xác thực bác sĩ và trước khi đọc request.body
export function checkAiApiMode(env = process.env, { allowAgentMock = false } = {}) {
  const safeEnv = env ?? {};
  if (isAiApiEnabled(safeEnv)) return null;
  if (allowAgentMock && isAgentChainMock(safeEnv)) return null;
  return {
    status: 403,
    body: { error: AI_API_DISABLED_ERROR },
  };
}
