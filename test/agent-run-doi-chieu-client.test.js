// T36: kiểm thử phía client cho đối chiếu ảnh A2/A3 (chọn FormData/JSON, lọc compareWarnings). Chỉ dùng dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildMergeRequest,
  getCompareWarnings,
  sanitizeCompareWarnings,
  withExtraRunFields,
} from "../lib/agents/agent-run-request.js";

const payload = {
  caseId: "CA-001",
  speechText: "ho",
  handwritingText: "chữ giả",
  labItems: [{ name: "Glucose", value: "5.6" }],
  doctorNote: "",
};
const imageFile = () => new File(["anh-gia"], "anh.png", { type: "image/png" });
const build = (images, endpoint = "/api/agent-runs", data = payload) =>
  buildMergeRequest({ endpoint, payload: data, images });

function assertJson(request) {
  assert.deepEqual(request.headers, { "Content-Type": "application/json" });
  assert.deepEqual(JSON.parse(request.body), payload);
}

describe("T36 — client đối chiếu ảnh", () => {
  test("Gửi FormData khi có ảnh đã xác nhận che, không tự đặt Content-Type", () => {
    const request = build({
      handwritingFile: imageFile(),
      handwritingRedacted: true,
      labFile: imageFile(),
      labRedacted: true,
    });
    assert.equal("headers" in request, false);
    assert.ok(request.body instanceof FormData);
    assert.deepEqual(JSON.parse(request.body.get("payload")), payload);
    assert.ok(request.body.get("handwritingImage"));
    assert.ok(request.body.get("labFile"));
    assert.equal(request.body.get("redactedConfirmed"), "true");
  });

  test("Chỉ gửi tệp đã xác nhận che; tệp chưa xác nhận bị bỏ lại", () => {
    const { body } = build({
      handwritingFile: imageFile(),
      handwritingRedacted: false,
      labFile: imageFile(),
      labRedacted: true,
    });
    assert.equal(body.has("handwritingImage"), false);
    assert.equal(body.has("labFile"), true);
  });

  test("Gửi JSON khi không có ảnh, chưa xác nhận che hoặc là endpoint gộp cũ", () => {
    assertJson(build(undefined));
    assertJson(build({ handwritingFile: null, handwritingRedacted: true }));
    assertJson(build({ handwritingFile: imageFile(), handwritingRedacted: false }));
    assertJson(build({ labFile: imageFile(), labRedacted: true }, "/api/gop-ho-so"));
  });

  test("sanitizeCompareWarnings lọc kiểu lạ, cắt 200 ký tự và 20 mục", () => {
    assert.deepEqual(sanitizeCompareWarnings("chuỗi"), []);
    assert.deepEqual(sanitizeCompareWarnings([1, null, {}, " ", "a"]), ["a"]);
    const long = sanitizeCompareWarnings(Array.from({ length: 30 }, () => "x".repeat(500)));
    assert.equal(long.length, 20);
    assert.equal(long[0].length, 200);
  });

  test("Nguồn trống thì không gửi ảnh tương ứng", () => {
    const images = {
      handwritingFile: imageFile(),
      handwritingRedacted: true,
      labFile: imageFile(),
      labRedacted: true,
    };
    const noText = build(images, undefined, { ...payload, handwritingText: "  " }).body;
    assert.equal(noText.has("handwritingImage"), false);
    assert.equal(noText.has("labFile"), true);
    const noLab = build(images, undefined, { ...payload, labItems: [] }).body;
    assert.equal(noLab.has("handwritingImage"), true);
    assert.equal(noLab.has("labFile"), false);
    const empty = build(images, undefined, { ...payload, handwritingText: "", labItems: [] });
    assert.deepEqual(empty.headers, { "Content-Type": "application/json" });
  });

  test("Chỉ đọc compareWarnings trên step, chỉ cho A2/A3", () => {
    const run = {
      steps: [{ agentId: "A2", compareWarnings: ["từ step"] }, { agentId: "A4", compareWarnings: ["lạ"] }],
      compareWarnings: { A3: ["từ run"] },
    };
    assert.deepEqual(getCompareWarnings(run, "A2"), ["từ step"]);
    assert.deepEqual(getCompareWarnings(run, "A3"), []);
    assert.deepEqual(getCompareWarnings(run, "A4"), []);
    assert.deepEqual(getCompareWarnings(null, "A2"), []);
  });

  test("withExtraRunFields gắn vào step đã lọc, không kéo theo trường lạ", () => {
    const safeRun = { status: "ok", degraded: false, steps: [{ agentId: "A2" }, { agentId: "A3" }] };
    const raw = { rawText: "bỏ", steps: [{ agentId: "A3", compareWarnings: ["khác số", 5] }] };
    assert.deepEqual(withExtraRunFields(safeRun, raw), {
      status: "ok",
      degraded: false,
      steps: [{ agentId: "A2" }, { agentId: "A3", compareWarnings: ["khác số"] }],
    });
    assert.equal(withExtraRunFields(null, raw), null);
  });
});
