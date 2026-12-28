// Kiểm thử connector MCP T71: 6 công cụ, ghi_nhap_hsba qua saveClaudeDraft (T69), lay_khung_hsba, kiểm tĩnh route /api/mcp.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { getCaseForUser } from "../lib/cases.js";
import { buildDraftSkeleton } from "../lib/claude-draft/draft-format.js";
import { MSG } from "../lib/mcp/guard.js";
import { buildMcpServer, callToolDirect } from "../lib/mcp/server.js";
import { MCP_TOOLS } from "../lib/mcp/tools/index.js";
import { clearMcpRateLimitForTest } from "../lib/mcp/rate-limit.js";
import { ADMIN, ALL_SCOPES, DOCTOR1, makeDeps, textOf } from "./mcp-helpers.js";

const CA001 = getCaseForUser(DOCTOR1, "CA-001").body.case;
const DRUG_LINE = "- Đang dùng amlodipin 5mg ngày 1 lần [Nguồn: ghi chú]";
const draftWithDrug = () =>
  buildDraftSkeleton(CA001).replace("  [chưa có ý tóm tắt từ ghi âm/viết tay]", `- Ho khan 3 ngày [Nguồn: lời thoại]\n${DRUG_LINE}`);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("6 công cụ MCP", () => {
  beforeEach(() => clearMcpRateLimitForTest());

  test("đúng 6 công cụ, không có công cụ duyệt/xoá/đổi trạng thái; annotations đúng", () => {
    assert.deepEqual(MCP_TOOLS.map((t) => t.name), [
      "danh_sach_ca", "lay_anh_ghi_chu", "lay_phieu_xet_nghiem", "lay_loi_thoai", "lay_khung_hsba", "ghi_nhap_hsba",
    ]);
    for (const tool of MCP_TOOLS) {
      assert.match(tool.config.description, /Không duyệt, không xoá hồ sơ/);
      if (tool.name === "ghi_nhap_hsba") {
        assert.equal(tool.scope, "hsba:ghi-nhap");
        assert.deepEqual(
          [tool.config.annotations.readOnlyHint, tool.config.annotations.destructiveHint, tool.config.annotations.idempotentHint],
          [false, false, true]
        );
      } else {
        assert.equal(tool.scope, "hsba:doc");
        assert.equal(tool.config.annotations.readOnlyHint, true);
      }
    }
    assert.ok(buildMcpServer({ user: DOCTOR1, scopes: ALL_SCOPES }).server);
  });

  test("danh_sach_ca: tập mã ca của bacsi1 đúng bằng CA-001..CA-003", async () => {
    const { deps } = makeDeps();
    const result = await callToolDirect("danh_sach_ca", { user: DOCTOR1, scopes: ALL_SCOPES, deps });
    assert.deepEqual([...new Set(textOf(result).match(/CA-\d+/g))], ["CA-001", "CA-002", "CA-003"]);
  });

  test("token không có hsba:ghi-nhap gọi ghi_nhap_hsba bị từ chối, không ghi kho", async () => {
    const { deps, logs } = makeDeps();
    const args = { ma_ca: "CA-001", ban_nhap: draftWithDrug() };
    const result = await callToolDirect("ghi_nhap_hsba", { args, user: DOCTOR1, scopes: ["hsba:doc"], deps });
    assert.equal(result.isError, true);
    assert.equal(textOf(result), MSG.scope);
    assert.equal(deps.draftStore.saved.length, 0);
    assert.equal(logs[0].status, "forbidden");
  });

  test("ghi_nhap_hsba: dòng kê thuốc có liều bị bỏ, kết quả liệt kê mục bị bỏ + đường dẫn tab Claude", async () => {
    const { deps, logs } = makeDeps();
    const args = { ma_ca: "CA-001", ban_nhap: draftWithDrug(), cho_chua_chac: ["Chữ 'ho' mờ"], canh_bao: [] };
    const result = await callToolDirect("ghi_nhap_hsba", { args, user: DOCTOR1, scopes: ALL_SCOPES, deps });
    const text = textOf(result);
    assert.equal(result.isError, undefined);
    assert.match(text, /^Đã lưu bản nháp, chờ bác sĩ duyệt\. Mở: \/\?ca=CA-001&tab=claude/);
    assert.match(text, /- Mục 2\(a\) · Nguyên nhân đến khám: 1 dòng/);
    assert.doesNotMatch(text, /amlodipin/i);
    const saved = deps.draftStore.saved[0];
    assert.equal(saved.userId, DOCTOR1.id);
    assert.doesNotMatch(saved.payload.banNhap, /amlodipin/i);
    assert.match(saved.payload.banNhap, /Ho khan 3 ngày \[Nguồn: lời thoại, Claude đọc\]/);
    assert.deepEqual(saved.payload.choChuaChac, ["Chữ 'ho' mờ"]);
    assert.equal(logs[0].status, "ok");
  });

  test("ghi_nhap_hsba: bản nháp thiếu tiêu đề trả câu 400 của T69 (invalid), CA-004 và admin bị từ chối", async () => {
    const { deps, logs } = makeDeps();
    const bad = await callToolDirect("ghi_nhap_hsba", { args: { ma_ca: "CA-001", ban_nhap: "chỉ một dòng" }, user: DOCTOR1, scopes: ALL_SCOPES, deps });
    assert.equal(bad.isError, true);
    assert.match(textOf(bad), /^Bản nháp thiếu mục: /);
    assert.doesNotMatch(textOf(bad), /chỉ một dòng/);
    const other = await callToolDirect("ghi_nhap_hsba", { args: { ma_ca: "CA-004", ban_nhap: draftWithDrug() }, user: DOCTOR1, scopes: ALL_SCOPES, deps });
    assert.equal(textOf(other), MSG.caseDenied);
    const admin = await callToolDirect("ghi_nhap_hsba", { args: { ma_ca: "CA-001", ban_nhap: draftWithDrug() }, user: ADMIN, scopes: ALL_SCOPES, deps });
    assert.equal(textOf(admin), MSG.notDoctor);
    assert.deepEqual(logs.map((row) => row.status), ["invalid", "forbidden", "not_doctor"]);
    assert.equal(deps.draftStore.saved.length, 0);
  });

  test("lay_khung_hsba: khung lấy từ buildDraftSkeleton; có ma_ca thì Mục 1 điền sẵn", async () => {
    const { deps } = makeDeps();
    const plain = textOf(await callToolDirect("lay_khung_hsba", { user: DOCTOR1, scopes: ALL_SCOPES, deps }));
    assert.ok(plain.includes(buildDraftSkeleton(null)));
    assert.match(plain, /Mục 4\(g\) · Tiền sử, ghi chú bác sĩ/);
    assert.match(plain, /60\.000 ký tự/);
    const withCase = textOf(await callToolDirect("lay_khung_hsba", { args: { ma_ca: "CA-001" }, user: DOCTOR1, scopes: ALL_SCOPES, deps }));
    assert.ok(withCase.includes(buildDraftSkeleton(CA001)));
    const denied = await callToolDirect("lay_khung_hsba", { args: { ma_ca: "CA-004" }, user: DOCTOR1, scopes: ALL_SCOPES, deps });
    assert.equal(denied.isError, true);
  });
});

describe("kiểm tĩnh route /api/mcp và thư mục lib/mcp", () => {
  const route = read("app/api/mcp/route.js");

  test("route chỉ xuất POST, có requireMcpAuth, no-store, đọc lại user theo claims.sub", () => {
    assert.deepEqual(route.match(/export\s+(?:async\s+)?function\s+(\w+)/g), ["export async function POST"]);
    assert.doesNotMatch(route, /export\s+(?:const|let|default)/);
    assert.match(route, /requireMcpAuth\(\s*auth,/);
    assert.match(route, /"Cache-Control", "no-store"/);
    assert.match(route, /loadDoctorUser\(claims\?\.sub\)/);
    const server = read("lib/mcp/server.js");
    assert.match(server, /legacy: "reject"/);
    assert.match(server, /logger: SILENT_LOGGER/);
    assert.match(server, /onerror: ignoreError/);
  });

  test("không console.* trong route và lib/mcp, mỗi tệp dưới 200 dòng", () => {
    const files = [
      "app/api/mcp/route.js",
      ...readdirSync(new URL("../lib/mcp/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => `lib/mcp/${f}`),
      ...readdirSync(new URL("../lib/mcp/tools/", import.meta.url)).map((f) => `lib/mcp/tools/${f}`),
    ];
    for (const file of files) {
      const source = read(file);
      assert.doesNotMatch(source, /console\./, file);
      assert.ok(source.split("\n").length < 200, file);
    }
  });
});
