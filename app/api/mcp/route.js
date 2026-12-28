// Điểm vào connector Claude (/api/mcp): kiểm access token OAuth bằng requireMcpAuth (chữ ký, issuer, aud = <BASE>/api/mcp, hạn),
// đọc lại user theo claims.sub trong DB ở MỌI request (không tin vai trong token), rồi giao cho MCP handler 6 công cụ.
// Chỉ xuất POST (GET/DELETE kiểu phiên cũ bị Next.js trả 405). Mọi phản hồi gắn Cache-Control: no-store. Không log gì.

import { requireMcpAuth } from "@better-auth/mcp";
import { auth } from "@/lib/auth";
import { MCP_SCOPES, getMcpResource } from "@/lib/oauth/config";
import { createMcpFetchHandler } from "@/lib/mcp/server";
import { MSG } from "@/lib/mcp/guard";
import { loadDoctorUser, logMcpCall } from "@/lib/mcp/call-log";
import { tempSourceStore } from "@/lib/temp-sources/temp-queries";
import { claudeDraftStore } from "@/lib/claude-draft/draft-queries";

const MCP_RESOURCE = getMcpResource(auth.options.baseURL);
const CONNECTOR_SCOPES = MCP_SCOPES.filter((scope) => scope !== "offline_access");

const mcpHandler = createMcpFetchHandler({
  tempStore: tempSourceStore,
  draftStore: claudeDraftStore,
  logCall: logMcpCall,
});

// Gắn no-store vào mọi phản hồi (kể cả 401 của requireMcpAuth) để không bộ đệm nào giữ dữ liệu khám
function withNoStore(response) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function jsonRpcError(status, message) {
  return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message } }, { status });
}

// Chỉ giữ scope thuộc danh sách connector; claims.scope là chuỗi cách nhau bằng dấu cách
function parseScopes(rawScope) {
  const granted = typeof rawScope === "string" ? rawScope.split(" ") : [];
  return CONNECTOR_SCOPES.filter((scope) => granted.includes(scope));
}

const protectedHandler = requireMcpAuth(
  auth,
  async (request, claims) => {
    try {
      // Admin đổi vai/thu hồi thì token cũ (còn tối đa 15 phút) vẫn bị chặn ở đây
      const user = await loadDoctorUser(claims?.sub);
      if (!user) return jsonRpcError(403, MSG.notDoctor);
      return await mcpHandler.fetch(request, {
        authInfo: {
          token: "",
          clientId: typeof claims?.azp === "string" ? claims.azp : "",
          scopes: parseScopes(claims?.scope),
          resource: new URL(MCP_RESOURCE),
          extra: { user },
        },
      });
    } catch {
      return jsonRpcError(500, MSG.failed);
    }
  },
  { resource: MCP_RESOURCE, challengeScopes: CONNECTOR_SCOPES }
);

export async function POST(request) {
  try {
    return withNoStore(await protectedHandler(request));
  } catch {
    return withNoStore(jsonRpcError(500, MSG.failed));
  }
}
