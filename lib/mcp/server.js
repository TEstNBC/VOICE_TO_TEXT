// Dựng MCP server cho mỗi request: đăng ký 6 công cụ, mọi lần gọi đi qua runTool (guard.js).
// deps được tiêm từ route (kho tạm, kho bản nháp, ghi nhật ký) để unit test chạy bằng kho giả, không cần mạng hay DB.

import { McpServer, createMcpHandler, requireScopes } from "@modelcontextprotocol/server";
import { runTool } from "./guard.js";
import { MCP_TOOLS } from "./tools/index.js";

// Bản nháp tối đa 60.000 ký tự tiếng Việt (~180 KB UTF-8) + 2 danh sách 50×500 ký tự: chọn trần 512 KB
export const MCP_MAX_REQUEST_BYTES = 512 * 1024;
const MAX_TOOL_INPUT_ELEMENTS = 200;

// Logger câm và onerror rỗng: SDK không được in gì ra console (có thể chứa nội dung khám)
export const SILENT_LOGGER = { debug() {}, warn() {} };
const ignoreError = () => {};

const INSTRUCTIONS =
  "Connector Trợ lý bác sĩ: đọc nguồn ca khám đã lưu tạm của chính bác sĩ và ghi bản nháp HSBA chờ bác sĩ duyệt. " +
  "Gọi lay_khung_hsba trước khi ghi_nhap_hsba. Không duyệt, không xoá hồ sơ. Chỉ dùng mã ca, không dùng tên bệnh nhân.";

// Tạo một McpServer gắn với user (đã đọc lại từ DB) và scope của token cho đúng một request
export function buildMcpServer({ user = null, scopes = [], deps = {} } = {}) {
  const server = new McpServer(
    { name: "tro-ly-bac-si", version: "0.1.0" },
    { logger: SILENT_LOGGER, maxToolInputElements: MAX_TOOL_INPUT_ELEMENTS, instructions: INSTRUCTIONS }
  );
  server.server.onerror = ignoreError;

  for (const tool of MCP_TOOLS) {
    server.registerTool(
      tool.name,
      { ...tool.config, scopeChallenge: requireScopes(tool.scope) },
      (args) => runTool({ spec: tool, args, user, scopes, deps }, (ctx) => tool.run(ctx, deps))
    );
  }
  return server;
}

// Gọi trực tiếp một công cụ theo tên (dùng cho unit test và script thử), cùng đường guard như qua HTTP
export function callToolDirect(name, { args = {}, user = null, scopes = [], deps = {} } = {}) {
  const tool = MCP_TOOLS.find((item) => item.name === name);
  if (!tool) throw new Error("Không có công cụ này.");
  return runTool({ spec: tool, args, user, scopes, deps }, (ctx) => tool.run(ctx, deps));
}

// Tạo handler HTTP: chỉ nhận giao thức mới (legacy "reject"), luôn trả JSON một lần, không stream
export function createMcpFetchHandler(deps) {
  return createMcpHandler(
    (ctx) =>
      buildMcpServer({
        user: ctx?.authInfo?.extra?.user ?? null,
        scopes: Array.isArray(ctx?.authInfo?.scopes) ? ctx.authInfo.scopes : [],
        deps,
      }),
    {
      legacy: "reject",
      responseMode: "json",
      maxRequestBodySize: MCP_MAX_REQUEST_BYTES,
      // Connector không dùng subscriptions/listen: 0 = từ chối mọi luồng đăng ký, không giữ kết nối SSE
      maxSubscriptions: 0,
      onerror: ignoreError,
      logger: SILENT_LOGGER,
    }
  );
}
