// Kiểm thử T29 bước 7: bộ agent giả cục bộ (agent-set-mock.js) và chế độ AGENT_CHAIN_MOCK=true.
// Không gọi mạng, không cần ANTHROPIC_API_KEY, không cần DATABASE_URL.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { validateAgentOutput } from "../lib/agents/contracts.js";
import { createMockAgentSet } from "../lib/agents/agent-set-mock.js";
import {
  isAgentChainMock,
  runAgentChainForUser,
} from "../lib/agents/agent-run-service.js";

const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const mockEnv = {
  AGENT_CHAIN_ENABLED: "true",
  AGENT_CHAIN_MOCK: "true",
  DEMO_MODE: "true",
};

// fetchImpl giả ném lỗi ngay để chứng minh chế độ mock không bao giờ gọi mạng
async function forbidFetch() {
  throw new Error("Không được gọi fetch trong chế độ AGENT_CHAIN_MOCK");
}

describe("T29 bước 7 — createMockAgentSet và isAgentChainMock", () => {
  test("1. isAgentChainMock chỉ trả true khi bằng 'true' (bỏ khoảng trắng, không phân biệt hoa thường)", () => {
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "true" }), true);
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "  TRUE " }), true);
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "false" }), false);
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "1" }), false);
    assert.equal(isAgentChainMock({}), false);
  });

  test("2. A1 tách lời khám thành tối đa 20 ý (<= 500 ký tự), giữ nguyên chữ; lời khám rỗng trả points: []", async () => {
    const agents = createMockAgentSet({ payload: {} });

    const emptyRes = await agents.A1({ caseRef: "CA-001", speechText: "   " });
    assert.deepEqual(emptyRes, { points: [] });
    assert.equal(validateAgentOutput("A1", emptyRes).ok, true);

    const manySentences = Array.from({ length: 25 }, (_, i) => `Triệu chứng số ${i + 1} nhiệt độ 38.5 độ.`).join(" ");
    const manyRes = await agents.A1({ caseRef: "CA-001", speechText: manySentences });
    assert.equal(manyRes.points.length, 20);
    assert.ok(manyRes.points[0].includes("38.5"));
    assert.equal(validateAgentOutput("A1", manyRes).ok, true);

    const longRes = await agents.A1({ caseRef: "CA-001", speechText: "a".repeat(650) });
    assert.equal(longRes.points.length, 1);
    assert.equal(longRes.points[0].length, 500);
    assert.equal(validateAgentOutput("A1", longRes).ok, true);
  });

  test("3. A2, A3 chuyển tiếp dữ liệu payload và A4 chỉ gắn nguồn có dữ liệu, bỏ dấu [?]", async () => {
    const payload = {
      computedLabs: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0-10,0" }],
      handwritingText: "Huyết áp 130/80 [?]\n- Mạch 82 lần/phút",
    };
    const agents = createMockAgentSet({ payload });

    const a2 = await agents.A2({ caseRef: "CA-001", labText: "" });
    assert.equal(validateAgentOutput("A2", a2).ok, true);
    assert.equal(a2.labItems.length, 1);
    assert.equal(a2.labItems[0].name, "WBC");

    const a3 = await agents.A3({ caseRef: "CA-001", imageRef: "" });
    assert.equal(validateAgentOutput("A3", a3).ok, true);
    assert.equal(a3.uncertainCount, 0);

    const a4Both = await agents.A4({
      caseRef: "CA-001",
      points: ["Ho khan 3 ngày"],
      labItems: a2.labItems,
      handwritingText: a3.handwritingText,
    });
    assert.equal(validateAgentOutput("A4", a4Both).ok, true);
    assert.deepEqual(a4Both.draft.split("\n"), [
      "- Ho khan 3 ngày [Nguồn: ghi âm]",
      "- Huyết áp 130/80 [Nguồn: viết tay]",
      "- Mạch 82 lần/phút [Nguồn: viết tay]",
    ]);

    const a4SpeechOnly = await agents.A4({
      caseRef: "CA-001",
      points: ["Sốt nhẹ chiều"],
      labItems: [],
      handwritingText: "",
    });
    assert.equal(a4SpeechOnly.draft, "- Sốt nhẹ chiều [Nguồn: ghi âm]");
    assert.equal(a4SpeechOnly.draft.includes("viết tay"), false);
  });

  test("4. A5 vẫn chạy lớp lọc code thật (chặn PII và kê đơn) nhưng không gọi mạng", async () => {
    const agents = createMockAgentSet({ payload: {} });

    const okRes = await agents.A5({
      caseRef: "CA-001",
      draft: "- Ho khan 3 ngày, không sốt [Nguồn: ghi âm]",
    });
    assert.deepEqual(okRes, { passed: true, issueCodes: [] });

    const piiRes = await agents.A5({
      caseRef: "CA-001",
      draft: "- Liên hệ số 0912345678 khi đau [Nguồn: ghi âm]",
    });
    assert.equal(piiRes.passed, false);
    assert.ok(piiRes.issueCodes.includes("PII_FOUND"));

    const rxRes = await agents.A5({
      caseRef: "CA-001",
      draft: "- Kê đơn Paracetamol 500mg ngày 3 lần [Nguồn: ghi âm]",
    });
    assert.equal(rxRes.passed, false);
    assert.ok(rxRes.issueCodes.includes("RX_OR_DIAGNOSIS"));
  });
});

describe("T29 bước 7 — runAgentChainForUser với AGENT_CHAIN_MOCK=true", () => {
  test("5. chạy đủ A1..A5 cục bộ khi DEMO_MODE=true và không có khóa Claude, trả mode demo và provider agent-chain-mock", async () => {
    let recordCalls = 0;
    const res = await runAgentChainForUser({
      user: doctor1,
      body: {
        caseId: "CA-001",
        speechText: "Ho khan 3 ngày. Đau họng nhẹ vào buổi sáng.",
        handwritingText: "Huyết áp 125/80 [?]",
        labItems: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0-10,0" }],
      },
      env: mockEnv,
      fetchImpl: forbidFetch,
      recordRun: async () => {
        recordCalls += 1;
      },
    });

    assert.equal(res.status, 200);
    assert.equal(recordCalls, 0);
    assert.equal(res.body.mode, "demo");
    assert.equal(res.body.provider, "agent-chain-mock");
    assert.equal(res.body.agentRun.status, "ok");
    assert.equal(res.body.agentRun.steps.length, 5);
    assert.ok(res.body.agentRun.steps.every((s) => s.status === "ok"));
    assert.ok(res.body.draft.includes("- Ho khan 3 ngày. [Nguồn: ghi âm]"));
    assert.ok(res.body.draft.includes("- Huyết áp 125/80 [Nguồn: viết tay]"));
    assert.ok(res.body.draft.includes("WBC"));
    assert.equal(res.body.draft.includes("125/80 [?] [Nguồn: viết tay]"), false);
  });

  test("6. chế độ mock vẫn giữ nguyên kiểm tra cờ bật, quyền ca, ghi chú bác sĩ, nguồn rỗng và chặn A5 thật", async () => {
    const disabled = await runAgentChainForUser({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "Ho khan" },
      env: { AGENT_CHAIN_ENABLED: "false", AGENT_CHAIN_MOCK: "true" },
      fetchImpl: forbidFetch,
    });
    assert.equal(disabled.status, 404);

    const forbiddenCase = await runAgentChainForUser({
      user: doctor1,
      body: { caseId: "CA-004", speechText: "Ho khan" },
      env: mockEnv,
      fetchImpl: forbidFetch,
    });
    assert.equal(forbiddenCase.status, 403);

    const blockedByA5 = await runAgentChainForUser({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "Số điện thoại 0912345678 đau đầu" },
      env: mockEnv,
      fetchImpl: forbidFetch,
    });
    assert.equal(blockedByA5.status, 422);
    assert.equal(blockedByA5.body.agentRun.status, "blocked");
    assert.equal("draft" in blockedByA5.body, false);
  });
});

// T38: chế độ giả không đọc lại ảnh (không gọi OCR), nên A2/A3 không có compareWarnings
describe("T38 — chế độ giả bỏ qua đối chiếu ảnh", () => {
  test("có gửi ảnh vẫn không đối chiếu", async () => {
    const fakeFile = { size: 10, type: "image/png", arrayBuffer: async () => new ArrayBuffer(10) };
    const res = await runAgentChainForUser({
      user: doctor1,
      body: { caseId: "CA-001", speechText: "Ho khan 3 ngày.", handwritingText: "Huyết áp 125/80" },
      files: { handwritingImage: fakeFile, labFile: fakeFile, redactedConfirmed: "true" },
      env: mockEnv,
      fetchImpl: forbidFetch,
    });
    assert.equal(res.status, 200);
    const steps = res.body.agentRun?.steps ?? [];
    assert.ok(steps.every((s) => s.compareWarnings === undefined));
  });
});
