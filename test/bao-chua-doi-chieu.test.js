// T40: báo "chưa đối chiếu" khi tệp đang chọn không khớp lần đọc gần nhất
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildUnreadFileWarnings, withExtraRunFields } from "../lib/agents/agent-run-request.js";

const payload = { handwritingText: "HA 120/80", labItems: [{ name: "WBC", value: "8" }] };
const safeRun = {
  status: "ok",
  degraded: false,
  steps: ["A1", "A2", "A3"].map((agentId) => ({ agentId, status: "ok", durationMs: 1, attempts: 1 })),
};

describe("T40 — báo chưa đối chiếu", () => {
  test("chỉ báo ở nguồn có tệp chưa đọc", () => {
    assert.deepEqual(Object.keys(buildUnreadFileWarnings({ payload, images: { labUnread: true } })), ["A2"]);
    assert.deepEqual(Object.keys(buildUnreadFileWarnings({ payload, images: { handwritingUnread: true } })), ["A3"]);
    assert.deepEqual(buildUnreadFileWarnings({ payload, images: {} }), {});
    assert.deepEqual(buildUnreadFileWarnings({ payload, images: undefined }), {});
  });

  test("nguồn trống thì không có gì để so nên không báo", () => {
    const images = { labUnread: true, handwritingUnread: true };
    assert.deepEqual(buildUnreadFileWarnings({ payload: { handwritingText: " ", labItems: [] }, images }), {});
  });

  test("gắn đúng bước, giữ cảnh báo từ server ở bước khác", () => {
    const local = buildUnreadFileWarnings({ payload, images: { labUnread: true } });
    const raw = { steps: [{ agentId: "A3", compareWarnings: ["lệch số"] }] };
    const [a1, a2, a3] = withExtraRunFields(safeRun, raw, local).steps;
    assert.equal(a1.compareWarnings, undefined);
    assert.match(a2.compareWarnings[0], /^Chưa đối chiếu ảnh/);
    assert.deepEqual(a3.compareWarnings, ["lệch số"]);
  });
});
