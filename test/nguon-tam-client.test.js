// Kiểm thử PHẦN B (T68): các hàm thuần trong source-summary.js và luồng gửi tuần tự/dọn dở trong client-sync.js.
// Chạy độc lập bằng node --test với fetchImpl giả, mọi tệp đều dưới 200 dòng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEMP_SOURCE_MAX_TRANSCRIPT_BYTES } from "../lib/temp-sources/constants.js";
import { formatExpiry, getSaveBlockReason, isCompleteSet, isSnapshotStale, needsReplaceConfirm, summarizeTempSources } from "../lib/temp-sources/source-summary.js";
import { clearTempSources, fetchTempSources, sendCaseSources } from "../lib/temp-sources/client-sync.js";

const makeFile = (content, label = "anh.jpg", type = "image/jpeg") => new File([content], label, { type });
const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// Ghi nhận ký hiệu ngắn của từng yêu cầu gửi lên /api/nguon-tam để kiểm thứ tự gọi
function tagRequest(init) {
  const method = init?.method ?? "GET";
  if (method === "POST") return `POST:${init.body.get("kind")}:${init.body.get("seq")}/${init.body.get("fileCount")}`;
  return method === "PUT" ? "PUT:loi_thoai" : method;
}

describe("source-summary: isCompleteSet, summarizeTempSources và formatExpiry (tiêu chí 9)", () => {
  test("isCompleteSet đúng với [0,1,2] (kể cả lộn thứ tự), sai với [1,2], [0,2] và trùng seq", () => {
    assert.equal(isCompleteSet([0, 1, 2]), true);
    assert.equal(isCompleteSet([{ seq: 2 }, { seq: 0 }, { seq: 1 }]), true);
    assert.equal(isCompleteSet([]), true);
    for (const bad of [[1, 2], [0, 2], [{ seq: 1 }, { seq: 2 }], [{ seq: 0 }, { seq: 2 }], [{ seq: 0 }, { seq: 0 }], null]) {
      assert.equal(isCompleteSet(bad), false);
    }
  });

  test("summarizeTempSources đếm đúng từng loại, bắt bộ gửi dở thiếu seq 0 và lấy hạn sớm nhất dạng HH:mm dd/MM", () => {
    const d1 = new Date(2026, 11, 28, 9, 5, 0);
    const d2 = new Date(2026, 11, 28, 10, 15, 0);
    const full = summarizeTempSources([
      { kind: "ghi_chu", seq: 1, expiresAt: d2.toISOString() },
      { kind: "ghi_chu", seq: 0, expiresAt: d1.toISOString() },
      { kind: "phieu_xn", seq: 0, expiresAt: d2.toISOString() },
      { kind: "loi_thoai", seq: 0, expiresAt: d2.toISOString() },
    ]);
    assert.deepEqual([full.handwritingCount, full.labCount, full.hasTranscript, full.isIncomplete], [2, 1, true, false]);
    assert.equal(full.earliestExpiresAt, d1.toISOString());
    assert.equal(formatExpiry(full.earliestExpiresAt), "09:05 28/12");
    assert.equal(formatExpiry(d2.toISOString()), "10:15 28/12");
    assert.equal(formatExpiry(""), "");
    assert.equal(formatExpiry(null), "");
    assert.equal(summarizeTempSources([{ kind: "ghi_chu", seq: 2, expiresAt: d2.toISOString() }, { kind: "ghi_chu", seq: 1, expiresAt: d1.toISOString() }]).isIncomplete, true);
    assert.equal(summarizeTempSources([]).isIncomplete, false);
  });
});

describe("source-summary: isSnapshotStale, needsReplaceConfirm và getSaveBlockReason (tiêu chí 10, 11)", () => {
  test("isSnapshotStale phát hiện đổi tệp cùng tên và cỡ, bỏ tệp, bỏ tích che và sửa lời 82 thành 83", () => {
    const [f1, f2, f2Clone] = [makeFile("abcd", "ghi.jpg"), makeFile("efgh", "ghi2.jpg"), makeFile("1234", "ghi2.jpg")];
    const [lab, labClone] = [makeFile("9999", "xn.pdf", "application/pdf"), makeFile("8888", "xn.pdf", "application/pdf")];
    const snap = { files: [f1, f2], labFile: lab, text: "Mạch 82 lần/phút" };

    assert.equal(isSnapshotStale(null, snap), false);
    assert.equal(isSnapshotStale(snap, { files: [f1, f2], labFile: lab, text: "Mạch 82 lần/phút" }), false);
    assert.equal(isSnapshotStale(snap, { files: [f1, f2Clone], labFile: lab, text: "Mạch 82 lần/phút" }), true);
    assert.equal(isSnapshotStale(snap, { files: [f1], labFile: lab, text: "Mạch 82 lần/phút" }), true);
    assert.equal(isSnapshotStale(snap, { files: [f1, f2], labFile: labClone, text: "Mạch 82 lần/phút" }), true);
    assert.equal(isSnapshotStale(snap, { files: [f1, f2], labFile: null, text: "Mạch 82 lần/phút" }), true);
    assert.equal(isSnapshotStale(snap, { files: [f1, f2], labFile: lab, text: "Mạch 83 lần/phút" }), true);
    assert.equal(isSnapshotStale(snap, { ...snap, handwritingRedacted: false }), true);
    assert.equal(isSnapshotStale(snap, { ...snap, labRedacted: false }), true);
  });

  test("needsReplaceConfirm bật khi lần lưu mới thiếu loại hoặc ít tệp hơn bản đang lưu", () => {
    const saved = { handwritingCount: 2, labCount: 1, hasTranscript: true };
    const f = makeFile("a");
    assert.equal(needsReplaceConfirm(saved, { files: [f, f], labFile: f, text: "Ho" }), false);
    assert.equal(needsReplaceConfirm(saved, { files: [f, f, f], labFile: f, text: "Ho" }), false);
    for (const next of [{ files: [f], labFile: f, text: "Ho" }, { files: [], labFile: null, text: "Ho" }, { files: [f, f], labFile: null, text: "Ho" }, { files: [f, f], labFile: f, text: "   " }]) {
      assert.equal(needsReplaceConfirm(saved, next), true);
    }
    assert.equal(needsReplaceConfirm({ handwritingCount: 0, labCount: 0, hasTranscript: false }, { text: "Ho" }), false);
  });

  test("getSaveBlockReason chặn ca khóa, đang ghi âm, có tệp chưa tích, rỗng hoặc lời thoại > 128 KB", () => {
    const f = makeFile("a");
    const blocked = [
      { text: "Ho", isLocked: true },
      { text: "Ho", isRecordingBusy: true },
      { files: [f], handwritingRedacted: false, text: "Ho" },
      { labFile: f, labRedacted: false, text: "Ho" },
      { files: [], labFile: null, text: " \u200B " },
      { text: "a".repeat(TEMP_SOURCE_MAX_TRANSCRIPT_BYTES + 1) },
      { text: "ă".repeat(70_000) },
    ];
    for (const input of blocked) assert.notEqual(getSaveBlockReason(input), "");
    assert.equal(getSaveBlockReason({ text: "a".repeat(TEMP_SOURCE_MAX_TRANSCRIPT_BYTES) }), "");
    assert.equal(getSaveBlockReason({ files: [f], handwritingRedacted: true, labFile: f, labRedacted: true, text: "Ho" }), "");
  });
});

describe("client-sync: fetchTempSources, clearTempSources và sendCaseSources (tiêu chí 7, 8)", () => {
  test("sendCaseSources gửi tuần tự DELETE -> seq 2, 1 -> phiếu XN -> PUT -> seq 0, không bao giờ song song", async () => {
    const files = [makeFile("0"), makeFile("1"), makeFile("2")];
    const labFile = makeFile("pdf", "xn.pdf", "application/pdf");
    const [calls, sentFiles, progressLog] = [[], [], []];
    let [inFlight, maxInFlight] = [0, 0];

    const res = await sendCaseSources({
      caseId: "CA-001", files, labFile, text: "Đau đầu 2 ngày",
      onProgress: (p) => progressLog.push(`${p.current}/${p.total}`),
      fetchImpl: async (url, init) => {
        assert.equal(url, "/api/nguon-tam");
        assert.equal(init.signal, undefined);
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await Promise.resolve();
        calls.push(tagRequest(init));
        if (init.method === "POST") {
          assert.equal(init.body.get("redactedConfirmed"), "true");
          sentFiles.push(init.body.get("file"));
        }
        inFlight -= 1;
        return jsonRes(200, { saved: true });
      },
    });

    assert.deepEqual(res, { ok: true, stopped: false, cleaned: true, error: "", status: 200 });
    assert.equal(maxInFlight, 1);
    assert.deepEqual(calls, ["DELETE", "POST:ghi_chu:2/3", "POST:ghi_chu:1/3", "POST:phieu_xn:0/1", "PUT:loi_thoai", "POST:ghi_chu:0/3"]);
    assert.deepEqual(sentFiles, [files[2], files[1], labFile, files[0]]);
    assert.deepEqual(progressLog, ["1/5", "2/5", "3/5", "4/5", "5/5"]);
  });

  test("DELETE đầu lỗi không gửi gì; lỗi/dừng giữa chừng hoặc ở bước cuối có DELETE cuối; DELETE cuối lỗi báo cleaned: false", async () => {
    const files = [makeFile("0"), makeFile("1"), makeFile("2")];

    const firstFailCalls = [];
    const firstFail = await sendCaseSources({
      caseId: "CA-001", files,
      fetchImpl: async (_u, init) => { firstFailCalls.push(tagRequest(init)); return jsonRes(503, { error: "Kho tạm lỗi" }); },
    });
    assert.equal(firstFail.ok, false);
    assert.deepEqual(firstFailCalls, ["DELETE"]);

    const midErrCalls = [];
    const midErr = await sendCaseSources({
      caseId: "CA-001", files, text: "Ho",
      fetchImpl: async (_u, init) => {
        const tag = tagRequest(init);
        midErrCalls.push(tag);
        if (tag === "POST:ghi_chu:1/3") return jsonRes(400, { error: "Tệp hỏng" });
        if (tag === "DELETE" && midErrCalls.length > 1) return jsonRes(503, { error: "Xóa lỗi" });
        return jsonRes(200, {});
      },
    });
    assert.equal(midErr.ok, false);
    assert.equal(midErr.cleaned, false);
    assert.deepEqual(midErrCalls, ["DELETE", "POST:ghi_chu:2/3", "POST:ghi_chu:1/3", "DELETE"]);

    // Mất mạng (fetch ném lỗi) ở yêu cầu cuối: vẫn phải dọn, không báo ok
    const netCalls = [];
    const netErr = await sendCaseSources({
      caseId: "CA-001", files,
      fetchImpl: async (_u, init) => { const tag = tagRequest(init); netCalls.push(tag); if (tag === "POST:ghi_chu:0/3") throw new Error("mất mạng"); return jsonRes(200, {}); },
    });
    assert.deepEqual([netErr.ok, netErr.stopped, netErr.cleaned], [false, false, true]);
    assert.deepEqual(netCalls, ["DELETE", "POST:ghi_chu:2/3", "POST:ghi_chu:1/3", "POST:ghi_chu:0/3", "DELETE"]);

    let midStop = false;
    const midStopCalls = [];
    const stoppedMid = await sendCaseSources({
      caseId: "CA-001", files, shouldStop: () => midStop,
      fetchImpl: async (_u, init) => { const tag = tagRequest(init); midStopCalls.push(tag); if (tag === "POST:ghi_chu:1/3") midStop = true; return jsonRes(200, {}); },
    });
    assert.deepEqual(stoppedMid, { ok: false, stopped: true, cleaned: true, error: "", status: 0 });
    assert.deepEqual(midStopCalls, ["DELETE", "POST:ghi_chu:2/3", "POST:ghi_chu:1/3", "DELETE"]);

    let lastStop = false;
    const lastStopCalls = [];
    const stoppedLast = await sendCaseSources({
      caseId: "CA-001", files: [files[0]], text: "Ho", shouldStop: () => lastStop,
      fetchImpl: async (_u, init) => { const tag = tagRequest(init); lastStopCalls.push(tag); if (tag === "POST:ghi_chu:0/1") lastStop = true; return jsonRes(200, {}); },
    });
    assert.deepEqual(stoppedLast, { ok: false, stopped: true, cleaned: true, error: "", status: 0 });
    assert.deepEqual(lastStopCalls, ["DELETE", "PUT:loi_thoai", "POST:ghi_chu:0/1", "DELETE"]);

    const netGet = await fetchTempSources({ caseId: "CA-001", fetchImpl: async () => { throw new Error("secret socket err"); } });
    const netDel = await clearTempSources({ caseId: "CA-001", fetchImpl: async () => { throw new Error("secret socket err"); } });
    assert.equal(netGet.ok || netDel.ok || netGet.data.error.includes("secret") || netDel.data.error.includes("secret"), false);
  });

  test("quét tĩnh PHẦN B: mọi tệp dưới 200 dòng, không console/storage/process.env/toLocaleString/file.name", () => {
    for (const rel of ["lib/temp-sources/source-summary.js", "lib/temp-sources/client-sync.js", "test/nguon-tam-client.test.js"]) {
      const src = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
      assert.ok(src.split(/\r?\n/).length < 200, `Quá 200 dòng: ${rel}`);
      if (rel.startsWith("lib/")) assert.equal(/console\.|localStorage|sessionStorage|process\.env|window\.confirm|file\.name|toLocaleString/.test(src), false, rel);
    }
  });
});
