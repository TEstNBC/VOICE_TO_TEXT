// Kiểm thử T114 (server): composeDraftWithFpt với fetch giả và kho giả trong bộ nhớ. Không gọi FPT thật.
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { FPT_DRAFT_NOTICE } from "../lib/fpt-draft/draft-prompt.js";
import { resetFptDraftLimitsForTest } from "../lib/fpt-draft/fpt-draft-limits.js";
import { isFptDraftEnabled } from "../lib/fpt-draft/fpt-draft-mode.js";
import { composeDraftWithFpt } from "../lib/fpt-draft/fpt-draft-service.js";
import { ADMIN, DOCTOR1 } from "./mcp-helpers.js";
import { ENV, GOOD_LINE, draftWith, fakeFetch, imageRow, jsonReply, makeStores, row, transcriptRow, KEY } from "./t114-helpers.js";

const run = (over = {}) => composeDraftWithFpt({ user: DOCTOR1, caseId: "CA-001", env: ENV, ...over });
const DOCTOR2 = { id: "user_bacsi2_demo", role: "doctor" };

describe("T114 — cờ và quyền", () => {
  beforeEach(() => resetFptDraftLimitsForTest());

  test("isFptDraftEnabled: mặc định tắt, chỉ 'true' mới bật", () => {
    assert.equal(isFptDraftEnabled({}), false);
    assert.equal(isFptDraftEnabled({ FPT_DRAFT_ENABLED: "false" }), false);
    assert.equal(isFptDraftEnabled({ FPT_DRAFT_ENABLED: " TRUE " }), true);
  });

  test("cờ tắt: 403, không đọc kho, không gọi FPT", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const stores = makeStores([transcriptRow()]);
    const result = await run({ ...stores, env: { ...ENV, FPT_DRAFT_ENABLED: "false" }, fetchImpl: f.impl });
    assert.equal(result.status, 403);
    assert.equal(f.calls.length, 0);
    assert.equal(stores.draftStore.saved.length, 0);
  });

  test("chưa đăng nhập 401, admin 403, ca không tồn tại 404, bác sĩ khác 403; không gọi FPT", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const stores = makeStores([transcriptRow()]);
    const base = { ...stores, fetchImpl: f.impl };
    assert.equal((await run({ ...base, user: null })).status, 401);
    assert.equal((await run({ ...base, user: ADMIN })).status, 403);
    assert.equal((await run({ ...base, caseId: "CA-999" })).status, 404);
    assert.equal((await run({ ...base, user: DOCTOR2 })).status, 403);
    assert.equal((await run({ ...base, caseId: "  " })).status, 400);
    assert.equal(f.calls.length, 0);
    assert.equal(stores.draftStore.saved.length, 0);
  });

  test("thiếu khóa FPT: 503 câu cố định", async () => {
    const result = await run({ ...makeStores([transcriptRow()]), env: { FPT_DRAFT_ENABLED: "true" }, fetchImpl: fakeFetch().impl });
    assert.equal(result.status, 503);
  });

  test("chỉ đọc nguồn của chính bác sĩ: nguồn của bác sĩ khác không được gửi", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const other = row("loi_thoai", 0, "text/plain", new TextEncoder().encode("LOI-CUA-BS-KHAC"), "user_bacsi2_demo");
    const result = await run({ ...makeStores([other]), fetchImpl: f.impl });
    assert.equal(result.status, 400);
    assert.equal(f.calls.length, 0);
  });
});

describe("T114 — nguồn và giới hạn", () => {
  beforeEach(() => resetFptDraftLimitsForTest());

  test("chưa có nguồn nào: 400; chỉ có PDF cũng 400", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    assert.equal((await run({ ...makeStores([]), fetchImpl: f.impl })).status, 400);
    const pdfOnly = makeStores([imageRow("phieu_xn", 0, "application/pdf")]);
    assert.equal((await run({ ...pdfOnly, fetchImpl: f.impl })).status, 400);
    assert.equal(f.calls.length, 0);
  });

  test("PDF bị bỏ qua, ghi canh_bao, không gửi đi; ảnh và lời thoại được gửi", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const stores = makeStores([transcriptRow("Ho khan ba ngay"), imageRow("ghi_chu", 0), imageRow("phieu_xn", 0, "application/pdf")]);
    const result = await run({ ...stores, fetchImpl: f.impl });
    assert.equal(result.status, 200);
    const content = f.calls[0].body.messages[0].content;
    assert.equal(content.filter((p) => p.type === "image_url").length, 1);
    assert.match(content[0].text, /Ho khan ba ngay/);
    assert.doesNotMatch(JSON.stringify(f.calls[0].body), /application\/pdf/);
    const warnings = stores.draftStore.saved[0].payload.canhBao;
    assert.ok(warnings.some((w) => /PDF/.test(w)));
  });

  test("quá 6 ảnh: chỉ gửi 6 và ghi cảnh báo", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const rows = [0, 1, 2, 3, 4].map((seq) => imageRow("ghi_chu", seq));
    rows.push(...[0, 1, 2].map((seq) => imageRow("phieu_xn", seq)));
    const stores = makeStores(rows);
    assert.equal((await run({ ...stores, fetchImpl: f.impl })).status, 200);
    assert.equal(f.calls[0].body.messages[0].content.filter((p) => p.type === "image_url").length, 6);
    assert.ok(stores.draftStore.saved[0].payload.canhBao.some((w) => /Đã bỏ qua 2 ảnh/.test(w)));
  });

  test("quá 12 MB: ảnh vượt dung lượng bị bỏ qua", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const big = row("ghi_chu", 0, "image/png", new Uint8Array(13 * 1024 * 1024));
    const stores = makeStores([big, transcriptRow()]);
    assert.equal((await run({ ...stores, fetchImpl: f.impl })).status, 200);
    assert.equal(f.calls[0].body.messages[0].content.filter((p) => p.type === "image_url").length, 0);
  });
});

describe("T114 — kết quả FPT và lưu bản nháp", () => {
  beforeEach(() => resetFptDraftLimitsForTest());
  const ok = (content) => ({ ...makeStores([transcriptRow()]), fetchImpl: fakeFetch({ content }).impl });

  test("JSON hợp lệ: 200, lưu qua kho nháp, có nhãn FPT, link đúng, khóa không nằm trong URL", async () => {
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE), { cho_chua_chac: ["Chữ 'ho' mờ"], canh_bao: ["Thiếu phiếu"] }) });
    const stores = makeStores([transcriptRow()]);
    const result = await run({ ...stores, fetchImpl: f.impl });
    assert.deepEqual(result, { status: 200, body: { ok: true, removedCount: 0, link: "/?ca=CA-001&tab=claude" } });
    const saved = stores.draftStore.saved;
    assert.equal(saved.length, 1);
    assert.equal(saved[0].userId, DOCTOR1.id);
    assert.match(saved[0].payload.banNhap, /Ho khan 3 ngày/);
    assert.equal(saved[0].payload.canhBao[0], FPT_DRAFT_NOTICE);
    assert.ok(saved[0].payload.canhBao.includes("Thiếu phiếu"));
    assert.deepEqual(saved[0].payload.choChuaChac, ["Chữ 'ho' mờ"]);
    assert.equal(f.calls[0].url.includes(KEY), false);
    assert.equal(f.calls[0].options.headers.Authorization, `Bearer ${KEY}`);
  });

  test("JSON nằm trong chữ thường và hàng rào ``` vẫn đọc được", async () => {
    const reply = `Đây là kết quả:\n\`\`\`json\n${jsonReply(draftWith(GOOD_LINE))}\n\`\`\``;
    const result = await run(ok(reply));
    assert.equal(result.status, 200);
  });

  test("chữ thường không JSON: coi cả chữ là ban_nhap; bản nháp đúng khung thì lưu", async () => {
    assert.equal((await run(ok(draftWith(GOOD_LINE)))).status, 200);
  });

  test("chữ hỏng (JSON cụt) hoặc rỗng: 502 câu chung, không lưu, không lặp nội dung", async () => {
    for (const content of ['{"ban_nhap": "Bệnh nhân Nguyen Van A bị', "", "   "]) {
      resetFptDraftLimitsForTest();
      const stores = makeStores([transcriptRow()]);
      const result = await run({ ...stores, fetchImpl: fakeFetch({ content }).impl });
      assert.equal(result.status, 502);
      assert.doesNotMatch(JSON.stringify(result), /Nguyen Van A/);
      assert.equal(stores.draftStore.saved.length, 0);
    }
  });

  test("dòng nguy hiểm (chẩn đoán, liều thuốc) bị bộ lọc bỏ, đếm vào removedCount, không lặp trong lỗi", async () => {
    const bad = ["- Chẩn đoán: viêm phổi [Nguồn: lời thoại]", "- Đang dùng amlodipin 5mg ngày 1 lần [Nguồn: ghi chú]"];
    const stores = makeStores([transcriptRow()]);
    const result = await run({ ...stores, fetchImpl: fakeFetch({ content: jsonReply(draftWith(GOOD_LINE, ...bad)) }).impl });
    assert.equal(result.status, 200);
    assert.ok(result.body.removedCount >= 2);
    const payload = stores.draftStore.saved[0].payload;
    assert.doesNotMatch(payload.banNhap, /viêm phổi|amlodipin/i);
    assert.doesNotMatch(JSON.stringify(payload.canhBao), /viêm phổi|amlodipin/i);
  });

  test("số điện thoại đầy đủ không còn nguyên trong bản lưu", async () => {
    const stores = makeStores([transcriptRow()]);
    await run({ ...stores, fetchImpl: fakeFetch({ content: jsonReply(draftWith("- Liên hệ 0912345678. [Nguồn: lời thoại]")) }).impl });
    assert.doesNotMatch(JSON.stringify(stores.draftStore.saved[0]?.payload ?? {}), /0912345678/);
  });

  test("ghi đè bản nháp cũ: lần 2 lưu thêm một lượt upsert cùng (bác sĩ, ca)", async () => {
    const stores = makeStores([transcriptRow()]);
    const fetchImpl = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) }).impl;
    await run({ ...stores, fetchImpl });
    await run({ ...stores, fetchImpl });
    const [a, b] = stores.draftStore.saved;
    assert.deepEqual([a.userId, a.caseId], [b.userId, b.caseId]);
    assert.equal(stores.draftStore.saved.length, 2);
  });

  test("kho nháp lỗi: 503 câu chung", async () => {
    const stores = makeStores([transcriptRow()]);
    stores.draftStore.upsertDraft = async () => { throw new Error("SECRET-DB"); };
    const result = await run({ ...stores, fetchImpl: fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) }).impl });
    assert.equal(result.status, 503);
    assert.doesNotMatch(JSON.stringify(result), /SECRET-DB/);
  });
});
