// API soạn bản nháp HSBA bằng AI (/api/nhap-ai, T116): chỉ POST { caseId, provider }. Toàn bộ xử lý ở lib/draft-providers
// (CSRF, đăng nhập, vai bác sĩ, danh sách DRAFT_PROVIDERS, quyền ca, giới hạn lượt); luôn Cache-Control: no-store.

import { getSessionUser } from "@/lib/session";
import { claudeDraftStore } from "@/lib/claude-draft/draft-queries";
import { handleDraftRequest } from "@/lib/draft-providers/draft-request";
import { tempSourceStore } from "@/lib/temp-sources/temp-queries";

export async function POST(request) {
  return handleDraftRequest(request, {
    getUser: getSessionUser,
    tempStore: tempSourceStore,
    draftStore: claudeDraftStore,
    env: process.env,
  });
}
