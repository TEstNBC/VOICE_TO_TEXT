// T116: soạn bản nháp HSBA bằng AI (thử thay Claude), dùng chung cho mọi nhà cung cấp. Phần an toàn giữ nguyên T114:
// quyền ca bằng hàm dùng chung, đọc nguồn kho tạm của chính bác sĩ, ghi qua ĐÚNG saveClaudeDraft (che PII, lọc dòng
// không an toàn, lưu tối đa 72 giờ). Nhà cung cấp chỉ lo gọi mạng. Không import tầng DB, không log, mọi lỗi là câu cố định.

import { saveClaudeDraft } from "../claude-draft/draft-service.js";
import { getCaseForUser } from "../cases.js";
import { describeUpstreamError } from "../ai/upstream-error.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
import { acquireDraftSlot } from "./draft-limits.js";
import { parseDraftReply } from "./draft-parse.js";
import { buildDraftNotice, buildDraftPrompt } from "./draft-prompt.js";
import { collectDraftSources } from "./draft-sources.js";
import { resolveDraftProvider } from "./index.js";

const MAX_LIST_ITEMS = 50;
const MAX_ITEM_LEN = 500;
const ERR_NO_SOURCE = "Ca này chưa có nguồn nào để soạn nháp (lời thoại hoặc ảnh PNG/JPG/WebP trong kho tạm).";
const ERR_BUSY = "Đang soạn nháp cho ca này hoặc bạn bấm quá nhanh, vui lòng đợi rồi thử lại.";
const ERR_UNAVAILABLE = "Chưa xử lý được bản nháp lúc này, vui lòng thử lại.";

const fail = (status, error) => ({ status, body: { error } });
// Cắt danh sách theo giới hạn của saveClaudeDraft để không bị từ chối cả bản nháp vì mục dài
const fitList = (list) => list.slice(0, MAX_LIST_ITEMS).map((item) => item.slice(0, MAX_ITEM_LEN));

export async function composeDraftWithProvider({
  user,
  caseId: rawCaseId,
  provider,
  tempStore,
  draftStore,
  env = process.env,
  fetchImpl = fetch,
  now = Date.now(),
}) {
  const authError = checkOcrDoctorAuth(user, "soạn nháp bằng AI");
  if (authError) return authError;
  // Danh sách cho phép: tên lạ/chưa bật 400, bật mà thiếu cấu hình 503
  const resolved = resolveDraftProvider(provider, env);
  if (!resolved.ok) return fail(resolved.status, resolved.error);
  const caseId = typeof rawCaseId === "string" ? rawCaseId.trim() : "";
  if (!caseId) return fail(400, "Mã ca khám không hợp lệ.");
  // Quyền "bác sĩ chỉ xem ca của mình": hàm dùng chung getCaseForUser
  const caseCheck = getCaseForUser(user, caseId);
  if (caseCheck.status !== 200) return caseCheck;

  const slot = acquireDraftSlot(user.id, caseId, now);
  if (!slot.ok) return fail(429, ERR_BUSY);
  try {
    const sources = await collectDraftSources({ user, caseId, store: tempStore });
    if (sources.status !== 200) return sources;
    if (!sources.transcript && sources.images.length === 0) return fail(400, ERR_NO_SOURCE);

    const prompt = buildDraftPrompt({
      caseRecord: caseCheck.body.case,
      caseId,
      transcript: sources.transcript,
      imageLabels: sources.images.map((image) => image.label),
    });
    const reply = await resolved.compose({ prompt, images: sources.images, env, fetchImpl });
    if (!reply.ok) {
      if (reply.status === 503) return fail(503, reply.error);
      return fail(502, describeUpstreamError(`Dịch vụ soạn nháp ${resolved.label}`, reply.reason));
    }
    const parsed = parseDraftReply(reply.text);
    if (!parsed) return fail(502, describeUpstreamError(`Dịch vụ soạn nháp ${resolved.label}`, "empty"));

    const saved = await saveClaudeDraft({
      user,
      caseId,
      banNhap: parsed.banNhap,
      choChuaChac: fitList(parsed.choChuaChac),
      canhBao: fitList([buildDraftNotice(resolved.label), ...sources.warnings, ...parsed.canhBao]),
      store: draftStore,
    });
    if (saved.status === 503) return fail(503, ERR_UNAVAILABLE);
    if (saved.status !== 200) return fail(502, `Dịch vụ soạn nháp ${resolved.label} trả về bản nháp không dùng được, vui lòng thử lại.`);
    const removedCount = saved.body.removed.reduce((sum, entry) => sum + (entry.count ?? 0), 0);
    return {
      status: 200,
      body: {
        ok: true,
        provider: resolved.name,
        label: resolved.label,
        removedCount,
        link: `/?ca=${encodeURIComponent(caseId)}&tab=claude`,
      },
    };
  } catch {
    return fail(503, ERR_UNAVAILABLE);
  } finally {
    slot.release();
  }
}
