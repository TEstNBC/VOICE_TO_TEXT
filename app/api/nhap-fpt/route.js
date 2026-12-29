// Đường tương thích /api/nhap-fpt (T114, giữ ở T116): tương đương /api/nhap-ai với provider cố định "fpt-llm"
// (cần fpt-llm được bật và cấu hình). Chỉ POST { caseId }; trường `provider` trong body bị bỏ qua.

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
    fixedProvider: "fpt-llm",
  });
}
