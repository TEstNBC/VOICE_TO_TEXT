// Kiểm thử trực tiếp 2 công cụ MCP: ghi-nhap-hsba.js (draftLink, ghiNhapHsba) và danh-sach-ca.js (danhSachCa).
// Kiểm quyền bác sĩ chỉ xem ca của mình, ca không tồn tại, đầu vào thiếu/sai kiểu và không rò nội dung khám.

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { buildDraftSkeleton } from "../lib/claude-draft/draft-format.js";
import { MAX_INPUT_LEN, MAX_LIST_ITEMS, MAX_LIST_ITEM_LEN } from "../lib/claude-draft/draft-service.js";
import { MSG } from "../lib/mcp/guard.js";
import { clearMcpRateLimitForTest } from "../lib/mcp/rate-limit.js";
import { callToolDirect } from "../lib/mcp/server.js";
import { danhSachCa } from "../lib/mcp/tools/danh-sach-ca.js";
import { draftLink, ghiNhapHsba } from "../lib/mcp/tools/ghi-nhap-hsba.js";
import { ADMIN, ALL_SCOPES, DOCTOR1, bytesOf, makeDeps, makeDraftStore, makeTempStore, textOf } from "./mcp-helpers.js";

const DOCTOR2 = { id: "user_bacsi2_demo", role: "doctor" };
const EMPTY_DOCTOR = { id: "user_bacsi_rong_demo", role: "doctor" };
const CA001 = getCaseForUser(DOCTOR1, "CA-001").body.case;
const CLEAN_DRAFT = buildDraftSkeleton(CA001).replace(
  "  [chưa có ý tóm tắt từ ghi âm/viết tay]",
  "- Đau đầu nhẹ 2 ngày [Nguồn: lời thoại]"
);

describe("draftLink và ghiNhapHsba", () => {
  beforeEach(() => clearMcpRateLimitForTest());

  test("draftLink: tạo đường dẫn tab Claude và mã hoá ký tự đặc biệt trong mã ca", () => {
    assert.equal(draftLink("CA-001"), "/?ca=CA-001&tab=claude");
    assert.equal(draftLink("CA-001&x=1/?"), "/?ca=CA-001%26x%3D1%2F%3F&tab=claude");
  });

  test("inputSchema: từ chối thiếu trường, sai kiểu, vượt giới hạn độ dài và điền mặc định mảng rỗng", () => {
    const schema = ghiNhapHsba.config.inputSchema;
    const ok = schema.safeParse({ ma_ca: "CA-001", ban_nhap: "nháp" });
    assert.equal(ok.success, true);
    assert.deepEqual(ok.data.cho_chua_chac, []);
    assert.deepEqual(ok.data.canh_bao, []);

    assert.equal(schema.safeParse({ ma_ca: "CA-001" }).success, false);
    assert.equal(schema.safeParse({ ban_nhap: "nháp" }).success, false);
    assert.equal(schema.safeParse({ ma_ca: 123, ban_nhap: "nháp" }).success, false);
    assert.equal(schema.safeParse({ ma_ca: "CA-001", ban_nhap: "nháp", cho_chua_chac: "không phải mảng" }).success, false);
    assert.equal(schema.safeParse({ ma_ca: "A".repeat(33), ban_nhap: "nháp" }).success, false);
    assert.equal(schema.safeParse({ ma_ca: "CA-001", ban_nhap: "x".repeat(MAX_INPUT_LEN + 1) }).success, false);
    assert.equal(schema.safeParse({ ma_ca: "CA-001", ban_nhap: "nháp", canh_bao: Array(MAX_LIST_ITEMS + 1).fill("a") }).success, false);
    assert.equal(schema.safeParse({ ma_ca: "CA-001", ban_nhap: "nháp", canh_bao: ["a".repeat(MAX_LIST_ITEM_LEN + 1)] }).success, false);
  });

  test("ghiNhapHsba.run: lưu bản nháp sạch trả link tab Claude, không kèm mục bị bỏ và không lộ nội dung khám", async () => {
    const draftStore = makeDraftStore();
    const res = await ghiNhapHsba.run(
      { user: DOCTOR1, caseId: "CA-001", args: { ma_ca: "CA-001", ban_nhap: CLEAN_DRAFT } },
      { draftStore }
    );
    assert.equal(res.status, "ok");
    const text = textOf(res);
    assert.equal(text, "Đã lưu bản nháp, chờ bác sĩ duyệt. Mở: /?ca=CA-001&tab=claude");
    assert.doesNotMatch(text, /Đau đầu nhẹ|Các dòng bị bỏ/);
    assert.equal(draftStore.saved.length, 1);
    assert.equal(draftStore.saved[0].caseId, "CA-001");
  });

  test("ghiNhapHsba.run: đầu vào thiếu/sai kiểu trả invalid và không ghi kho", async () => {
    const draftStore = makeDraftStore();
    const empty = await ghiNhapHsba.run({ user: DOCTOR1, caseId: "CA-001", args: { ban_nhap: "   " } }, { draftStore });
    assert.equal(empty.status, "invalid");
    assert.equal(textOf(empty), "Bản nháp đang trống.");

    const badList = await ghiNhapHsba.run(
      { user: DOCTOR1, caseId: "CA-001", args: { ban_nhap: CLEAN_DRAFT, cho_chua_chac: "sai" } },
      { draftStore }
    );
    assert.equal(badList.status, "invalid");
    assert.equal(textOf(badList), "Danh sách chỗ chưa chắc hoặc cảnh báo không hợp lệ.");
    assert.equal(draftStore.saved.length, 0);
  });

  test("ghiNhapHsba.run: không có quyền, ca không tồn tại hoặc lỗi kho trả error rỗng content, không ghi kho", async () => {
    const draftStore = makeDraftStore();
    const forbidden = await ghiNhapHsba.run({ user: DOCTOR2, caseId: "CA-001", args: { ban_nhap: CLEAN_DRAFT } }, { draftStore });
    const missing = await ghiNhapHsba.run({ user: DOCTOR1, caseId: "CA-999", args: { ban_nhap: CLEAN_DRAFT } }, { draftStore });
    const adminRes = await ghiNhapHsba.run({ user: ADMIN, caseId: "CA-001", args: { ban_nhap: CLEAN_DRAFT } }, { draftStore });
    assert.deepEqual(forbidden, { status: "error", content: [] });
    assert.deepEqual(missing, { status: "error", content: [] });
    assert.deepEqual(adminRes, { status: "error", content: [] });

    const brokenStore = { async upsertDraft() { throw new Error("pg_secret_err"); } };
    const dbErr = await ghiNhapHsba.run({ user: DOCTOR1, caseId: "CA-001", args: { ban_nhap: CLEAN_DRAFT } }, { draftStore: brokenStore });
    assert.deepEqual(dbErr, { status: "error", content: [] });
    assert.equal(draftStore.saved.length, 0);
  });

  test("callToolDirect(ghi_nhap_hsba): ca không tồn tại (CA-999) và mã ca sai định dạng bị chặn chặt, không lộ nội dung", async () => {
    const { deps, logs } = makeDeps();
    const notFound = await callToolDirect("ghi_nhap_hsba", {
      args: { ma_ca: "CA-999", ban_nhap: CLEAN_DRAFT },
      user: DOCTOR1,
      scopes: ALL_SCOPES,
      deps,
    });
    assert.equal(notFound.isError, true);
    assert.equal(textOf(notFound), MSG.caseDenied);

    const badId = await callToolDirect("ghi_nhap_hsba", {
      args: { ma_ca: "khong-hop-le", ban_nhap: CLEAN_DRAFT },
      user: DOCTOR1,
      scopes: ALL_SCOPES,
      deps,
    });
    assert.equal(badId.isError, true);
    assert.equal(textOf(badId), MSG.caseId);
    assert.doesNotMatch(textOf(badId), /khong-hop-le|Đau đầu/);
    assert.deepEqual(logs.map((l) => l.status), ["not_found", "invalid"]);
    assert.equal(deps.draftStore.saved.length, 0);
  });
});

describe("danhSachCa", () => {
  beforeEach(() => clearMcpRateLimitForTest());

  test("danhSachCa.run: liệt kê ca của bác sĩ, gắn cờ bộ tệp chưa đủ, không rò lời thoại hay ca bác sĩ khác", async () => {
    const expires = new Date("2099-01-01T09:00:00.000Z"); // mốc xa để test không hết hạn theo đồng hồ thật
    const tempStore = makeTempStore([
      // seq=1 thiếu seq=0 -> isIncomplete = true
      { userId: DOCTOR1.id, caseId: "CA-001", kind: "ghi_chu", seq: 1, mime: "image/png", bytes: new Uint8Array([1]), expiresAt: expires },
      { userId: DOCTOR1.id, caseId: "CA-001", kind: "loi_thoai", seq: 0, mime: "text/plain", bytes: bytesOf("BÍ_MẬT_LỜI_THOẠI"), expiresAt: expires },
      { userId: DOCTOR2.id, caseId: "CA-004", kind: "ghi_chu", seq: 0, mime: "image/png", bytes: new Uint8Array([2]), expiresAt: expires },
    ]);
    const res = await danhSachCa.run({ user: DOCTOR1 }, { tempStore });
    assert.equal(res.status, "ok");
    const text = textOf(res);
    assert.match(text, /^Các ca của bác sĩ:\n/);
    assert.match(text, /- CA-001: ảnh ghi chú 1 · phiếu XN chưa · lời thoại có · hạn xoá 2099-01-01T09:00:00\.000Z · bộ tệp chưa đủ, nhắc bác sĩ lưu lại/);
    assert.match(text, /- CA-002: chưa có nguồn trong kho tạm\./);
    assert.match(text, /- CA-003: chưa có nguồn trong kho tạm\./);
    assert.doesNotMatch(text, /CA-004|CA-005|BÍ_MẬT_LỜI_THOẠI/);
  });

  test("danhSachCa.run: bác sĩ không có ca nào trả câu riêng; chưa đăng nhập trả error", async () => {
    const tempStore = makeTempStore([]);
    const empty = await danhSachCa.run({ user: EMPTY_DOCTOR }, { tempStore });
    assert.equal(empty.status, "ok");
    assert.equal(textOf(empty), "Bác sĩ chưa có ca nào.");

    const noUser = await danhSachCa.run({ user: null }, { tempStore });
    assert.deepEqual(noUser, { status: "error", content: [] });
  });

  test("danhSachCa.run: lỗi đọc kho tạm một ca trả dòng dự phòng, không lộ thông báo lỗi gốc", async () => {
    const tempStore = {
      async purgeExpired() { return 0; },
      async listSources({ caseId }) {
        if (caseId === "CA-001") throw new Error("pg: mật khẩu kho tạm");
        return [];
      },
    };
    const res = await danhSachCa.run({ user: DOCTOR1 }, { tempStore });
    assert.equal(res.status, "ok");
    const text = textOf(res);
    assert.match(text, /- CA-001: chưa đọc được kho tạm\./);
    assert.match(text, /- CA-002: chưa có nguồn trong kho tạm\./);
    assert.doesNotMatch(text, /pg:|mật khẩu/);
  });

  test("callToolDirect(danh_sach_ca): chặn tài khoản không phải bác sĩ và token thiếu quyền hsba:doc", async () => {
    const { deps, logs } = makeDeps();
    const asAdmin = await callToolDirect("danh_sach_ca", { user: ADMIN, scopes: ALL_SCOPES, deps });
    const noScope = await callToolDirect("danh_sach_ca", { user: DOCTOR1, scopes: ["hsba:ghi-nhap"], deps });
    assert.equal(asAdmin.isError, true);
    assert.equal(textOf(asAdmin), MSG.notDoctor);
    assert.equal(noScope.isError, true);
    assert.equal(textOf(noScope), MSG.scope);
    assert.deepEqual(logs.map((l) => l.status), ["not_doctor", "forbidden"]);
  });
});
