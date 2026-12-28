// Script thử connector MCP (/api/mcp) bằng access token thật của tài khoản bác sĩ GIẢ, chỉ dùng dữ liệu giả.
// Đọc MCP_TOKEN, MCP_URL (mặc định http://localhost:3000/api/mcp), MA_CA (mặc định CA-001) từ biến môi trường.
// Không bao giờ in token. Mặc định chỉ in tên công cụ, isError, loại khối và số byte; thêm --hien mới in văn bản.
// --ghi: gọi thêm ghi_nhap_hsba với khung lấy từ lay_khung_hsba (ghi đè bản nháp Claude của ca đó).
// Cách chạy: MCP_TOKEN=... node scripts/thu-mcp.mjs [--hien] [--ghi]   (không dùng --env-file)

import path from "node:path";
import { fileURLToPath } from "node:url";

export const PROTOCOL_VERSION = "2026-07-28";
const READ_TOOLS = ["danh_sach_ca", "lay_anh_ghi_chu", "lay_phieu_xet_nghiem", "lay_loi_thoai", "lay_khung_hsba"];
const SKELETON_MARK = "Khung bản nháp chuẩn:\n";

// Dựng Request kiểu 2026-07-28: header Mcp-Protocol-Version, Mcp-Method (+ Mcp-Name cho tools/call) và _meta envelope
export function buildMcpRequest({ url, token, method, params = {}, id = 1 }) {
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": PROTOCOL_VERSION,
    "mcp-method": method,
  };
  if (method === "tools/call" && typeof params.name === "string") headers["mcp-name"] = params.name;
  if (token) headers.authorization = `Bearer ${token}`;
  const meta = {
    "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
    "io.modelcontextprotocol/clientInfo": { name: "thu-mcp", version: "1.0.0" },
    "io.modelcontextprotocol/clientCapabilities": {},
  };
  return new Request(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta } }),
  });
}

// Số byte của khối: văn bản đo UTF-8, ảnh/PDF đo dữ liệu gốc sau base64
function blockBytes(block) {
  if (block?.type === "text") return Buffer.byteLength(String(block.text ?? ""), "utf8");
  const b64 = block?.type === "image" ? block.data : block?.resource?.blob;
  return typeof b64 === "string" ? Buffer.from(b64, "base64").byteLength : 0;
}

// Tóm tắt kết quả tools/call thành 1 dòng không có nội dung (trừ khi hien = true)
export function summarizeToolResult(name, result, { hien = false } = {}) {
  const content = Array.isArray(result?.content) ? result.content : [];
  const blocks = content.map((block) => `${block?.type ?? "?"}:${blockBytes(block)}B`).join(", ");
  const lines = [`${name} · isError=${result?.isError === true} · ${content.length} khối [${blocks}]`];
  if (hien) {
    for (const block of content) if (block?.type === "text") lines.push(String(block.text));
  }
  return lines.join("\n");
}

async function send(fetchImpl, opts) {
  const res = await fetchImpl(buildMcpRequest(opts));
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

export async function main({ env = process.env, argv = process.argv.slice(2), fetchImpl = fetch, log = console.log } = {}) {
  const token = String(env.MCP_TOKEN ?? "").trim();
  const url = String(env.MCP_URL ?? "http://localhost:3000/api/mcp").trim();
  const caseId = String(env.MA_CA ?? "CA-001").trim();
  const hien = argv.includes("--hien");
  if (!token) {
    log("Thiếu biến môi trường MCP_TOKEN (access token của tài khoản bác sĩ giả).");
    return 1;
  }

  const listed = await send(fetchImpl, { url, token, method: "tools/list" });
  if (listed.status !== 200 || !Array.isArray(listed.body?.result?.tools)) {
    log(`tools/list lỗi: HTTP ${listed.status}${listed.body?.error?.code ? ` (mã ${listed.body.error.code})` : ""}`);
    return 1;
  }
  log(`tools/list: ${listed.body.result.tools.map((tool) => tool.name).join(", ")}`);

  if (argv.includes("--ghi")) log(`CẢNH BÁO: --ghi sẽ GHI ĐÈ bản nháp Claude của ca ${caseId} bằng khung trống.`);
  let skeleton = "";
  const names = argv.includes("--ghi") ? [...READ_TOOLS, "ghi_nhap_hsba"] : READ_TOOLS;
  for (const name of names) {
    const args = name === "danh_sach_ca" ? {} : { ma_ca: caseId };
    if (name === "ghi_nhap_hsba") Object.assign(args, { ban_nhap: skeleton, cho_chua_chac: [], canh_bao: [] });
    const res = await send(fetchImpl, { url, token, method: "tools/call", params: { name, arguments: args } });
    if (res.status !== 200 || !res.body?.result) {
      log(`${name}: HTTP ${res.status}${res.body?.error?.code ? ` (mã ${res.body.error.code})` : ""}`);
      continue;
    }
    const result = res.body.result;
    if (name === "lay_khung_hsba") {
      const text = String(result.content?.[0]?.text ?? "");
      skeleton = text.includes(SKELETON_MARK) ? text.slice(text.indexOf(SKELETON_MARK) + SKELETON_MARK.length) : "";
    }
    log(summarizeToolResult(name, result, { hien }));
  }
  return 0;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch(() => {
      console.error("Không gọi được /api/mcp (kiểm tra MCP_URL và máy chủ đang chạy).");
      process.exitCode = 1;
    });
}
