// T90: ghi âm Live không treo ở "Đang kết nối..." và huỷ được (chỉ đồ giả, không micro/mạng thật).
import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openSonioxLiveSession } from "../lib/soniox/live-client.js";
import { SONIOX_CONNECT_TIMEOUT_MS } from "../lib/soniox/constants.js";
import { MSG_CONNECT_TIMEOUT, MSG_MIC_DENIED } from "../lib/soniox/live-client-helpers.js";
import {
  abortActiveLiveSession, abortPendingKeyFetch, startGuardedLiveSession,
} from "../hooks/soniox-recorder-helpers.js";
import { CANCEL_CONNECT_BUTTON_CLASS } from "../components/doctor/speech-source-helpers.js";

const ORIG = Object.fromEntries(
  ["navigator", "MediaRecorder", "WebSocket"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
);
const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const setGlobal = (key, value) =>
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Đồ giả micro/MediaRecorder/WebSocket; getUserMedia có thể treo hoặc trả muộn theo grantAfterMs
function setupFakeEnv({ grantAfterMs = 0, never = false, deny = false } = {}) {
  const tracks = []; const sockets = [];
  const makeStream = () => {
    const track = { onended: null, stopped: false, stop() { this.stopped = true; } };
    tracks.push(track);
    return { getTracks: () => [track] };
  };
  const getUserMedia = () => {
    if (never) return new Promise(() => {});
    if (deny) return Promise.reject(new Error("NotAllowedError"));
    return new Promise((resolve) => setTimeout(() => resolve(makeStream()), grantAfterMs));
  };
  class FakeMediaRecorder {
    constructor(stream) { Object.assign(this, { stream, state: "inactive", ondataavailable: null, onerror: null }); }
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; }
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
  }
  setGlobal("navigator", { mediaDevices: { getUserMedia } });
  setGlobal("MediaRecorder", FakeMediaRecorder);
  setGlobal("WebSocket", FakeWebSocket);
  return { tracks, sockets };
}

// Ghi lại mọi callback của phiên để kiểm không có báo lỗi/thành công thừa
function trackCallbacks() {
  const log = { opened: 0, finished: 0, errors: [] };
  return {
    log,
    handlers: {
      onOpen: () => { log.opened += 1; },
      onFinish: () => { log.finished += 1; },
      onError: (message) => log.errors.push(message),
    },
  };
}

afterEach(() => {
  for (const [key, desc] of Object.entries(ORIG)) {
    if (desc) Object.defineProperty(globalThis, key, desc);
    else delete globalThis[key];
  }
});

describe("T90 — ghi âm Live có hạn kết nối và huỷ được", () => {
  test("hạn mặc định 15 giây cho micro và WebSocket CONNECTING", () => {
    assert.equal(SONIOX_CONNECT_TIMEOUT_MS, 15000);
    assert.match(MSG_CONNECT_TIMEOUT, /Chưa kết nối được micro\/máy chủ ghi âm/);
  });

  test("getUserMedia treo quá hạn: báo lỗi thân thiện 1 lần, không mở socket", async () => {
    const env = setupFakeEnv({ never: true });
    const { log, handlers } = trackCallbacks();
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", micTimeoutMs: 20, ...handlers });
    await wait(60);
    assert.deepEqual(log.errors, [MSG_CONNECT_TIMEOUT]);
    assert.equal(log.opened, 0);
    assert.equal(env.sockets.length, 0);
  });

  test("quyền micro đến muộn sau khi hết hạn: track vừa nhận bị stop ngay", async () => {
    const env = setupFakeEnv({ grantAfterMs: 60 });
    const { log, handlers } = trackCallbacks();
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", micTimeoutMs: 20, ...handlers });
    await wait(120);
    assert.deepEqual(log.errors, [MSG_CONNECT_TIMEOUT]);
    assert.equal(env.tracks.length, 1);
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(env.sockets.length, 0);
  });

  test("từ chối quyền micro vẫn báo MSG_MIC_DENIED như cũ", async () => {
    setupFakeEnv({ deny: true });
    const { log, handlers } = trackCallbacks();
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", micTimeoutMs: 50, ...handlers });
    await wait(80);
    assert.deepEqual(log.errors, [MSG_MIC_DENIED]);
  });

  test("WebSocket kẹt CONNECTING quá hạn: đóng socket, gỡ handler, dừng track, báo lỗi", async () => {
    const env = setupFakeEnv();
    const { log, handlers } = trackCallbacks();
    openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", connectTimeoutMs: 20, ...handlers });
    await wait(60);
    const ws = env.sockets[0];
    assert.equal(ws.closeCalls, 1);
    assert.equal(ws.onopen, null);
    assert.equal(env.tracks[0].stopped, true);
    assert.deepEqual(log.errors, [MSG_CONNECT_TIMEOUT]);
    assert.equal(log.opened, 0);
  });

  test("huỷ khi đang chờ quyền micro: dọn sạch, không báo lỗi, quyền đến sau bị tắt", async () => {
    const env = setupFakeEnv({ grantAfterMs: 30 });
    const { log } = trackCallbacks();
    const fetchAbortRef = { current: new AbortController() };
    const keySignal = fetchAbortRef.current.signal;
    const liveSessionRef = {
      current: startGuardedLiveSession({
        temporaryApiKey: "khoa-tam-gia", isActive: () => true,
        onActiveOpen: () => { log.opened += 1; }, onActiveTranscript: () => {},
        onActiveFinish: () => { log.finished += 1; }, onActiveError: (m) => log.errors.push(m),
      }),
    };
    await wait(5);
    // Đúng thứ tự abortRecording() trong hook mà cancelConnecting() gọi tới
    abortPendingKeyFetch(fetchAbortRef);
    abortActiveLiveSession(liveSessionRef);
    await wait(80);
    assert.equal(keySignal.aborted, true);
    assert.equal(liveSessionRef.current, null);
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(env.sockets.length, 0);
    assert.deepEqual(log, { opened: 0, finished: 0, errors: [] });
  });

  test("huỷ khi WebSocket đang CONNECTING: đóng socket, dừng track, không báo lỗi", async () => {
    const env = setupFakeEnv();
    const { log, handlers } = trackCallbacks();
    const session = openSonioxLiveSession({ temporaryApiKey: "khoa-tam-gia", connectTimeoutMs: 30, ...handlers });
    await wait(5);
    session.abort();
    await wait(60);
    assert.equal(env.sockets[0].closeCalls, 1);
    assert.equal(env.tracks[0].stopped, true);
    assert.deepEqual(log, { opened: 0, finished: 0, errors: [] });
  });

  test("luồng thành công không đổi: mở kịp thì không bị hạn kết nối cắt ngang", async () => {
    const env = setupFakeEnv();
    const { log, handlers } = trackCallbacks();
    const session = openSonioxLiveSession({
      temporaryApiKey: "khoa-tam-gia", micTimeoutMs: 200, connectTimeoutMs: 200, ...handlers,
    });
    // Chờ tới khi socket được tạo (không chờ cố định) để máy chậm không làm test chập chờn
    for (let i = 0; i < 100 && env.sockets.length === 0; i += 1) await wait(2);
    env.sockets[0].emitOpen();
    // Chờ quá hạn 200ms: nếu timer kết nối không được xoá khi mở thì sẽ báo lỗi ở đây
    await wait(260);
    assert.equal(log.opened, 1);
    assert.deepEqual(log.errors, []);
    assert.equal(env.tracks[0].stopped, false);
    assert.equal(env.sockets[0].closeCalls, 0);
    session.requestStop();
    assert.equal(env.tracks[0].stopped, true);
    assert.equal(env.sockets[0].sent.at(-1), "");
    session.abort();
  });

  test("hook có cancelConnecting chỉ cho phase connecting, gọi abortRecording (không báo lỗi)", () => {
    const hook = read("hooks/use-soniox-recorder.js");
    assert.match(hook, /const cancelConnecting = useCallback\(\(\) => \{\s*if \(phaseRef\.current !== "connecting"\) return;\s*abortRecording\(\);/);
    assert.match(hook, /return \{[\s\S]*cancelConnecting,[\s\S]*\};/);
    assert.match(read("components/doctor/sources-grid.js"), /onCancelConnecting=\{recorder\.cancelConnecting\}/);
  });

  test("nút \"Huỷ kết nối\" chỉ hiện khi đang kết nối và cao ≥ 44px (min-h-11)", () => {
    const ui = read("components/doctor/speech-source.js");
    assert.match(ui, /phase === "connecting" && onCancelConnecting && \(/);
    assert.match(ui, /onClick=\{onCancelConnecting\} className=\{CANCEL_CONNECT_BUTTON_CLASS\}/);
    assert.ok(ui.includes("Huỷ kết nối"));
    assert.match(CANCEL_CONNECT_BUTTON_CLASS, /(^| )min-h-11( |$)/);
  });
});
