// Bộ 5 agent giả (A1..A5) chạy hoàn toàn cục bộ để thử giao diện chuỗi agent không cần khóa Claude.
// Không gọi mạng, không kết nối DB, không ghi log nội dung khám.
// A5 vẫn dùng createA5Safety thật để lớp lọc code (PII/kê đơn) hoạt động đầy đủ, chỉ giả lớp gọi Claude.

import { AGENT_CONTRACTS } from "./contracts.js";
import { createA5Safety } from "./agent-a5-safety.js";
import { mapLabItemsForA2 } from "./agent-set.js";

const MAX_MOCK_POINTS = 20;
const A1_POINT_MAX = AGENT_CONTRACTS.A1.output.fields.points.items.max;
const A3_HANDWRITING_MAX = AGENT_CONTRACTS.A3.output.fields.handwritingText.max;
const A4_DRAFT_MAX = AGENT_CONTRACTS.A4.output.fields.draft.max;

const SPEECH_TAG = " [Nguồn: ghi âm]";
const HANDWRITING_TAG = " [Nguồn: viết tay]";

// Tách lời khám thành tối đa 20 ý ngắn, giữ nguyên chữ gốc để đạt hậu kiểm bám nguồn
function extractSpeechPoints(speechText) {
  if (typeof speechText !== "string" || !speechText.trim()) return [];

  const points = [];
  const rawLines = speechText.split(/\r?\n+/);

  for (const rawLine of rawLines) {
    const trimmedLine = rawLine.trim();
    if (!trimmedLine) continue;

    // Tách theo dấu kết thúc câu có khoảng trắng phía sau để không cắt số thập phân (vd 38.5)
    const segments = trimmedLine.split(/(?<=[.!?;])\s+/);
    for (const seg of segments) {
      const cleaned = seg.replace(/^[-*•]\s+/, "").trim();
      if (!cleaned) continue;

      points.push(cleaned.slice(0, A1_POINT_MAX).trim());
      if (points.length >= MAX_MOCK_POINTS) return points;
    }
  }

  return points;
}

// Đóng gói một dòng bullet theo đúng nhãn nguồn và không để vượt trần tổng độ dài bản nháp
function buildMockDraft(points, handwritingText) {
  const lines = [];
  let totalLength = 0;

  const pushBullet = (content, tag) => {
    const clean = content.trim();
    if (!clean) return;

    const prefix = "- ";
    const maxContentLen = A4_DRAFT_MAX - prefix.length - tag.length;
    const bounded = clean.length > maxContentLen ? clean.slice(0, maxContentLen).trim() : clean;
    if (!bounded) return;

    const line = `${prefix}${bounded}${tag}`;
    const addedLength = lines.length === 0 ? line.length : line.length + 1;
    if (totalLength + addedLength > A4_DRAFT_MAX) return;

    lines.push(line);
    totalLength += addedLength;
  };

  if (Array.isArray(points)) {
    for (const point of points) {
      if (typeof point !== "string") continue;
      const singleLine = point.replace(/\r?\n+/g, " ").replace(/^[-*•]\s+/, "").trim();
      pushBullet(singleLine, SPEECH_TAG);
    }
  }

  if (typeof handwritingText === "string" && handwritingText.trim()) {
    for (const rawLine of handwritingText.split(/\r?\n+/)) {
      const cleaned = rawLine
        .replace(/\[\?\]/g, "")
        .replace(/^[-*•]\s+/, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      pushBullet(cleaned, HANDWRITING_TAG);
    }
  }

  return lines.join("\n");
}

// Phản hồi giả theo đúng hình dạng Anthropic Messages API để lớp lọc code của A5 thật vẫn chạy
async function mockA5Fetch(_url, options = {}) {
  if (options?.signal?.aborted) {
    throw options.signal.reason ?? new Error("Aborted");
  }
  return {
    ok: true,
    status: 200,
    json: async () => ({
      stop_reason: "end_turn",
      content: [{ type: "text", text: "{\"passed\":true,\"issueCodes\":[]}" }],
    }),
  };
}

// Tạo bộ 5 agent giả { A1, A2, A3, A4, A5 } khớp AGENT_CONTRACTS cho orchestrator
// Ý đầu bản nháp giả: nhãn cố định để người dùng không nhầm với kết quả Claude thật (nguồn lấy theo nguồn đang bật)
export function buildMockNoticeBullet(source) {
  const label = typeof source === "string" && source.trim() ? source.trim() : "ghi âm";
  return `- [BẢN GIẢ LẬP, không phải kết quả của Claude] [Nguồn: ${label}]`;
}

export function createMockAgentSet({ payload = {} } = {}) {
  const labItems = mapLabItemsForA2(payload?.computedLabs);
  const handwritingText =
    typeof payload?.handwritingText === "string"
      ? payload.handwritingText.slice(0, A3_HANDWRITING_MAX)
      : "";

  return {
    A1: async (input) => ({
      points: extractSpeechPoints(input?.speechText),
    }),
    A2: async () => ({ labItems }),
    A3: async () => ({ handwritingText, uncertainCount: 0 }),
    A4: async (input) => ({
      draft: buildMockDraft(input?.points, input?.handwritingText),
    }),
    A5: createA5Safety({
      env: { ANTHROPIC_API_KEY: "mock" },
      fetchImpl: mockA5Fetch,
    }),
  };
}
