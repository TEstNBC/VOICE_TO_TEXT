import { describe, test, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { openSonioxLiveSession } from "../lib/soniox/live-client.js";
import { SONIOX_FINISH_TIMEOUT_MS } from "../lib/soniox/constants.js";
import { MSG_WS_INTERRUPTED } from "../lib/soniox/live-client-helpers.js";

// Lưu mô tả thuộc tính gốc trên globalThis để khôi phục sạch sau mỗi test
const ORIG = Object.fromEntries(
  ["navigator", "MediaRecorder", "WebSocket"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const setGlobal = (key, value) =>
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });

// Tạo đồ giả cho micro, MediaRecorder và WebSocket (không mạng, không micro thật)
function setupFakeEnv({ getUserMedia, WebSocketCtor } = {}) {
  const tracks = []; const recorders = []; const sockets = [];

  class FakeMediaRecorder {
    constructor(stream) {
      Object.assign(this, { stream, state: "inactive", ondataavailable: null, onerror: null, stopCalls: 0 });
      recorders.push(this);
    }
    start() { this.state = "recording"; }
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
  setGlobal("WebSocket", WebSocketCtor ?? FakeWebSocket);
  return { tracks, recorders, sockets };
}

// Mở phiên với bộ đếm callback gọn để dùng lại cho từng ca kiểm thử
function openTracked() {
  const state = { transcripts: [], errors: [], opened: 0, finishCalls: 0 };
  const session = openSonioxLiveSession({
    temporaryApiKey: "khoa-tam-gia",
    onOpen: () => { state.opened += 1; },
    onTranscript: (t) => state.transcripts.push(t),
    onFinish: () => { state.finishCalls += 1; },
    onError: (m) => state.errors.push(m),
  });
  return { session, state };
}

afterEach(() => {
  mock.timers.reset();
  for (const [key, desc] of Object.entries(ORIG)) {
    if (desc) Object.defineProperty(globalThis, key, desc);
    else delete globalThis[key];
  }
});

describe("openSonioxLiveSession – các nhánh biên", () => {
  test("abort() trước khi getUserMedia trả về: dừng track vừa xin, không mở socket/recorder hay gọi callback", async () => {
    let resolveGUM;
    const env = setupFakeEnv({ getUserMedia: () => new Promise((r) => { resolveGUM = r; }) });
    const { session, state } = openTracked();
    await tick();
    session.abort();
    // Giải phóng Promise getUserMedia sau khi đã abort để kiểm tra micro được tắt ngay
    const lateTrack = { onended: null, stopped: false, stop() { this.stopped = true; } };
    resolveGUM({ getTracks: () => [lateTrack] });
    await tick();
    assert.equal(lateTrack.stopped, true);
    assert.equal(env.sockets.length, 0);
    assert.equal(env.recorders.length, 0);
    assert.equal(state.opened + state.finishCalls + state.transcripts.length + state.errors.length, 0);
  });

  test("track.onended khi socket đang mở: kết thúc êm qua handleMediaEnded, giữ văn bản và gọi onFinish", async () => {
    const env = setupFakeEnv();
    const { state } = openTracked();
    await tick();
    env.sockets[0].emitOpen();
    env.sockets[0].emitJson({ tokens: [{ text: "Đau ngực nhẹ", is_final: false }] });
    env.tracks[0].onended();
    assert.deepEqual(state.errors, []);
    assert.equal(state.finishCalls, 1);
    assert.equal(state.transcripts.length, 2);
    assert.equal(state.transcripts.at(-1), "Đau ngực nhẹ");
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(env.sockets[0].closeCalls, 1);
  });

  test("recorder.onerror giữa chừng: kết thúc êm như track.onended, không báo lỗi và giữ văn bản", async () => {
    const env = setupFakeEnv();
    const { state } = openTracked();
    await tick();
    env.sockets[0].emitOpen();
    env.sockets[0].emitJson({ tokens: [{ text: "Khó thở khi gắng sức", is_final: false }] });
    env.recorders[0].onerror();
    assert.deepEqual(state.errors, []);
    assert.equal(state.finishCalls, 1);
    assert.equal(state.transcripts.length, 2);
    assert.equal(state.transcripts.at(-1), "Khó thở khi gắng sức");
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(env.sockets[0].closeCalls, 1);
  });

  test("requestStop() khi socket chưa OPEN (còn CONNECTING): kết thúc ngay, dừng track và đóng socket", async () => {
    const env = setupFakeEnv();
    const { session, state } = openTracked();
    await tick();
    assert.equal(env.sockets[0].readyState, 0);
    session.requestStop();
    assert.deepEqual(state.errors, []);
    assert.equal(state.finishCalls, 1);
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(env.sockets[0].closeCalls, 1);
    assert.equal(env.sockets[0].sent.length, 0);
  });

  test("ws.onclose khi đang stopping: kết thúc êm, không báo MSG_WS_INTERRUPTED", async () => {
    const env = setupFakeEnv();
    const { session, state } = openTracked();
    await tick();
    env.sockets[0].emitOpen();
    session.requestStop();
    env.sockets[0].onclose();
    assert.deepEqual(state.errors, []);
    assert.equal(state.finishCalls, 1);
    assert.equal(env.sockets[0].closeCalls, 1);
  });

  test("hết thời gian chờ kết thúc (SONIOX_FINISH_TIMEOUT_MS): gọi onFinish đúng 1 lần và đóng socket", async () => {
    const env = setupFakeEnv();
    const { session, state } = openTracked();
    await tick();
    env.sockets[0].emitOpen();
    // Bật giả lập setTimeout sau khi phiên đã mở để tránh chặn hàm tick() ở trên
    mock.timers.enable({ apis: ["setTimeout"] });
    session.requestStop();
    assert.equal(state.finishCalls, 0);
    mock.timers.tick(SONIOX_FINISH_TIMEOUT_MS);
    assert.deepEqual(state.errors, []);
    assert.equal(state.finishCalls, 1);
    assert.equal(env.sockets[0].closeCalls, 1);
  });

  test("new WebSocket ném lỗi: báo đúng MSG_WS_INTERRUPTED và dừng track micro", async () => {
    class ThrowingWebSocket {
      constructor() { throw new Error("ws-init-failed"); }
    }
    const env = setupFakeEnv({ WebSocketCtor: ThrowingWebSocket });
    const { state } = openTracked();
    await tick();
    assert.deepEqual(state.errors, [MSG_WS_INTERRUPTED]);
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(state.finishCalls, 0);
    assert.equal(state.opened, 0);
  });

  test("abort() khi đang có token tạm: flushPending gọi onTranscript để chốt văn bản đã nhận", async () => {
    const env = setupFakeEnv();
    const { session, state } = openTracked();
    await tick();
    env.sockets[0].emitOpen();
    env.sockets[0].emitJson({ tokens: [{ text: "Đau bụng ", is_final: true }, { text: "vùng thượng vị", is_final: false }] });
    assert.equal(state.transcripts.length, 1);
    session.abort();
    // Hành vi có chủ ý của live-client: abort() gọi flushPending() và bắn onTranscript lần chốt để giữ văn bản đã nhận, không phải lỗi
    assert.equal(state.transcripts.length, 2);
    assert.equal(state.transcripts.at(-1), "Đau bụng vùng thượng vị");
    assert.deepEqual(state.errors, []);
    assert.equal(state.finishCalls, 0);
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(env.sockets[0].closeCalls, 1);
  });
});
