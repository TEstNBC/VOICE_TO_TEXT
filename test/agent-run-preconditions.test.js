// Test trực tiếp cho lib/agents/agent-run-preconditions.js
// Kiểm tra điều kiện nguồn đầu vào, cấu hình Live/Mock và cơ chế nuốt lỗi safeRecordRun.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  checkChainPayloadSupport,
  checkLiveConfig,
  safeRecordRun,
} from "../lib/agents/agent-run-preconditions.js";

const VALID_PAYLOAD = {
  keptSymptoms: undefined,
  doctorNote: "",
  speechText: "Lời trao đổi giả cho ca CA-001.",
  handwritingText: "",
};

describe("checkChainPayloadSupport", () => {
  test("trả 400 khi có keptSymptoms (kể cả mảng rỗng)", () => {
    const emptyArr = checkChainPayloadSupport({ ...VALID_PAYLOAD, keptSymptoms: [] });
    assert.deepEqual(emptyArr, {
      status: 400,
      body: { error: "Chuỗi agent thử nghiệm chưa hỗ trợ triệu chứng đã chọn. Hãy dùng nút Gộp thường." },
    });

    const nonEmpty = checkChainPayloadSupport({ ...VALID_PAYLOAD, keptSymptoms: ["đau đầu"] });
    assert.equal(nonEmpty.status, 400);
    assert.equal(nonEmpty.body.error, emptyArr.body.error);
  });

  test("trả 400 khi doctorNote có nội dung sau khi trim", () => {
    const result = checkChainPayloadSupport({ ...VALID_PAYLOAD, doctorNote: "  Ghi chú giả CA-001  " });
    assert.deepEqual(result, {
      status: 400,
      body: { error: "Chuỗi agent thử nghiệm chưa hỗ trợ ghi chú bác sĩ. Hãy dùng nút Gộp thường." },
    });
  });

  test("trả 400 khi cả speechText và handwritingText đều rỗng hoặc chỉ có khoảng trắng", () => {
    const result = checkChainPayloadSupport({
      keptSymptoms: null,
      doctorNote: "   ",
      speechText: " \n\t ",
      handwritingText: "",
    });
    assert.deepEqual(result, {
      status: 400,
      body: { error: "Chuỗi agent cần có lời trao đổi hoặc ghi chú viết tay." },
    });
  });

  test("đúng thứ tự ưu tiên: keptSymptoms > doctorNote > thiếu speech/handwriting", () => {
    // Có đồng thời cả 3 lỗi -> phải báo lỗi keptSymptoms trước
    const first = checkChainPayloadSupport({
      keptSymptoms: [],
      doctorNote: "ghi chú",
      speechText: "",
      handwritingText: "",
    });
    assert.match(first.body.error, /triệu chứng đã chọn/);

    // Không có keptSymptoms nhưng có doctorNote và thiếu text -> báo lỗi doctorNote trước
    const second = checkChainPayloadSupport({
      keptSymptoms: null,
      doctorNote: "ghi chú",
      speechText: "",
      handwritingText: "",
    });
    assert.match(second.body.error, /ghi chú bác sĩ/);
  });

  test("trả null khi chỉ có speechText, chỉ có handwritingText hoặc có cả hai", () => {
    assert.equal(checkChainPayloadSupport(VALID_PAYLOAD), null);
    assert.equal(
      checkChainPayloadSupport({
        keptSymptoms: null,
        doctorNote: "   ",
        speechText: "",
        handwritingText: "Ghi chú viết tay giả CA-002",
      }),
      null,
    );
    assert.equal(
      checkChainPayloadSupport({
        keptSymptoms: undefined,
        doctorNote: "",
        speechText: "Lời thoại giả CA-003",
        handwritingText: "Viết tay giả CA-003",
      }),
      null,
    );
  });
});

describe("checkLiveConfig", () => {
  test("chế độ mock (isMock=true) luôn trả null bất kể DEMO_MODE hay thiếu khóa", () => {
    assert.equal(checkLiveConfig({ DEMO_MODE: "true", ANTHROPIC_API_KEY: "" }, true), null);
    assert.equal(checkLiveConfig({}, true), null);
  });

  test("chế độ Live trả 400 khi DEMO_MODE=true (không phân biệt hoa thường và khoảng trắng)", () => {
    for (const demoVal of ["true", "TRUE", " True ", true]) {
      assert.deepEqual(checkLiveConfig({ DEMO_MODE: demoVal, ANTHROPIC_API_KEY: "" }, false), {
        status: 400,
        body: { error: "Chuỗi agent chỉ chạy ở chế độ Live (DEMO_MODE=false)." },
      });
    }
  });

  test("chế độ Live ưu tiên báo DEMO_MODE (400) trước thiếu khóa (503)", () => {
    const result = checkLiveConfig({ DEMO_MODE: "true" }, false);
    assert.equal(result.status, 400);
  });

  test("chế độ Live trả 503 khi thiếu hoặc rỗng ANTHROPIC_API_KEY", () => {
    for (const env of [
      { DEMO_MODE: "false" },
      { DEMO_MODE: "false", ANTHROPIC_API_KEY: "" },
      { DEMO_MODE: "false", ANTHROPIC_API_KEY: "   \t " },
      {},
    ]) {
      assert.deepEqual(checkLiveConfig(env, false), {
        status: 503,
        body: { error: "Chưa cấu hình khóa dịch vụ cho chuỗi agent." },
      });
    }
  });

  test("chế độ Live trả null khi DEMO_MODE khác true và có khóa dịch vụ", () => {
    assert.equal(checkLiveConfig({ DEMO_MODE: "false", ANTHROPIC_API_KEY: "fake-test-key" }, false), null);
    assert.equal(checkLiveConfig({ ANTHROPIC_API_KEY: "fake-test-key" }, false), null);
  });
});

describe("safeRecordRun", () => {
  test("gọi recordRun đúng 1 lần với payload truyền vào khi thành công", async () => {
    const calls = [];
    const payload = { caseCode: "CA-001", status: "ok", durationMs: 120 };
    const ret = await safeRecordRun(async (arg) => {
      calls.push(arg);
    }, payload);

    assert.equal(ret, undefined);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], payload);
  });

  test("nuốt lỗi đồng bộ từ recordRun để không làm vỡ luồng và không rò dữ liệu ra ngoài", async () => {
    let called = 0;
    const ret = await safeRecordRun(() => {
      called += 1;
      throw new Error("Lỗi DB giả lập cho CA-001");
    }, { caseCode: "CA-001" });

    assert.equal(called, 1);
    assert.equal(ret, undefined);
  });

  test("nuốt Promise bị từ chối từ recordRun để không làm vỡ luồng", async () => {
    let called = 0;
    const ret = await safeRecordRun(async () => {
      called += 1;
      throw new Error("Promise từ chối giả lập cho CA-002");
    }, { caseCode: "CA-002" });

    assert.equal(called, 1);
    assert.equal(ret, undefined);
  });
});
