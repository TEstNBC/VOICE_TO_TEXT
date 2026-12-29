// Kiểm thử T98: hook useHandwritingNote chống race (GET ban đầu về muộn, đổi ca khi đang mở, hai thao tác chồng nhau).
// Dùng React giả tối giản + fetch giả, không chạm mạng thật.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs
  .readFileSync(new URL("../hooks/use-handwriting-note.js", import.meta.url), "utf8")
  .replace(/^import .*$/gm, "")
  .replace("export function useHandwritingNote", "function useHandwritingNote");
const factory = new Function("useCallback", "useEffect", "useRef", "useState", `${source}\nreturn useHandwritingNote;`);

function createRunner(initialProps) {
  const states = [];
  const refs = [];
  const cbs = [];
  const effects = [];
  let props = initialProps;
  let indices;
  let queue;
  let current;
  const depsChanged = (a, b) => !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));

  const useState = (init) => {
    const i = indices.s++;
    if (!(i in states)) states[i] = typeof init === "function" ? init() : init;
    const set = (value) => {
      states[i] = typeof value === "function" ? value(states[i]) : value;
    };
    return [states[i], set];
  };
  const useRef = (init) => {
    const i = indices.r++;
    if (!(i in refs)) refs[i] = { current: init };
    return refs[i];
  };
  const useCallback = (fn, deps) => {
    const i = indices.c++;
    const prev = cbs[i];
    if (!prev || depsChanged(prev.deps, deps)) cbs[i] = { fn, deps };
    return cbs[i].fn;
  };
  const useEffect = (cb, deps) => {
    const i = indices.e++;
    const prev = effects[i];
    if (prev && !depsChanged(prev.deps, deps)) return;
    if (prev?.cleanup) prev.cleanup();
    const entry = { cb, deps, cleanup: undefined };
    effects[i] = entry;
    queue.push(entry);
  };
  const hook = factory(useCallback, useEffect, useRef, useState);

  function render() {
    indices = { s: 0, r: 0, c: 0, e: 0 };
    queue = [];
    current = hook(props);
    for (const entry of queue) entry.cleanup = entry.cb();
    return current;
  }
  return {
    render,
    get current() { return current; },
    setProps(next) { props = next; return render(); },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const response = (body) => ({ ok: true, json: async () => body });

function installFetch() {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = (url, options = {}) => {
    const d = deferred();
    calls.push({ url, method: options.method ?? "GET", ...d });
    return d.promise;
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

describe("T98-4: useHandwritingNote chống race", () => {
  test("GET trạng thái ban đầu về muộn không ghi đè savedAt sau khi đã lưu", async () => {
    const fetchSpy = installFetch();
    try {
      const runner = createRunner({ caseId: "CA-001", onLoaded: () => {} });
      runner.render();
      const initialGet = fetchSpy.calls[0];
      assert.equal(initialGet.method, "GET");
      const savePromise = runner.current.save({ text: "Ho", fileCount: 0, provider: "demo" });
      const putCall = fetchSpy.calls[1];
      assert.equal(putCall.method, "PUT");
      putCall.resolve(response({ updatedAt: "2026-01-01T10:00:00Z" }));
      await savePromise;
      await flush();
      runner.render();
      assert.equal(runner.current.savedAt, "2026-01-01T10:00:00Z");
      initialGet.resolve(response({ note: { updatedAt: "2026-01-01T09:00:00Z" } }));
      await flush();
      runner.render();
      assert.equal(runner.current.savedAt, "2026-01-01T10:00:00Z");
    } finally {
      fetchSpy.restore();
    }
  });

  test("mở bản đã lưu về muộn sau khi đổi ca không gọi onLoaded của ca cũ", async () => {
    const fetchSpy = installFetch();
    try {
      let loadedCount = 0;
      const runner = createRunner({ caseId: "CA-001", onLoaded: () => { loadedCount += 1; } });
      runner.render();
      const openPromise = runner.current.open();
      const openCall = fetchSpy.calls[1];
      assert.equal(openCall.method, "GET");
      runner.setProps({ caseId: "CA-002", onLoaded: () => { loadedCount += 1; } });
      openCall.resolve(response({ note: { text: "chữ ca cũ", updatedAt: "2026-01-01T09:00:00Z" } }));
      await openPromise;
      await flush();
      runner.render();
      assert.equal(loadedCount, 0);
      assert.equal(runner.current.message, "");
    } finally {
      fetchSpy.restore();
    }
  });

  test("hai thao tác chồng nhau: chỉ thao tác mới nhất được cập nhật giao diện", async () => {
    const fetchSpy = installFetch();
    try {
      const runner = createRunner({ caseId: "CA-001", onLoaded: () => {} });
      runner.render();
      fetchSpy.calls[0].resolve(response({}));
      await flush();
      const firstPromise = runner.current.save({ text: "Cũ", fileCount: 0, provider: "demo" });
      const secondPromise = runner.current.save({ text: "Mới", fileCount: 0, provider: "demo" });
      const [firstCall, secondCall] = [fetchSpy.calls[1], fetchSpy.calls[2]];
      // Thao tác cũ xong trước: không tắt isBusy của thao tác mới
      firstCall.resolve(response({ updatedAt: "2026-01-01T10:00:00Z" }));
      await firstPromise;
      await flush();
      runner.render();
      assert.equal(runner.current.isBusy, true);
      assert.equal(runner.current.savedAt, "");
      secondCall.resolve(response({ updatedAt: "2026-01-01T10:05:00Z" }));
      await secondPromise;
      await flush();
      runner.render();
      assert.equal(runner.current.isBusy, false);
      assert.equal(runner.current.savedAt, "2026-01-01T10:05:00Z");
      assert.equal(runner.current.message, "Đã lưu văn bản.");
    } finally {
      fetchSpy.restore();
    }
  });
});
