// Tập hợp 5 agent (A1..A5) dùng cho chuỗi xử lý thực tế phía server.
// A1, A4, A5 gọi Anthropic Claude thật; A2 và A3 là bộ chuyển tiếp giai đoạn 1 (không gọi mạng).
// Tuyệt đối không import kết nối DB hay ghi log nội dung khám.

import { AGENT_CONTRACTS } from "./contracts.js";
import { createA1Claude } from "./agent-a1-claude.js";
import { createA4Claude } from "./agent-a4-claude.js";
import { createA5Safety } from "./agent-a5-safety.js";

const A2_LABS_SHAPE = AGENT_CONTRACTS.A2.output.fields.labItems;
const A2_ITEM_FIELDS = A2_LABS_SHAPE.items.fields;
const A3_HANDWRITING_MAX = AGENT_CONTRACTS.A3.output.fields.handwritingText.max;

// Chuyển đổi danh sách xét nghiệm đã tính ở server về đúng hình dạng đầu ra của AGENT_CONTRACTS.A2
export function mapLabItemsForA2(computedLabs) {
  if (!Array.isArray(computedLabs)) return [];

  const result = [];
  for (const item of computedLabs) {
    if (!item || typeof item !== "object") continue;

    const mapped = {
      name: String(item.name ?? "").slice(0, A2_ITEM_FIELDS.name.max),
      value: String(item.value ?? "").slice(0, A2_ITEM_FIELDS.value.max),
    };
    if (typeof item.unit === "string" && item.unit) {
      mapped.unit = item.unit.slice(0, A2_ITEM_FIELDS.unit.max);
    }
    if (typeof item.reference === "string" && item.reference) {
      mapped.reference = item.reference.slice(0, A2_ITEM_FIELDS.reference.max);
    }

    result.push(mapped);
    if (result.length >= A2_LABS_SHAPE.max) break;
  }
  return result;
}

// Tạo đủ 5 hàm agent { A1, A2, A3, A4, A5 } để truyền vào orchestrator
export function createAgentSet({
  payload = {},
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const labItems = mapLabItemsForA2(payload?.computedLabs);
  const handwritingText =
    typeof payload?.handwritingText === "string"
      ? payload.handwritingText.slice(0, A3_HANDWRITING_MAX)
      : "";

  return {
    A1: createA1Claude({ env, fetchImpl }),
    // Bộ chuyển tiếp giai đoạn 1: giữ nguyên xét nghiệm và chữ viết tay đã chuẩn hóa ở server, không gọi mạng
    A2: async () => ({ labItems }),
    A3: async () => ({ handwritingText, uncertainCount: 0 }),
    A4: createA4Claude({ env, fetchImpl }),
    A5: createA5Safety({ env, fetchImpl }),
  };
}
