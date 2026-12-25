import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { startGuardedLiveSession } from "../hooks/soniox-recorder-helpers.js";

// Lưu mô tả thuộc tính gốc trên globalThis để khôi phục sạch sau mỗi test
const ORIG = Object.fromEntries(
  ["navigator", "MediaRecorder", "WebSocket"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const setGlobal = (key, value) =>
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });

// Đồ giả micro, MediaRecorder, WebSocket (không mạng, không micro thật)
function setupFakeEnv({ getUserMedia } = {}) {
  const sockets = [];
  class FakeMediaRecorder {
    constructor(stream) { Object.assign(this, { stream, state: "inactive", ondataavailable: null, onerror: null }); }
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; }
  }
  class FakeWebSocket {
    static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
    constructor(url, protocols) {
      Object.assign(this, { url, protocols, readyState: 0, sent: [] });
      this.onopen = this.onmessage = this.onerror = this.onclose = null;
      sockets.push(this);
    }
    send(data) { this.sent.push(data); }
    close() { this.readyState = 3; }
    emitOpen() { this.readyState = 1; this.onopen?.(); }
    emitJson(payload) { this.onmessage?.({ data: JSON.stringify(payload) }); }
  }
  const defaultGUM = async () => {
    const track = { onended: null, stop() {} };
    return { getTracks: () => [track] };
  };
  setGlobal("navigator", { mediaDevices: { getUserMedia: getUserMedia ?? defaultGUM } });
  setGlobal("MediaRecorder", FakeMediaRecorder);
  setGlobal("WebSocket", FakeWebSocket);
  return { sockets };
}

afterEach(() => {
  for (const [key, desc] of Object.entries(ORIG)) {
    if (desc) Object.defineProperty(globalThis, key, desc);
    else delete globalThis[key];
  }
});

// Gom mọi callback onActive* vào một mảng sự kiện để so sánh
function makeCallbacks(isActive) {
  const events = [];
  return {
    events,
    args: {
      temporaryApiKey: "khoa-tam-gia", isActive,
      onActiveOpen: () => events.push(["open"]),
      onActiveTranscript: (t) => events.push(["transcript", t]),
      onActiveFinish: () => events.push(["finish"]),
      onActiveError: (m) => events.push(["error", m]),
    },
  };
}

// Chạy một phiên: mở, nhận chữ, dừng, kết thúc (đủ open, transcript, finish)
async function runFullSession(cb, initialText) {
  const env = setupFakeEnv();
  const session = startGuardedLiveSession({ ...cb.args, initialText });
  await tick();
  const ws = env.sockets[0];
  ws.emitOpen();
  ws.emitJson({ tokens: [{ text: "Ho khan.", is_final: true }] });
  session.requestStop();
  ws.emitJson({ tokens: [], finished: true });
  return session;
}

// Phiên lỗi: micro bị từ chối nên onError chạy
async function runErrorSession(cb) {
  setupFakeEnv({ getUserMedia: async () => { throw new Error("NotAllowedError"); } });
  startGuardedLiveSession({ ...cb.args, initialText: "" });
  await tick();
}

describe("startGuardedLiveSession", () => {
  test("isActive() = true: gọi onActiveOpen, onActiveTranscript, onActiveFinish", async () => {
    const cb = makeCallbacks(() => true);
    await runFullSession(cb, "");
    // LƯU Ý: phiên Live còn phát thêm onTranscript khi chốt (flushPending lúc kết thúc), nên có nhiều sự kiện transcript
    const kinds = cb.events.map((e) => e[0]);
    assert.equal(kinds[0], "open");
    assert.equal(kinds.at(-1), "finish");
    assert.ok(kinds.includes("transcript"));
    assert.equal(cb.events[1][1], "Ho khan.");
  });

  test("isActive() = true: gọi onActiveError khi phiên Live báo lỗi", async () => {
    const cb = makeCallbacks(() => true);
    await runErrorSession(cb);
    assert.equal(cb.events.length, 1);
    assert.equal(cb.events[0][0], "error");
    assert.equal(typeof cb.events[0][1], "string");
  });

  test("isActive() = false (đã đổi sang ca khác): KHÔNG callback nào được gọi", async () => {
    const cb = makeCallbacks(() => false);
    await runFullSession(cb, "");
    assert.deepEqual(cb.events, []);
    await runErrorSession(cb);
    assert.deepEqual(cb.events, []);
  });

  test("isActive() đổi giữa chừng: chỉ sự kiện trước khi đổi ca được chuyển tiếp", async () => {
    let active = true;
    const cb = makeCallbacks(() => active);
    const env = setupFakeEnv();
    startGuardedLiveSession({ ...cb.args, initialText: "" });
    await tick();
    const ws = env.sockets[0];
    ws.emitOpen();
    active = false;
    ws.emitJson({ tokens: [{ text: "Ca khác.", is_final: true }] });
    assert.deepEqual(cb.events.map((e) => e[0]), ["open"]);
  });

  test("initialText null hoặc undefined được đổi thành chuỗi rỗng", async () => {
    for (const initialText of [null, undefined]) {
      const cb = makeCallbacks(() => true);
      await runFullSession(cb, initialText);
      assert.equal(cb.events.find((e) => e[0] === "transcript")[1], "Ho khan.");
    }
  });

  test("initialText có giá trị được ghép trước phần chữ mới", async () => {
    const cb = makeCallbacks(() => true);
    await runFullSession(cb, "Ghi chú cũ");
    assert.equal(cb.events.find((e) => e[0] === "transcript")[1], "Ghi chú cũ\nHo khan.");
  });
});
