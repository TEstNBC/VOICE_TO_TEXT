// API chạy chuỗi agent thử nghiệm A1 -> (A2, A3) -> A4 -> A5 và trả kết quả cùng hình dạng /api/gop-ho-so.
// Kiểm tra cờ AGENT_CHAIN_ENABLED đầu tiên (trước cả header/CSRF), sau đó chặn CSRF, xác thực bác sĩ,
// đọc JSON <= 128KB hoặc multipart <= 11MB (kèm ảnh để đối chiếu, không lưu).

import { NextResponse } from "next/server";
import { checkAiApiMode } from "@/lib/ai/ai-api-mode";
import { getSessionUser } from "@/lib/session";
import { checkOcrDoctorAuth } from "@/lib/ocr/ocr-service";
import {
  readBoundedJsonBody,
  validateMergeRequestHeaders,
} from "@/lib/merge/request-validator";
import {
  isAgentChainEnabled,
  runAgentChainForUser,
} from "@/lib/agents/agent-run-service";
import { buildAgentRunRows, saveAgentRun } from "@/lib/agents/run-recorder";
import { tryAcquireRun } from "@/lib/agents/run-limit";
import {
  AGENT_RUN_MAX_MULTIPART_BYTES,
  readAgentRunForm,
} from "@/lib/agents/agent-run-form";
import { db } from "@/lib/db";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

// Trả về JSON kèm header Cache-Control: no-store cho mọi phản hồi
function jsonNoStore(body, status) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

// Ghi metadata vận hành (không chứa nội dung khám) vào bảng agent_run / agent_step
async function persistAgentRunMetadata({ userId, caseRef, result, startedAt, finishedAt }) {
  const rows = buildAgentRunRows({ userId, caseRef, result, startedAt, finishedAt });
  await saveAgentRun(db, rows);
}

// Xử lý POST /api/agent-runs: cờ bật -> header/CSRF -> xác thực -> đọc JSON/multipart -> khóa 1 lượt/bác sĩ -> chạy chuỗi agent
export async function POST(request) {
  try {
  // Kiểm tra cờ bật đầu tiên để route coi như không tồn tại (404) khi đang tắt
  if (!isAgentChainEnabled(process.env)) {
    return jsonNoStore({ error: "Không tìm thấy." }, 404);
  }

  const headerCheck = validateMergeRequestHeaders(request, {
    multipartMaxBytes: AGENT_RUN_MAX_MULTIPART_BYTES,
  });
  if (!headerCheck.ok) {
    return jsonNoStore(headerCheck.body, headerCheck.status);
  }

  // Xác thực đăng nhập và vai bác sĩ trước khi chạm vào request.body
  const user = await getSessionUser(request.headers);
  const authError = checkOcrDoctorAuth(user, "chạy chuỗi agent");
  if (authError) {
    return jsonNoStore(authError.body, authError.status);
  }

  const apiModeError = checkAiApiMode(process.env, { allowAgentMock: true });
  if (apiModeError) {
    return jsonNoStore(apiModeError.body, apiModeError.status);
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  const bodyCheck = contentType.startsWith("multipart/form-data")
    ? await readAgentRunForm(request)
    : await readBoundedJsonBody(request);
  if (!bodyCheck.ok) {
    return jsonNoStore(bodyCheck.body, bodyCheck.status);
  }

  // Mỗi bác sĩ chỉ được 1 lượt chuỗi agent đang chạy (mỗi lượt tốn tiền gọi model)
  const release = tryAcquireRun(user.id, Date.now());
  if (!release) {
    return jsonNoStore(
      { error: "Đang có một lượt chạy chuỗi agent, hãy đợi xong.", code: "AGENT_BUSY" },
      429
    );
  }

  try {
    const result = await runAgentChainForUser({
      user,
      body: bodyCheck.body,
      files: bodyCheck.files,
      recordRun: persistAgentRunMetadata,
    });

    return jsonNoStore(result.body, result.status);
  } finally {
    // Luôn nhả khóa kể cả khi chuỗi agent ném lỗi
    release();
  }
  } catch {
    // Lỗi bất ngờ: trả câu cố định, không lộ lỗi gốc và vẫn no-store
    return jsonNoStore({ error: "Không chạy được chuỗi agent lúc này, vui lòng thử lại." }, 503);
  }
}
