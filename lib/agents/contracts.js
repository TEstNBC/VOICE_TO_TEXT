// Hợp đồng dữ liệu vào/ra cho từng agent (A1..A5) trong chuỗi xử lý phía server.
// Chỉ mô tả hình dạng dữ liệu, giới hạn độ dài, token và timeout. Không gọi model, không lưu dữ liệu.
// Lỗi kiểm tra chỉ nêu đường dẫn trường (ví dụ "fields.glucose"), không in giá trị để tránh lộ nội dung khám.

export const AGENT_IDS = ["A1", "A2", "A3", "A4", "A5"];

// Ngân sách tổng cho một lần chạy chuỗi. Orchestrator phải áp dụng trần này, vì tổng timeout từng bước có thể vượt 60 giây khi chạy tuần tự
export const GLOBAL_RUN_BUDGET_MS = 60000;

// Trần độ dài chung cho một đoạn văn bản do bác sĩ hoặc agent tạo ra
const TEXT_MAX = 12000;

// Hợp đồng từng agent: token ra tối đa, timeout (ms), hình dạng input và output
export const AGENT_CONTRACTS = {
  A1: {
    name: "Làm sạch lời khám",
    maxOutputTokens: 2048,
    timeoutMs: 15000,
    input: { type: "object", fields: { caseRef: { type: "string", max: 64 }, speechText: { type: "string", max: TEXT_MAX } } },
    output: { type: "object", fields: { points: { type: "array", max: 100, items: { type: "string", max: 500 } } } },
  },
  A2: {
    name: "Đọc phiếu xét nghiệm",
    maxOutputTokens: 8192,
    timeoutMs: 30000,
    input: { type: "object", fields: { caseRef: { type: "string", max: 64 }, labText: { type: "string", max: TEXT_MAX } } },
    output: {
      type: "object",
      fields: {
        labItems: {
          type: "array",
          max: 100,
          items: {
            type: "object",
            fields: {
              name: { type: "string", max: 160 },
              value: { type: "string", max: 40 },
              unit: { type: "string", max: 40, optional: true },
              reference: { type: "string", max: 80, optional: true },
            },
          },
        },
      },
    },
  },
  A3: {
    name: "Đọc chữ viết tay",
    maxOutputTokens: 8192,
    timeoutMs: 30000,
    input: { type: "object", fields: { caseRef: { type: "string", max: 64 }, imageRef: { type: "string", max: 64 } } },
    output: { type: "object", fields: { handwritingText: { type: "string", max: TEXT_MAX }, uncertainCount: { type: "number" } } },
  },
  A4: {
    name: "Gộp bản nháp",
    maxOutputTokens: 4096,
    timeoutMs: 20000,
    input: {
      type: "object",
      fields: {
        caseRef: { type: "string", max: 64 },
        points: { type: "array", max: 100, items: { type: "string", max: 500 } },
        labItems: { type: "array", max: 100, items: { type: "object", fields: { name: { type: "string", max: 160 }, value: { type: "string", max: 40 } } } },
        handwritingText: { type: "string", max: TEXT_MAX },
      },
    },
    output: { type: "object", fields: { draft: { type: "string", max: TEXT_MAX } } },
  },
  A5: {
    name: "Soát an toàn",
    maxOutputTokens: 1024,
    timeoutMs: 10000,
    input: { type: "object", fields: { caseRef: { type: "string", max: 64 }, draft: { type: "string", max: TEXT_MAX } } },
    output: { type: "object", fields: { passed: { type: "boolean" }, issueCodes: { type: "array", max: 20, items: { type: "string", max: 40 } } } },
  },
};

// Kiểm tra một giá trị theo hình dạng; trả về null nếu hợp lệ, hoặc chuỗi mô tả đường dẫn lỗi (không kèm giá trị)
function checkShape(value, shape, path) {
  if (shape.type === "string") {
    if (typeof value !== "string") return `${path}: phải là chuỗi`;
    if (shape.max !== undefined && value.length > shape.max) return `${path}: vượt ${shape.max} ký tự`;
    return null;
  }
  if (shape.type === "number") {
    return typeof value === "number" && Number.isFinite(value) ? null : `${path}: phải là số hữu hạn`;
  }
  if (shape.type === "boolean") {
    return typeof value === "boolean" ? null : `${path}: phải là true/false`;
  }
  if (shape.type === "array") {
    if (!Array.isArray(value)) return `${path}: phải là danh sách`;
    if (shape.max !== undefined && value.length > shape.max) return `${path}: quá ${shape.max} phần tử`;
    for (let i = 0; i < value.length; i += 1) {
      const err = checkShape(value[i], shape.items, `${path}[${i}]`);
      if (err) return err;
    }
    return null;
  }
  if (shape.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return `${path}: phải là đối tượng`;
    for (const [key, sub] of Object.entries(shape.fields)) {
      if (value[key] === undefined) {
        if (sub.optional) continue;
        return `${path}.${key}: thiếu trường`;
      }
      const err = checkShape(value[key], sub, `${path}.${key}`);
      if (err) return err;
    }
    return null;
  }
  return `${path}: hình dạng không xác định`;
}

// Kiểm tra dữ liệu đầu vào của một agent
export function validateAgentInput(agentId, value) {
  const contract = AGENT_CONTRACTS[agentId];
  if (!contract) return { ok: false, error: "Agent không tồn tại." };
  const error = checkShape(value, contract.input, "input");
  return error ? { ok: false, error } : { ok: true };
}

// Kiểm tra dữ liệu đầu ra của một agent (model trả về) trước khi đưa vào bước sau
export function validateAgentOutput(agentId, value) {
  const contract = AGENT_CONTRACTS[agentId];
  if (!contract) return { ok: false, error: "Agent không tồn tại." };
  const error = checkShape(value, contract.output, "output");
  return error ? { ok: false, error } : { ok: true };
}
