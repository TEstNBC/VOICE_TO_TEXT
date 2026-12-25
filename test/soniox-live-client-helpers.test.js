import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  isMicSupported,
  releaseMedia,
  detachAndCloseSocket,
} from "../lib/soniox/live-client-helpers.js";

// Lưu mô tả thuộc tính gốc trên globalThis để khôi phục sạch sau mỗi test
const ORIG_NAVIGATOR = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const ORIG_RECORDER = Object.getOwnPropertyDescriptor(globalThis, "MediaRecorder");
const ORIG_WS = Object.getOwnPropertyDescriptor(globalThis, "WebSocket");

const setGlobal = (key, value) =>
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });

function restoreGlobal(key, descriptor) {
  if (descriptor) Object.defineProperty(globalThis, key, descriptor);
  else delete globalThis[key];
}

afterEach(() => {
  restoreGlobal("navigator", ORIG_NAVIGATOR);
  restoreGlobal("MediaRecorder", ORIG_RECORDER);
  restoreGlobal("WebSocket", ORIG_WS);
});

describe("isMicSupported", () => {
  test("trả về false khi thiếu navigator, mediaDevices/getUserMedia hoặc MediaRecorder", () => {
    setGlobal("navigator", undefined);
    setGlobal("MediaRecorder", function FakeRecorder() {});
    assert.equal(isMicSupported(), false);

    setGlobal("navigator", {});
    assert.equal(isMicSupported(), false);

    setGlobal("navigator", { mediaDevices: {} });
    assert.equal(isMicSupported(), false);

    setGlobal("navigator", { mediaDevices: { getUserMedia: () => {} } });
    setGlobal("MediaRecorder", undefined);
    assert.equal(isMicSupported(), false);
  });

  test("trả về true khi có đủ getUserMedia và MediaRecorder", () => {
    setGlobal("navigator", { mediaDevices: { getUserMedia: () => {} } });
    setGlobal("MediaRecorder", function FakeRecorder() {});
    assert.equal(isMicSupported(), true);
  });
});

describe("releaseMedia", () => {
  test("gỡ handler và gọi stop() khi recorder không ở trạng thái inactive", () => {
    let stopCalls = 0;
    const recorder = {
      state: "recording",
      ondataavailable: () => {},
      onerror: () => {},
      stop() { stopCalls += 1; },
    };
    releaseMedia(recorder, null);
    assert.equal(recorder.ondataavailable, null);
    assert.equal(recorder.onerror, null);
    assert.equal(stopCalls, 1);
  });

  test("không gọi stop() khi recorder đã inactive nhưng vẫn gỡ handler", () => {
    let stopCalls = 0;
    const recorder = {
      state: "inactive",
      ondataavailable: () => {},
      onerror: () => {},
      stop() { stopCalls += 1; },
    };
    releaseMedia(recorder, null);
    assert.equal(recorder.ondataavailable, null);
    assert.equal(recorder.onerror, null);
    assert.equal(stopCalls, 0);
  });

  test("nuốt lỗi nếu recorder.stop() ném ngoại lệ", () => {
    const recorder = {
      state: "recording",
      ondataavailable: () => {},
      onerror: () => {},
      stop() { throw new Error("lỗi giả khi dừng recorder"); },
    };
    assert.doesNotThrow(() => releaseMedia(recorder, null));
    assert.equal(recorder.ondataavailable, null);
    assert.equal(recorder.onerror, null);
  });

  test("gỡ onended và dừng toàn bộ track của stream, chịu được null/undefined", () => {
    const tracks = [1, 2].map(() => ({
      onended: () => {},
      stopped: false,
      stop() { this.stopped = true; },
    }));
    releaseMedia(null, { getTracks: () => tracks });
    for (const track of tracks) {
      assert.equal(track.onended, null);
      assert.equal(track.stopped, true);
    }
    assert.doesNotThrow(() => releaseMedia(null, null));
    assert.doesNotThrow(() => releaseMedia(undefined, undefined));
  });
});

describe("detachAndCloseSocket", () => {
  const WS_STATES = { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 };

  function makeSocket(readyState, onCloseImpl) {
    let closeCalls = 0;
    return {
      readyState,
      onopen: () => {},
      onmessage: () => {},
      onerror: () => {},
      onclose: () => {},
      close() {
        closeCalls += 1;
        if (onCloseImpl) onCloseImpl();
      },
      getCloseCalls: () => closeCalls,
    };
  }

  test("gỡ 4 handler và gọi close() khi OPEN hoặc CONNECTING", () => {
    setGlobal("WebSocket", WS_STATES);
    for (const state of [WS_STATES.OPEN, WS_STATES.CONNECTING]) {
      const socket = makeSocket(state);
      detachAndCloseSocket(socket);
      assert.equal(socket.onopen, null);
      assert.equal(socket.onmessage, null);
      assert.equal(socket.onerror, null);
      assert.equal(socket.onclose, null);
      assert.equal(socket.getCloseCalls(), 1);
    }
  });

  test("gỡ 4 handler nhưng không gọi close() khi CLOSING hoặc CLOSED", () => {
    setGlobal("WebSocket", WS_STATES);
    for (const state of [WS_STATES.CLOSING, WS_STATES.CLOSED]) {
      const socket = makeSocket(state);
      detachAndCloseSocket(socket);
      assert.equal(socket.onopen, null);
      assert.equal(socket.onmessage, null);
      assert.equal(socket.onerror, null);
      assert.equal(socket.onclose, null);
      assert.equal(socket.getCloseCalls(), 0);
    }
  });

  test("nuốt lỗi nếu socket.close() ném ngoại lệ", () => {
    setGlobal("WebSocket", WS_STATES);
    const socket = makeSocket(WS_STATES.OPEN, () => {
      throw new Error("lỗi giả khi đóng socket");
    });
    assert.doesNotThrow(() => detachAndCloseSocket(socket));
    assert.equal(socket.onopen, null);
    assert.equal(socket.onclose, null);
  });
});
