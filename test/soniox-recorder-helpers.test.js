import { describe, test, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  abortActiveLiveSession, abortPendingKeyFetch, appendStreamedTranscript,
  requestSonioxSessionKey, resetRecorderTimers, startDemoTranscriptTimer,
} from "../hooks/soniox-recorder-helpers.js";
import { DEMO_STREAM_INTERVAL_MS } from "../lib/soniox/demo-stream.js";

// Lưu mô tả fetch gốc để khôi phục sạch sau mỗi test
const ORIG_FETCH = Object.getOwnPropertyDescriptor(globalThis, "fetch");
const setFetch = (fn) =>
  Object.defineProperty(globalThis, "fetch", { value: fn, configurable: true, writable: true });

// fetch giả: ghi lại lời gọi, trả phản hồi theo { ok, json }
function fakeFetch({ ok = true, json = {}, jsonThrows = false, throws = false } = {}) {
  const calls = [];
  setFetch(async (url, init) => {
    calls.push({ url, init });
    if (throws) throw new Error("mạng lỗi");
    return { ok, json: async () => { if (jsonThrows) throw new Error("không phải JSON"); return json; } };
  });
  return calls;
}

afterEach(() => {
  mock.timers.reset();
  if (ORIG_FETCH) Object.defineProperty(globalThis, "fetch", ORIG_FETCH);
  else delete globalThis.fetch;
});

describe("requestSonioxSessionKey", () => {
  test("gọi POST /api/soniox-key đúng header, body và truyền signal", async () => {
    const calls = fakeFetch({ json: { mode: "demo" } });
    const { signal } = new AbortController();
    await requestSonioxSessionKey("CA-001", signal);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/soniox-key");
    assert.equal(calls[0].init.method, "POST");
    assert.deepEqual(calls[0].init.headers, { "Content-Type": "application/json" });
    assert.equal(calls[0].init.body, JSON.stringify({ caseId: "CA-001" }));
    assert.equal(calls[0].init.signal, signal);
  });

  test("mode demo: trả ok và mode demo", async () => {
    fakeFetch({ json: { mode: "demo" } });
    assert.deepEqual(await requestSonioxSessionKey("CA-001"), { ok: true, mode: "demo" });
  });

  test("mode live có khóa chuỗi: trả temporaryApiKey", async () => {
    fakeFetch({ json: { mode: "live", temporaryApiKey: "khoa-tam-gia" } });
    assert.deepEqual(await requestSonioxSessionKey("CA-001"), {
      ok: true, mode: "live", temporaryApiKey: "khoa-tam-gia",
    });
  });

  test("mode live thiếu khóa hoặc khóa không phải chuỗi: báo phản hồi không hợp lệ", async () => {
    for (const json of [{ mode: "live" }, { mode: "live", temporaryApiKey: 123 }, { mode: "khac" }, {}]) {
      fakeFetch({ json });
      const result = await requestSonioxSessionKey("CA-001");
      assert.equal(result.ok, false);
      assert.equal(result.aborted, false);
      assert.match(result.error, /Phản hồi cấu hình .* không hợp lệ/);
    }
  });

  test("response.ok=false: lấy error từ phản hồi", async () => {
    fakeFetch({ ok: false, json: { error: "Chưa đăng nhập." } });
    assert.deepEqual(await requestSonioxSessionKey("CA-001"), {
      ok: false, aborted: false, error: "Chưa đăng nhập.",
    });
  });

  test("response.ok=false và phản hồi không có JSON: dùng thông báo mặc định", async () => {
    fakeFetch({ ok: false, jsonThrows: true });
    assert.deepEqual(await requestSonioxSessionKey("CA-001"), {
      ok: false, aborted: false, error: "Không thể bắt đầu ghi âm lúc này.",
    });
  });

  test("fetch ném lỗi: aborted theo signal (đã abort / chưa abort / không có signal)", async () => {
    fakeFetch({ throws: true });
    const aborted = new AbortController(); aborted.abort();
    const r1 = await requestSonioxSessionKey("CA-001", aborted.signal);
    const r2 = await requestSonioxSessionKey("CA-001", new AbortController().signal);
    const r3 = await requestSonioxSessionKey("CA-001");
    assert.equal(r1.ok, false);
    assert.equal(r1.aborted, true);
    assert.equal(r2.aborted, false);
    assert.equal(r3.aborted, false);
    assert.match(r2.error, /Không kết nối được tới máy chủ/);
  });
});

describe("appendStreamedTranscript", () => {
  test("có baseText: nối sau một dấu xuống dòng", () => {
    assert.equal(appendStreamedTranscript("Ghi chú cũ", "ho khan"), "Ghi chú cũ\nho khan");
  });
  test("baseText rỗng hoặc không có: chỉ trả phần đang phát", () => {
    assert.equal(appendStreamedTranscript("", "ho khan"), "ho khan");
    assert.equal(appendStreamedTranscript(undefined, "ho khan"), "ho khan");
  });
});

describe("resetRecorderTimers / abortPendingKeyFetch / abortActiveLiveSession", () => {
  test("resetRecorderTimers: xóa cả hai bộ hẹn giờ và đặt lại null", () => {
    mock.timers.enable({ apis: ["setInterval"] });
    let fired = 0;
    const seconds = setInterval(() => { fired += 1; }, 10);
    const demo = setInterval(() => { fired += 1; }, 10);
    const ref = { current: { seconds, demo } };
    resetRecorderTimers(ref);
    assert.deepEqual(ref.current, { seconds: null, demo: null });
    mock.timers.tick(100);
    assert.equal(fired, 0);
  });

  test("abortPendingKeyFetch: abort() rồi đặt null; current rỗng thì không lỗi", () => {
    const controller = new AbortController();
    const ref = { current: controller };
    abortPendingKeyFetch(ref);
    assert.equal(controller.signal.aborted, true);
    assert.equal(ref.current, null);
    assert.doesNotThrow(() => abortPendingKeyFetch(ref));
  });

  test("abortActiveLiveSession: đặt current=null TRƯỚC khi abort(), chỉ abort 1 lần", () => {
    let calls = 0; let currentWhenAborted = "chưa gọi";
    const ref = { current: null };
    ref.current = { abort() { calls += 1; currentWhenAborted = ref.current; abortActiveLiveSession(ref); } };
    abortActiveLiveSession(ref);
    assert.equal(calls, 1);
    assert.equal(currentWhenAborted, null);
    assert.doesNotThrow(() => abortActiveLiveSession({ current: null }));
  });
});

describe("startDemoTranscriptTimer", () => {
  // Lời mẫu 10 từ => 3 cụm (4 + 4 + 2 từ)
  const SPEECH = "một hai ba bốn năm sáu bảy tám chín mười";
  const setup = (overrides = {}) => {
    mock.timers.enable({ apis: ["setInterval"] });
    const chunks = []; let completed = 0;
    const id = startDemoTranscriptTimer({
      initialText: "Ghi chú cũ  \n", sampleSpeech: SPEECH, isActive: () => true,
      onChunk: (t) => chunks.push(t), onComplete: () => { completed += 1; }, ...overrides,
    });
    return { id, chunks, completed: () => completed };
  };

  test("phát từng cụm, gộp cộng dồn sau initialText đã trimEnd", () => {
    const { id, chunks } = setup();
    for (let i = 0; i < 3; i += 1) mock.timers.tick(DEMO_STREAM_INTERVAL_MS);
    assert.deepEqual(chunks, [
      "Ghi chú cũ\nmột hai ba bốn",
      "Ghi chú cũ\nmột hai ba bốn năm sáu bảy tám",
      "Ghi chú cũ\nmột hai ba bốn năm sáu bảy tám chín mười",
    ]);
    clearInterval(id);
  });

  test("không có initialText: văn bản không có dòng đầu thừa", () => {
    const { id, chunks } = setup({ initialText: undefined });
    mock.timers.tick(DEMO_STREAM_INTERVAL_MS);
    assert.deepEqual(chunks, ["một hai ba bốn"]);
    clearInterval(id);
  });

  test("hết cụm: tick thứ 4 gọi onComplete, chưa gọi trước đó", () => {
    const { id, chunks, completed } = setup();
    for (let i = 0; i < 3; i += 1) mock.timers.tick(DEMO_STREAM_INTERVAL_MS);
    assert.equal(completed(), 0);
    mock.timers.tick(DEMO_STREAM_INTERVAL_MS);
    assert.equal(completed(), 1);
    assert.equal(chunks.length, 3);
    clearInterval(id);
  });

  test("isActive() = false: không gọi onChunk lẫn onComplete", () => {
    const { id, chunks, completed } = setup({ isActive: () => false });
    for (let i = 0; i < 6; i += 1) mock.timers.tick(DEMO_STREAM_INTERVAL_MS);
    assert.equal(chunks.length, 0);
    assert.equal(completed(), 0);
    clearInterval(id);
  });
});
