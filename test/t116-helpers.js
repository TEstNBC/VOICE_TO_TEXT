// Đồ dùng chung cho test T114/T116 (soạn nháp nhiều nhà cung cấp): fetch giả, kho giả, bản nháp mẫu. Không mạng, không DB, dữ liệu giả.
import { getCaseForUser } from "../lib/cases.js";
import { buildDraftSkeleton } from "../lib/claude-draft/draft-format.js";
import { bytesOf, makeDraftStore, makeTempStore } from "./mcp-helpers.js";

export const KEY = "khoa-gia-fpt-t114";
export const ENV = { DRAFT_PROVIDERS: "fpt-llm", FPT_LLM_API_KEY: KEY };
export const CA001 = getCaseForUser({ id: "user_bacsi1_demo", role: "doctor" }, "CA-001").body.case;
export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
export const PLACEHOLDER = "  [chưa có ý tóm tắt từ ghi âm/viết tay]";
export const FAR = new Date("2099-01-01T00:00:00Z");

// Bản nháp hợp lệ + các dòng thêm (mỗi dòng bắt đầu "- ")
export const draftWith = (...lines) => buildDraftSkeleton(CA001).replace(PLACEHOLDER, lines.join("\n"));
export const GOOD_LINE = "- Ho khan 3 ngày. [Nguồn: lời thoại]";

// Kho tạm giả: hạn dùng mốc 2099 để không phụ thuộc đồng hồ
export const row = (kind, seq, mime, bytes, userId = "user_bacsi1_demo", caseId = "CA-001") =>
  ({ userId, caseId, kind, seq, mime, bytes, expiresAt: FAR });
export const transcriptRow = (text = "Bệnh nhân ho khan 3 ngày") => row("loi_thoai", 0, "text/plain", bytesOf(text));
export const imageRow = (kind = "ghi_chu", seq = 0, mime = "image/png") => row(kind, seq, mime, PNG);
export const makeStores = (rows) => ({ tempStore: makeTempStore(rows), draftStore: makeDraftStore() });

// Fetch giả: content là chuỗi trả lời; hoặc status lỗi; ghi lại các lần gọi.
// shape: "openai" (mặc định) | "gemini" | "claude" — dạng thân phản hồi thành công của từng nhà
export function fakeFetch({ content = "", status = 200, throws = null, shape = "openai" } = {}) {
  const calls = [];
  const impl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    if (throws) throw throws;
    if (status !== 200) return { ok: false, status, json: async () => ({ error: "NOI-DUNG-LOI-GOC-CUA-FPT" }) };
    const bodies = {
      openai: { choices: [{ message: { content }, finish_reason: "stop" }] },
      gemini: { candidates: [{ content: { parts: [{ text: content }] }, finishReason: "STOP" }] },
      claude: { content: [{ type: "text", text: content }], stop_reason: "end_turn" },
    };
    return { ok: true, status, json: async () => bodies[shape] };
  };
  return { calls, impl };
}
export const jsonReply = (banNhap, extra = {}) =>
  JSON.stringify({ ban_nhap: banNhap, cho_chua_chac: [], canh_bao: [], ...extra });
