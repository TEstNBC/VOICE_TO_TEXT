// T120: test trực tiếp collectDraftSources (đọc nguồn kho tạm cho AI soạn nháp). Kho giả, dữ liệu giả, hạn dùng mốc 2099.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  DRAFT_MAX_IMAGES,
  DRAFT_MAX_IMAGE_BYTES,
  DRAFT_MAX_TRANSCRIPT_CHARS,
  collectDraftSources,
} from "../lib/draft-providers/draft-sources.js";
import { DOCTOR1, bytesOf, makeTempStore } from "./mcp-helpers.js";
import { PNG, imageRow, row, transcriptRow } from "./t116-helpers.js";

const run = (rows, caseId = "CA-001", user = DOCTOR1) =>
  collectDraftSources({ user, caseId, store: makeTempStore(rows) });

describe("T120 — collectDraftSources: lời thoại", () => {
  test("lời thoại ngắn: giữ nguyên (đã trim), không cảnh báo", async () => {
    const r = await run([transcriptRow("  Bệnh nhân ho khan  ")]);
    assert.equal(r.status, 200);
    assert.equal(r.transcript, "Bệnh nhân ho khan");
    assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.images, []);
  });

  test("lời thoại quá trần: cắt đúng DRAFT_MAX_TRANSCRIPT_CHARS và có cảnh báo", async () => {
    const r = await run([transcriptRow("a".repeat(DRAFT_MAX_TRANSCRIPT_CHARS + 50))]);
    assert.equal(r.transcript.length, DRAFT_MAX_TRANSCRIPT_CHARS);
    assert.equal(r.warnings.length, 1);
    assert.match(r.warnings[0], /Lời thoại quá dài/);
  });

  test("đúng bằng trần thì không cảnh báo; không có lời thoại thì chuỗi rỗng", async () => {
    const equal = await run([transcriptRow("b".repeat(DRAFT_MAX_TRANSCRIPT_CHARS))]);
    assert.equal(equal.transcript.length, DRAFT_MAX_TRANSCRIPT_CHARS);
    assert.deepEqual(equal.warnings, []);
    const none = await run([]);
    assert.equal(none.status, 200);
    assert.equal(none.transcript, "");
  });
});

describe("T120 — collectDraftSources: ảnh", () => {
  test("ảnh hợp lệ (png/jpeg/webp) được giữ kèm nhãn theo loại nguồn", async () => {
    const r = await run([
      imageRow("ghi_chu", 0, "image/png"),
      imageRow("ghi_chu", 1, "image/jpeg"),
      imageRow("phieu_xn", 0, "image/webp"),
    ]);
    assert.deepEqual(r.images.map((i) => [i.mime, i.label]), [
      ["image/png", "ghi chú viết tay"],
      ["image/jpeg", "ghi chú viết tay"],
      ["image/webp", "phiếu xét nghiệm"],
    ]);
    assert.deepEqual(r.warnings, []);
  });

  test("PDF và MIME lạ bị bỏ, mỗi loại nguồn có một cảnh báo đếm đúng số tệp", async () => {
    const r = await run([
      imageRow("ghi_chu", 0),
      imageRow("ghi_chu", 1, "application/pdf"),
      imageRow("ghi_chu", 2, "image/gif"),
      imageRow("phieu_xn", 0, "application/pdf"),
    ]);
    assert.equal(r.images.length, 1);
    assert.equal(r.warnings.length, 2);
    assert.match(r.warnings[0], /bỏ qua 2 tệp ảnh ghi chú dạng PDF/);
    assert.match(r.warnings[1], /bỏ qua 1 tệp phiếu xét nghiệm dạng PDF/);
  });

  test("quá DRAFT_MAX_IMAGES: giữ đủ trần, phần dư bị bỏ + cảnh báo", async () => {
    const rows = Array.from({ length: DRAFT_MAX_IMAGES + 2 }, (_, i) => imageRow("ghi_chu", i));
    const r = await run(rows);
    assert.equal(r.images.length, DRAFT_MAX_IMAGES);
    assert.equal(r.warnings.length, 1);
    assert.match(r.warnings[0], /bỏ qua 2 ảnh/);
  });

  test("trần ảnh tính chung hai loại nguồn", async () => {
    const rows = [
      ...Array.from({ length: DRAFT_MAX_IMAGES }, (_, i) => imageRow("ghi_chu", i)),
      imageRow("phieu_xn", 0),
    ];
    const r = await run(rows);
    assert.equal(r.images.length, DRAFT_MAX_IMAGES);
    assert.match(r.warnings[0], /bỏ qua 1 ảnh phiếu xét nghiệm/);
  });

  test("quá DRAFT_MAX_IMAGE_BYTES: ảnh làm vượt tổng dung lượng bị bỏ + cảnh báo", async () => {
    const big = new Uint8Array(DRAFT_MAX_IMAGE_BYTES - 10);
    const r = await run([
      row("ghi_chu", 0, "image/png", big),
      row("ghi_chu", 1, "image/png", PNG), // 9 byte: còn vừa
      row("ghi_chu", 2, "image/png", PNG), // vượt
    ]);
    assert.equal(r.images.length, 2);
    assert.match(r.warnings[0], /bỏ qua 1 ảnh/);
  });

  test("thứ tự ảnh theo seq dù kho trả lộn xộn", async () => {
    const mk = (seq, byte) => row("ghi_chu", seq, "image/png", new Uint8Array([byte]));
    const r = await run([mk(2, 30), mk(0, 10), mk(1, 20)]);
    assert.deepEqual(r.images.map((i) => i.bytes[0]), [10, 20, 30]);
  });

  test("tệp rỗng bị bỏ qua, không cảnh báo", async () => {
    const r = await run([row("ghi_chu", 0, "image/png", new Uint8Array(0)), imageRow("ghi_chu", 1)]);
    assert.equal(r.images.length, 1);
    assert.deepEqual(r.warnings, []);
  });
});

describe("T120 — collectDraftSources: lỗi của kho được trả nguyên", () => {
  test("ca của bác sĩ khác: trả 403/404 của kiểm quyền, không lộ lời thoại", async () => {
    const secret = "NOI-DUNG-KHAM-RIENG-TU";
    const r = await run([row("loi_thoai", 0, "text/plain", bytesOf(secret), "user_bacsi2_demo", "CA-004")], "CA-004");
    assert.ok([403, 404].includes(r.status));
    assert.equal(r.transcript, undefined);
    assert.equal(r.images, undefined);
    assert.doesNotMatch(JSON.stringify(r), new RegExp(secret));
  });

  test("kho hỏng khi đọc loại ảnh: trả lỗi của kho, không có transcript", async () => {
    const store = makeTempStore([transcriptRow()]);
    const orig = store.readSources;
    store.readSources = async (args) => {
      if (args.kind === "phieu_xn") throw new Error("HONG-KHO-NOI-BO");
      return orig(args);
    };
    const r = await collectDraftSources({ user: DOCTOR1, caseId: "CA-001", store });
    assert.equal(r.status >= 500, true);
    assert.equal(r.transcript, undefined);
    assert.doesNotMatch(JSON.stringify(r), /HONG-KHO-NOI-BO/);
  });

  test("chưa đăng nhập: trả 401", async () => {
    const r = await run([transcriptRow()], "CA-001", null);
    assert.equal(r.status, 401);
  });
});
