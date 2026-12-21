// Kiểm thử T29 bước 5b (phần 1): runAgentChainForUser — cờ bật, phân quyền bác sĩ/ca khám, kiểm đầu vào, đường thành công và hậu kiểm.
// Không gọi mạng, không cần DATABASE_URL, không import lib/db/index.js.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { checkOcrDoctorAuth } from "../lib/ocr/ocr-service.js";
import { runAgentChainForUser } from "../lib/agents/agent-run-service.js";

const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const admin = { id: "user_admin_demo", role: "admin" };
const liveEnv = {
  AGENT_CHAIN_ENABLED: "true",
  DEMO_MODE: "false",
  ANTHROPIC_API_KEY: "test-claude-key",
};
const baseBody = { caseId: "CA-001", speechText: "Ho khan 3 ngày" };
const fiveOkSteps = ["A1", "A2", "A3", "A4", "A5"].map((agentId) => ({
  agentId,
  status: "ok",
  durationMs: 25,
  attempts: 1,
}));

// Gọi runAgentChainForUser với runChain và recordRun giả để đếm số lần gọi
async function invokeService(overrides = {}) {
  let chainCalls = 0;
  let recordCalls = 0;
  const res = await runAgentChainForUser({
    user: doctor1,
    body: baseBody,
    env: liveEnv,
    runChain: async () => {
      chainCalls += 1;
      return {
        status: "ok",
        degraded: false,
        steps: fiveOkSteps,
        draft: "- Ho khan 3 ngày [Nguồn: ghi âm]",
      };
    },
    recordRun: async () => {
      recordCalls += 1;
    },
    ...overrides,
  });
  return { res, chainCalls, recordCalls };
}

describe("T29 bước 5b — runAgentChainForUser (xác thực, luồng chính và hậu kiểm)", () => {
  test("1. cờ tắt (không đặt, false, 1) trả 404 trước xác thực, không gọi runChain/recordRun kể cả user null", async () => {
    for (const env of [{}, { AGENT_CHAIN_ENABLED: "false" }, { AGENT_CHAIN_ENABLED: "1" }]) {
      for (const user of [doctor1, null]) {
        const { res, chainCalls, recordCalls } = await invokeService({ user, env });
        assert.equal(res.status, 404);
        assert.deepEqual(res.body, { error: "Không tìm thấy." });
        assert.equal(chainCalls, 0);
        assert.equal(recordCalls, 0);
      }
    }
  });

  test("2. cờ bật nhưng chưa đăng nhập hoặc không phải bác sĩ trả đúng mã của checkOcrDoctorAuth", async () => {
    for (const candidate of [null, { id: "   ", role: "doctor" }, admin]) {
      const expected = checkOcrDoctorAuth(candidate, "chạy chuỗi agent");
      const { res, chainCalls, recordCalls } = await invokeService({ user: candidate });
      assert.equal(res.status, expected.status);
      assert.deepEqual(res.body, expected.body);
      assert.equal(chainCalls, 0);
      assert.equal(recordCalls, 0);
    }
  });

  test("3. bác sĩ xem ca của bác sĩ khác hoặc ca không tồn tại trả 403/404 giống getCaseForUser và không chạy chuỗi", async () => {
    for (const caseId of ["CA-004", "CA-999"]) {
      const expected = getCaseForUser(doctor1, caseId);
      const { res, chainCalls, recordCalls } = await invokeService({
        body: { caseId, speechText: "Ho khan 3 ngày" },
      });
      assert.equal(res.status, expected.status);
      assert.deepEqual(res.body, expected.body);
      assert.equal(chainCalls, 0);
      assert.equal(recordCalls, 0);
    }
    assert.equal(getCaseForUser(doctor1, "CA-004").status, 403);
    assert.equal(getCaseForUser(doctor1, "CA-999").status, 404);
  });

  test("4. chặn doctorNote khác rỗng, thiếu speech+handwriting, DEMO_MODE=true (400) và thiếu key (503 không lộ chữ ANTHROPIC)", async () => {
    const withNote = await invokeService({
      body: { caseId: "CA-001", speechText: "Ho khan 3 ngày", doctorNote: "Theo dõi thêm" },
    });
    assert.equal(withNote.res.status, 400);
    assert.equal(withNote.chainCalls, 0);

    for (const body of [
      { caseId: "CA-001", speechText: "  ", handwritingText: "" },
      { caseId: "CA-001", labItems: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0-10,0" }] },
    ]) {
      const noText = await invokeService({ body });
      assert.equal(noText.res.status, 400);
      assert.equal(noText.chainCalls, 0);
    }

    const demoRes = await invokeService({ env: { ...liveEnv, DEMO_MODE: "true" } });
    assert.equal(demoRes.res.status, 400);
    assert.equal(demoRes.chainCalls, 0);

    const noKey = await invokeService({ env: { AGENT_CHAIN_ENABLED: "true", DEMO_MODE: "false", ANTHROPIC_API_KEY: " " } });
    assert.equal(noKey.res.status, 503);
    assert.equal(noKey.chainCalls, 0);
    assert.equal(/anthropic/i.test(JSON.stringify(noKey.res.body)), false);
  });

  test("5. đường thành công trả 200 đủ trường hợp đồng và draft đã qua composeVietYDraft", async () => {
    const ticks = [1000, 1180];
    const { res, chainCalls, recordCalls } = await invokeService({
      now: () => ticks.shift() ?? 1180,
    });
    assert.equal(res.status, 200);
    assert.equal(chainCalls, 1);
    assert.equal(recordCalls, 1);
    assert.equal(res.body.mode, "live");
    assert.equal(res.body.provider, "agent-chain");
    assert.equal(res.body.bulletCount, 1);
    assert.deepEqual(res.body.sourcesUsed, ["ghi âm"]);
    assert.equal(res.body.durationMs, 180);
    assert.equal(res.body.agentRun.status, "ok");
    assert.equal(res.body.agentRun.degraded, false);
    assert.equal(res.body.agentRun.steps.length, 5);

    const expectedDraft = composeVietYDraft({
      caseRecord: getCaseForUser(doctor1, "CA-001").body.case,
      speechText: "Ho khan 3 ngày",
      handwritingText: "",
      doctorNote: "",
      bulletDraft: "- Ho khan 3 ngày [Nguồn: ghi âm]",
      computedLabs: [],
    });
    assert.equal(res.body.draft, expectedDraft);
    assert.ok(res.body.draft.includes("1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)"));
    assert.ok(res.body.draft.includes("- Ho khan 3 ngày [Nguồn: ghi âm]"));
  });

  test("6. hậu kiểm loại bỏ dòng bịa hoặc dòng thiếu [Nguồn: ...] và trả 422 nếu không còn dòng hợp lệ", async () => {
    const partial = await invokeService({
      runChain: async () => ({
        status: "ok",
        degraded: false,
        steps: fiveOkSteps,
        draft: [
          "- Ho khan 3 ngày [Nguồn: ghi âm]",
          "- Đau ngực dữ dội lan lên vai trái khó thở [Nguồn: ghi âm]",
          "- Ho khan 3 ngày nhưng không gắn nguồn",
        ].join("\n"),
      }),
    });
    assert.equal(partial.res.status, 200);
    assert.equal(partial.res.body.bulletCount, 1);
    assert.ok(partial.res.body.draft.includes("- Ho khan 3 ngày [Nguồn: ghi âm]"));
    assert.equal(partial.res.body.draft.includes("Đau ngực dữ dội"), false);
    assert.equal(partial.res.body.draft.includes("không gắn nguồn"), false);

    const emptyAfterFilter = await invokeService({
      runChain: async () => ({
        status: "ok",
        degraded: false,
        steps: fiveOkSteps,
        draft: [
          "- Đau ngực dữ dội lan lên vai trái khó thở [Nguồn: ghi âm]",
          "- Ho khan 3 ngày nhưng thiếu thẻ nguồn",
        ].join("\n"),
      }),
    });
    assert.equal(emptyAfterFilter.res.status, 422);
    assert.equal("draft" in emptyAfterFilter.res.body, false);
  });

  test("7. ánh xạ trạng thái chuỗi: blocked -> 422, timeout -> 504, error -> 502 kèm agentRun.status đúng và không có draft", async () => {
    for (const [chainStatus, httpStatus] of [["blocked", 422], ["timeout", 504], ["error", 502]]) {
      const { res } = await invokeService({
        runChain: async () => ({
          status: chainStatus,
          degraded: false,
          steps: fiveOkSteps,
          draft: "- Ho khan 3 ngày [Nguồn: ghi âm]",
        }),
      });
      assert.equal(res.status, httpStatus);
      assert.equal(res.body.agentRun.status, chainStatus);
      assert.equal("draft" in res.body, false);
    }
  });
});
