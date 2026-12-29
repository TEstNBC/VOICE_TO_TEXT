// API soạn bản nháp HSBA bằng FPT (/api/nhap-fpt, T114): chỉ POST { caseId }. Toàn bộ xử lý ở lib/fpt-draft
// (CSRF, đăng nhập, vai bác sĩ, cờ FPT_DRAFT_ENABLED, quyền ca, giới hạn lượt); luôn Cache-Control: no-store.

import { getSessionUser } from "@/lib/session";
import { claudeDraftStore } from "@/lib/claude-draft/draft-queries";
import { handleFptDraftRequest } from "@/lib/fpt-draft/fpt-draft-request";
import { tempSourceStore } from "@/lib/temp-sources/temp-queries";

export async function POST(request) {
  return handleFptDraftRequest(request, {
    getUser: getSessionUser,
    tempStore: tempSourceStore,
    draftStore: claudeDraftStore,
    env: process.env,
  });
}
