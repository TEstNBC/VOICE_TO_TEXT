// T41: đối chiếu đúng ảnh viết tay đã đọc và báo khi chưa tick "đã che"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import {
  buildMergeRequest,
  buildUnreadFileWarnings,
  getReadHandwritingFile,
  rememberHandwritingRead,
} from "../lib/agents/agent-run-request.js";
import { firstFileText } from "../lib/agents/reread-runner.js";
import { summarizeOcrResults } from "../lib/ocr/read-files-client.js";

const fileA = { name: "ghi-chu.png", size: 100 };
const fileB = { name: "ghi-chu-2.png", size: 200 };
const ok = (text) => ({ ok: true, text });
const failed = { ok: false, error: "lỗi" };
const payload = { handwritingText: "HA 120/80", labItems: [{ name: "WBC", value: "8" }] };
const UNTICKED = "Chưa đối chiếu ảnh: chưa xác nhận đã che họ tên và số điện thoại.";

// Đọc xong rồi lấy lại tệp, với danh sách không đổi
const readThenPick = (files, results) => getReadHandwritingFile(files, rememberHandwritingRead(files, results));

describe("T41 — chọn ảnh viết tay để đối chiếu", () => {
  test("ảnh đầu lỗi thì không gửi ảnh nào", () => {
    assert.equal(readThenPick([fileA, fileB], [failed, ok("HA 120/80")]), null);
  });

  test("ảnh được gửi đi luôn có phần chữ để server đối chiếu", () => {
    const files = [fileA, fileB];
    const live = (text) => ({ ok: true, text, mode: "live", provider: "x" });
    for (const results of [[failed, live("hai")], [live(" "), live("hai")], [live("một"), failed], [live("một"), live("hai")]]) {
      const text = firstFileText(summarizeOcrResults(results).text);
      assert.equal(readThenPick(files, results), text ? fileA : null);
    }
  });

  test("ảnh đầu đọc ra chữ trống thì bỏ qua", () => {
    assert.equal(readThenPick([fileA, fileB], [ok("  \n"), ok("HA 120/80")]), null);
    assert.equal(readThenPick([fileA], [ok("")]), null);
  });

  test("mọi ảnh đọc được thì lấy ảnh đầu", () => {
    assert.equal(readThenPick([fileA, fileB], [ok("một"), ok("hai")]), fileA);
  });

  test("đổi danh sách sau khi đọc hoặc chưa đọc thì trả null", () => {
    const files = [fileA];
    const read = rememberHandwritingRead(files, [ok("một")]);
    assert.equal(getReadHandwritingFile([fileA, fileB], read), null);
    assert.equal(getReadHandwritingFile([], read), null);
    assert.equal(getReadHandwritingFile(files, undefined), null);
    assert.equal(getReadHandwritingFile(undefined, undefined), null);
  });

  test("hai ảnh trùng tên và cỡ vẫn là hai danh sách khác nhau", () => {
    const read = rememberHandwritingRead([fileA], [ok("một")]);
    assert.equal(getReadHandwritingFile([{ ...fileA }], read), null);
  });

  test("hook dùng hai hàm trên, không còn so tên và cỡ", async () => {
    const source = await readFile(new URL("../hooks/use-handwriting-ocr.js", import.meta.url), "utf8");
    assert.match(source, /rememberHandwritingRead\(files, results\)/);
    assert.match(source, /getReadHandwritingFile\(/);
    assert.doesNotMatch(source, /toFileListKey/);
  });
});

describe("T41 — báo khi chưa tick đã che", () => {
  test("ảnh viết tay đã đọc nhưng chưa tick thì báo ở A3", () => {
    const images = { handwritingFile: fileA, handwritingRedacted: false };
    assert.deepEqual(buildUnreadFileWarnings({ payload, images }), { A3: [UNTICKED] });
  });

  test("phiếu đã đọc nhưng chưa tick thì báo ở A2", () => {
    const images = { labFile: fileA, labRedacted: false };
    assert.deepEqual(buildUnreadFileWarnings({ payload, images }), { A2: [UNTICKED] });
  });

  test("đã tick thì không báo; chưa đọc thì chỉ báo câu chưa đọc", () => {
    const ticked = { handwritingFile: fileA, handwritingRedacted: true, labFile: fileB, labRedacted: true };
    assert.deepEqual(buildUnreadFileWarnings({ payload, images: ticked }), {});
    const unread = buildUnreadFileWarnings({ payload, images: { handwritingFile: null, handwritingUnread: true, labUnread: true } });
    for (const list of [unread.A2, unread.A3]) {
      assert.equal(list.length, 1);
      assert.match(list[0], /bấm đọc lại/);
    }
    assert.match(unread.A3[0], /tệp 1 chưa đọc ra chữ/);
  });

  test("nguồn trống thì không báo", () => {
    const images = { handwritingFile: fileA, labFile: fileB };
    assert.deepEqual(buildUnreadFileWarnings({ payload: { handwritingText: " ", labItems: [] }, images }), {});
  });

  test("ảnh chưa tick vẫn không được gửi đi", () => {
    const images = { handwritingFile: fileA, handwritingRedacted: false, labFile: fileB, labRedacted: false };
    const req = buildMergeRequest({ endpoint: "/api/agent-runs", payload, images });
    assert.equal(typeof req.body, "string");
  });
});
