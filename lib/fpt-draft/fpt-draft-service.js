// T114: soạn bản nháp HSBA bằng FPT (thử thay Claude). Kiểm cờ + quyền ca bằng hàm dùng chung, đọc nguồn kho tạm
// của chính bác sĩ, gọi FPT, rồi ghi qua ĐÚNG saveClaudeDraft (che PII, lọc dòng không an toàn, lưu tối đa 72 giờ).
// Không import tầng DB (store truyền vào), không log, mọi lỗi trả câu cố định, không lặp nội dung khám hay phản hồi FPT.

import { saveClaudeDraft } from "../claude-draft/draft-service.js";
import { getCaseForUser } from "../cases.js";
import { describeUpstreamError } from "../ai/upstream-error.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { buildFptDraftPrompt, FPT_DRAFT_NOTICE } from "./draft-prompt.js";
import { parseFptDraftReply } from "./draft-parse.js";
import { chatWithFpt, readFptChatConfig } from "./fpt-chat.js";
import { acquireFptDraftSlot } from "./fpt-draft-limits.js";
import { FPT_DRAFT_DISABLED_ERROR, isFptDraftEnabled } from "./fpt-draft-mode.js";
import { collectFptSources } from "./fpt-draft-sources.js";

const SERVICE_NAME = "Dịch vụ soạn nháp FPT";
const MAX_LIST_ITEMS = 50;
const MAX_ITEM_LEN = 500;
const ERR_NO_SOURCE = "Ca này chưa có nguồn nào để soạn nháp (lời thoại hoặc ảnh PNG/JPG/WebP trong kho tạm).";
const ERR_BUSY = "Đang soạn nháp cho ca này hoặc bạn bấm quá nhanh, vui lòng đợi rồi thử lại.";
const ERR_BAD_DRAFT = "Dịch vụ soạn nháp FPT trả về bản nháp không dùng được, vui lòng thử lại.";
const ERR_UNAVAILABLE = "Chưa xử lý được bản nháp từ FPT lúc này, vui lòng thử lại.";

const fail = (status, error) => ({ status, body: { error } });
// Cắt danh sách theo giới hạn của saveClaudeDraft để không bị từ chối cả bản nháp vì mục dài
const fitList = (list) => list.slice(0, MAX_LIST_ITEMS).map((item) => item.slice(0, MAX_ITEM_LEN));

export async function composeDraftWithFpt({
  user,
  caseId: rawCaseId,
  tempStore,
  draftStore,
  env = process.env,
  fetchImpl = fetch,
  now = Date.now(),
}) {
  if (!isFptDraftEnabled(env)) return fail(403, FPT_DRAFT_DISABLED_ERROR);
  const authError = checkOcrDoctorAuth(user, "soạn nháp bằng FPT");
  if (authError) return authError;
  const caseId = typeof rawCaseId === "string" ? rawCaseId.trim() : "";
  if (!caseId) return fail(400, "Mã ca khám không hợp lệ.");
  // Quyền "bác sĩ chỉ xem ca của mình": hàm dùng chung getCaseForUser
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) return caseCheck;
  const config = readFptChatConfig(env);
  if (!config.ok) return fail(config.status, config.error);

  const slot = acquireFptDraftSlot(user.id, caseId, now);
  if (!slot.ok) return fail(429, ERR_BUSY);
  try {
    const sources = await collectFptSources({ user, caseId, store: tempStore });
    if (sources.status !== 200) return sources;
    if (!sources.transcript && sources.images.length === 0) return fail(400, ERR_NO_SOURCE);

    const prompt = buildFptDraftPrompt({
      caseRecord: caseCheck.body.case,
      caseId,
      transcript: sources.transcript,
      imageLabels: sources.images.map((image) => image.label),
    });
    const reply = await chatWithFpt({ prompt, images: sources.images, env, fetchImpl });
    if (!reply.ok) {
      return reply.status === 503 ? fail(503, reply.error) : fail(502, describeUpstreamError(SERVICE_NAME, reply.reason));
    }
    const parsed = parseFptDraftReply(reply.text);
    if (!parsed) return fail(502, describeUpstreamError(SERVICE_NAME, "empty"));

    const saved = await saveClaudeDraft({
      user,
      caseId,
      banNhap: parsed.banNhap,
      choChuaChac: fitList(parsed.choChuaChac),
      canhBao: fitList([FPT_DRAFT_NOTICE, ...sources.warnings, ...parsed.canhBao]),
      store: draftStore,
    });
    if (saved.status === 503) return fail(503, ERR_UNAVAILABLE);
    if (saved.status !== 200) return fail(502, ERR_BAD_DRAFT);
    const removedCount = saved.body.removed.reduce((sum, entry) => sum + (entry.count ?? 0), 0);
    return {
      status: 200,
      body: { ok: true, removedCount, link: `/?ca=${encodeURIComponent(caseId)}&tab=claude` },
    };
  } catch {
    return fail(503, ERR_UNAVAILABLE);
  } finally {
    slot.release();
  }
}
