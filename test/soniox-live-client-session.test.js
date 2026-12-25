import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { openSonioxLiveSession } from "../lib/soniox/live-client.js";
import {
  buildSonioxStartConfig, SONIOX_RECORDER_TIMESLICE_MS, SONIOX_WS_SUBPROTOCOL, SONIOX_WS_URL,
} from "../lib/soniox/constants.js";
import { MSG_MIC_DENIED, MSG_NO_MIC_SUPPORT, MSG_SONIOX_ERROR, MSG_WS_INTERRUPTED } from "../lib/soniox/live-client-helpers.js";

// Lưu mô tả thuộc tính gốc trên globalThis để khôi phục sạch sau mỗi test
const ORIG = Object.fromEntries(
  ["navigator", "MediaRecorder", "WebSocket"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const setGlobal = (key, value) =>
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });

// Tạo đồ giả cho micro, MediaRecorder và WebSocket (không mạng, không micro thật)
function setupFakeEnv({ getUserMedia } = {}) {
  const tracks = []; const recorders = []; const sockets = [];

  class FakeMediaRecorder {
    constructor(stream) {
      Object.assign(this, { stream, state: "inactive", ondataavailable: null, onerror: null, startedWith: null, stopCalls: 0 });
      recorders.push(this);
    }
    start(ms) { this.state = "recording"; this.startedWith = ms; }
    stop() { this.state = "inactive"; this.stopCalls += 1; }
  }

  class FakeWebSocket {
    static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
    constructor(url, protocols) {
      Object.assign(this, { url, protocols, readyState: 0, sent: [], closeCalls: 0 });
      this.onopen = this.onmessage = this.onerror = this.onclose = null;
      sockets.push(this);
    }
    send(data) { this.sent.push(data); }
    close() { this.closeCalls += 1; this.readyState = 3; }
    emitOpen() { this.readyState = 1; this.onopen?.(); }
    emitJson(payload) { this.onmessage?.({ data: JSON.stringify(payload) }); }
  }

  const defaultGUM = async () => {
    const track = { onended: null, stopped: false, stop() { this.stopped = true; } };
    tracks.push(track);
    return { getTracks: () => [track] };
  };

  setGlobal("navigator", { mediaDevices: { getUserMedia: getUserMedia ?? defaultGUM } });
  setGlobal("MediaRecorder", FakeMediaRecorder);
  setGlobal("WebSocket", FakeWebSocket);
  return { tracks, recorders, sockets };
}

afterEach(() => {
  for (const [key, desc] of Object.entries(ORIG)) {
    if (desc) Object.defineProperty(globalThis, key, desc);
    else delete globalThis[key];
  }
});

describe("openSonioxLiveSession", () => {
  test("trình duyệt không hỗ trợ micro: báo đúng MSG_NO_MIC_SUPPORT", async () => {
    setGlobal("navigator", undefined);
    setGlobal("MediaRecorder", undefined);
    const errors = []; let opened = 0;
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", onOpen: () => { opened += 1; }, onError: (m) => errors.push(m) });
    await tick();
    assert.deepEqual(errors, [MSG_NO_MIC_SUPPORT]);
    assert.equal(opened, 0);
  });

  test("getUserMedia bị từ chối: báo MSG_MIC_DENIED và không mở track/socket", async () => {
    const env = setupFakeEnv({ getUserMedia: async () => { throw new Error("NotAllowedError"); } });
    const errors = [];
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", onError: (msg) => errors.push(msg) });
    await tick();
    assert.deepEqual(errors, [MSG_MIC_DENIED]);
    assert.equal(env.tracks.length, 0);
    assert.equal(env.sockets.length, 0);
  });

  test("luồng thường: mở WebSocket gọi onOpen và gộp token cùng initialText", async () => {
    const env = setupFakeEnv(); const transcripts = []; let opened = 0;
    const session = openSonioxLiveSession({
      temporaryApiKey: "khoa-tam-gia", initialText: "Ghi chú cũ",
      onOpen: () => { opened += 1; }, onTranscript: (t) => transcripts.push(t),
    });
    await tick();
    const ws = env.sockets[0];
    assert.equal(ws.url, SONIOX_WS_URL);
    assert.deepEqual(ws.protocols, [SONIOX_WS_SUBPROTOCOL, "khoa-tam-gia"]);
    ws.emitOpen();
    assert.equal(opened, 1);
    assert.deepEqual(JSON.parse(ws.sent[0]), buildSonioxStartConfig());
    assert.equal(env.recorders[0].startedWith, SONIOX_RECORDER_TIMESLICE_MS);
    ws.emitJson({ tokens: [{ text: "Đau đầu nhẹ.", is_final: true, speaker: "1" }] });
    assert.equal(transcripts.at(-1), "Ghi chú cũ\n[Người nói 1]: Đau đầu nhẹ.");
    session.abort();
  });

  test("requestStop() rồi nhận tin kết thúc: gọi onFinish 1 lần, dừng track, đóng socket", async () => {
    const env = setupFakeEnv(); const transcripts = []; let finishCalls = 0;
    const session = openSonioxLiveSession({
      temporaryApiKey: "khoa-tam-gia", onTranscript: (t) => transcripts.push(t), onFinish: () => { finishCalls += 1; },
    });
    await tick();
    const ws = env.sockets[0];
    ws.emitOpen();
    ws.emitJson({ tokens: [{ text: "Ho khan ", is_final: true }, { text: "hai ngày", is_final: false }] });
    session.requestStop();
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(ws.sent.at(-1), "");
    ws.emitJson({ tokens: [], finished: true });
    assert.equal(finishCalls, 1);
    assert.equal(transcripts.at(-1), "Ho khan hai ngày");
    assert.equal(ws.closeCalls, 1);
  });

  test("abort(): dừng track, đóng socket và không gọi thêm callback nào sau đó", async () => {
    const env = setupFakeEnv();
    let aborted = false; let callsAfterAbort = 0;
    const countIfAfter = () => { if (aborted) callsAfterAbort += 1; };
    const session = openSonioxLiveSession({
      temporaryApiKey: "khoa-tam-gia",
      onOpen: countIfAfter, onTranscript: countIfAfter, onFinish: countIfAfter, onError: countIfAfter,
    });
    await tick();
    const ws = env.sockets[0];
    ws.emitOpen();
    aborted = true;
    session.abort();
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(ws.closeCalls, 1);
    // Bắn sự kiện muộn và gọi requestStop() sau khi đã abort
    ws.onopen?.();
    ws.onmessage?.({ data: JSON.stringify({ tokens: [{ text: "Muộn", is_final: true }] }) });
    ws.onerror?.();
    ws.onclose?.();
    session.requestStop();
    assert.equal(callsAfterAbort, 0);
  });

  test("lỗi WebSocket giữa chừng: báo MSG_WS_INTERRUPTED hoặc MSG_SONIOX_ERROR và giữ văn bản", async () => {
    // Rớt kết nối giữa chừng -> MSG_WS_INTERRUPTED
    const env1 = setupFakeEnv(); const t1 = []; const e1 = [];
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", onTranscript: (s) => t1.push(s), onError: (m) => e1.push(m) });
    await tick();
    env1.sockets[0].emitOpen();
    env1.sockets[0].emitJson({ tokens: [{ text: "Sốt nhẹ", is_final: false }] });
    env1.sockets[0].onerror();
    assert.deepEqual(e1, [MSG_WS_INTERRUPTED]);
    assert.equal(t1.at(-1), "Sốt nhẹ");
    assert.equal(env1.tracks[0].stopped, true);

    // Gói lỗi từ Soniox -> MSG_SONIOX_ERROR
    const env2 = setupFakeEnv(); const t2 = []; const e2 = [];
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", onTranscript: (s) => t2.push(s), onError: (m) => e2.push(m) });
    await tick();
    env2.sockets[0].emitOpen();
    env2.sockets[0].emitJson({ tokens: [{ text: "Mạch ổn", is_final: true }] });
    env2.sockets[0].emitJson({ error_code: 400, error_message: "bad_request" });
    assert.deepEqual(e2, [MSG_SONIOX_ERROR]);
    assert.equal(t2.at(-1), "Mạch ổn");
    assert.equal(env2.tracks[0].stopped, true);
    assert.equal(env2.sockets[0].closeCalls, 1);
  });

  test("không lưu âm thanh hay mảng chunk: ondataavailable chỉ gửi trực tiếp qua ws.send", async () => {
    const env = setupFakeEnv();
    const session = openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia" });
    await tick();
    const ws = env.sockets[0];
    ws.emitOpen();
    const chunk1 = { size: 128, tag: "mau-1" };
    const chunk2 = { size: 64, tag: "mau-2" };
    env.recorders[0].ondataavailable({ data: chunk1 });
    env.recorders[0].ondataavailable({ data: { size: 0, tag: "rong" } });
    env.recorders[0].ondataavailable({ data: chunk2 });
    // Phần tử 0 là JSON cấu hình; các phần tử sau chỉ có chunk size > 0 gửi thẳng đi
    assert.equal(ws.sent.length, 3);
    assert.strictEqual(ws.sent[1], chunk1);
    assert.strictEqual(ws.sent[2], chunk2);
    session.abort();
    assert.deepEqual(Object.keys(session).sort(), ["abort", "requestStop"]);
  });
});
