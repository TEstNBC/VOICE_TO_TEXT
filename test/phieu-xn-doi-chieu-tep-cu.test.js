// T39: phiếu xét nghiệm chỉ gửi đi đối chiếu đúng tệp đã đọc thành công gần nhất
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildMergeRequest, onlyIfReadFile } from "../lib/agents/agent-run-request.js";

const fileA = { name: "phieu-a.png", size: 100 };
const fileB = { name: "phieu-b.png", size: 100 };

describe("T39 — onlyIfReadFile", () => {
  test("tệp đang chọn chính là tệp đã đọc thì giữ", () => {
    assert.equal(onlyIfReadFile(fileA, fileA), fileA);
  });

  test("chọn tệp mới mà chưa đọc thì trả null, kể cả trùng tên và cỡ", () => {
    assert.equal(onlyIfReadFile(fileB, fileA), null);
    assert.equal(onlyIfReadFile({ ...fileA }, fileA), null);
  });

  test("chưa đọc lần nào hoặc đã xoá tệp thì trả null", () => {
    assert.equal(onlyIfReadFile(fileA, undefined), null);
    assert.equal(onlyIfReadFile(null, fileA), null);
  });
});

describe("T39 — không gửi phiếu khi tệp chưa được đọc", () => {
  test("labFile null thì gửi JSON như cũ, không kèm ảnh", () => {
    const payload = { caseId: "CA-001", handwritingText: "", labItems: [{ name: "WBC", value: "8" }] };
    const images = { labFile: onlyIfReadFile(fileB, fileA), labRedacted: true };
    const req = buildMergeRequest({ endpoint: "/api/agent-runs", payload, images });
    assert.equal(req.headers?.["Content-Type"], "application/json");
    assert.equal(typeof req.body, "string");
  });
});
