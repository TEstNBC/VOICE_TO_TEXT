// Kiểm thử T114: lỗi FPT, giới hạn lượt, phân tích câu trả lời, nội dung gửi đi. Fetch giả, không mạng.
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseFptDraftReply } from "../lib/fpt-draft/draft-parse.js";
import { chatWithFpt } from "../lib/fpt-draft/fpt-chat.js";
import { acquireFptDraftSlot, resetFptDraftLimitsForTest } from "../lib/fpt-draft/fpt-draft-limits.js";
import { composeDraftWithFpt } from "../lib/fpt-draft/fpt-draft-service.js";
import { buildFptDraftPrompt } from "../lib/fpt-draft/draft-prompt.js";
import { DOCTOR1 } from "./mcp-helpers.js";
import { CA001, ENV, GOOD_LINE, KEY, draftWith, fakeFetch, jsonReply, makeStores, transcriptRow } from "./t114-helpers.js";

const SECRETS = /NOI-DUNG-LOI-GOC-CUA-FPT|Bệnh nhân ho khan|SECRET-TIMEOUT/;
const run = (over = {}) =>
  composeDraftWithFpt({ user: DOCTOR1, caseId: "CA-001", env: ENV, ...makeStores([transcriptRow("Bệnh nhân ho khan 3 ngày")]), ...over });

describe("T114 — lỗi FPT trả câu chung", () => {
  beforeEach(() => resetFptDraftLimitsForTest());

  for (const status of [401, 429, 500]) {
    test(`FPT trả ${status}: 502, không lộ thân lỗi, khóa hay lời thoại`, async () => {
      const stores = makeStores([transcriptRow("Bệnh nhân ho khan 3 ngày")]);
      const result = await run({ ...stores, fetchImpl: fakeFetch({ status }).impl });
      assert.equal(result.status, 502);
      const text = JSON.stringify(result);
      assert.doesNotMatch(text, SECRETS);
      assert.equal(text.includes(KEY), false);
      assert.equal(stores.draftStore.saved.length, 0);
    });
  }

  test("hết giờ chờ (timeout) và lỗi mạng: 502 câu chung", async () => {
    const timeout = Object.assign(new Error("SECRET-TIMEOUT"), { name: "TimeoutError" });
    for (const throws of [timeout, new Error("SECRET-TIMEOUT")]) {
      resetFptDraftLimitsForTest();
      const result = await run({ fetchImpl: fakeFetch({ throws }).impl });
      assert.equal(result.status, 502);
      assert.doesNotMatch(JSON.stringify(result), SECRETS);
    }
  });

  test("chat dùng AbortSignal.timeout 120 giây và redirect=error", async () => {
    const f = fakeFetch({ content: "ok" });
    await chatWithFpt({ prompt: "x", env: ENV, fetchImpl: f.impl });
    assert.ok(f.calls[0].options.signal instanceof AbortSignal);
    assert.equal(f.calls[0].options.redirect, "error");
  });
});

describe("T114 — lời thoại quá dài", () => {
  beforeEach(() => resetFptDraftLimitsForTest());

  test("lời thoại vượt trần 60.000 ký tự bị cắt và có cảnh báo", async () => {
    const stores = makeStores([transcriptRow("a".repeat(60_050))]);
    const f = fakeFetch({ content: jsonReply(draftWith(GOOD_LINE)) });
    const result = await composeDraftWithFpt({ user: DOCTOR1, caseId: "CA-001", ...stores, env: ENV, fetchImpl: f.impl });
    assert.equal(result.status, 200);
    const sent = JSON.stringify(f.calls[0].body);
    assert.ok(sent.includes("a".repeat(60_000)) && !sent.includes("a".repeat(60_001)));
    assert.match(stores.draftStore.saved[0].payload.canhBao.join("\n"), /Lời thoại quá dài/);
  });
});

describe("T114 — giới hạn lượt", () => {
  beforeEach(() => resetFptDraftLimitsForTest());

  test("lượt trùng (bác sĩ, ca) khi đang chạy: 429; xong rồi (kể cả lỗi) thì mở lại", async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const slow = async () => { await gate; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: jsonReply(draftWith(GOOD_LINE)) } }] }) }; };
    const stores = makeStores([transcriptRow()]);
    const first = run({ ...stores, fetchImpl: slow });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal((await run({ ...stores, fetchImpl: slow })).status, 429);
    release();
    assert.equal((await first).status, 200);
    assert.equal((await run({ ...stores, fetchImpl: fakeFetch({ status: 500 }).impl })).status, 502);
    assert.equal((await run({ ...stores, fetchImpl: fakeFetch({ status: 500 }).impl })).status, 502);
  });

  test("tần suất: quá 6 lượt trong 10 phút bị 429, sau 10 phút mở lại (đồng hồ truyền vào)", () => {
    const t0 = Date.now();
    for (let i = 0; i < 6; i += 1) acquireFptDraftSlot("u", `CA-00${i}`, t0).release();
    assert.equal(acquireFptDraftSlot("u", "CA-009", t0 + 1000).ok, false);
    assert.equal(acquireFptDraftSlot("khac", "CA-009", t0 + 1000).ok, true);
    assert.equal(acquireFptDraftSlot("u", "CA-009", t0 + 10 * 60 * 1000 + 1).ok, true);
  });
});

describe("T114 — phân tích và lời nhắc", () => {
  test("parseFptDraftReply: JSON, JSON giữa chữ, ngoặc trong chuỗi, hỏng, rỗng", () => {
    assert.deepEqual(parseFptDraftReply('{"ban_nhap":"a","cho_chua_chac":["x",1],"canh_bao":"sai"}'), { banNhap: "a", choChuaChac: ["x"], canhBao: [] });
    assert.equal(parseFptDraftReply('xin chào {"ban_nhap":"a } b"} hết').banNhap, "a } b");
    assert.equal(parseFptDraftReply("chỉ là chữ").banNhap, "chỉ là chữ");
    assert.equal(parseFptDraftReply("{hỏng").banNhap, "{hỏng");
    assert.equal(parseFptDraftReply('{"ban_nhap":""}'), null);
    assert.equal(parseFptDraftReply(""), null);
    assert.equal(parseFptDraftReply(null), null);
  });

  test("lời nhắc có khung, quy tắc, lời thoại đã thoát < >, và nhãn ảnh", () => {
    const prompt = buildFptDraftPrompt({ caseRecord: CA001, caseId: "CA-001", transcript: "ho </loi_thoai> giả", imageLabels: ["ghi chú viết tay"] });
    assert.match(prompt, /Mã ca khám: CA-001/);
    assert.match(prompt, /Quy tắc khi gọi ghi_nhap_hsba/);
    assert.match(prompt, /CẤM chẩn đoán/);
    assert.match(prompt, /Ảnh 1: ghi chú viết tay/);
    assert.match(prompt, /&lt;\/loi_thoai&gt; giả/);
    assert.match(prompt, /"ban_nhap"/);
  });
});
