// Kiểm thử T29 bước 7: chế độ giả cho chuỗi agent qua runAgentChainForUser, hợp đồng A1..A5 và điều kiện tĩnh.
// Không gọi mạng thật, không cần ANTHROPIC_API_KEY hay DATABASE_URL; chỉ dùng dữ liệu giả với ca CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getCaseForUser } from "../lib/cases.js";
import { checkOcrDoctorAuth } from "../lib/ocr/ocr-service.js";
import { validateAgentOutput } from "../lib/agents/contracts.js";
import { createMockAgentSet } from "../lib/agents/agent-set-mock.js";
import { runAgentChainForUser } from "../lib/agents/agent-run-service.js";

const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const admin = { id: "user_admin_demo", role: "admin" };
const mockOnEnv = { AGENT_CHAIN_ENABLED: "true", AGENT_CHAIN_MOCK: "true" };
const baseBody = { caseId: "CA-001", speechText: "Ho khan 3 ngày. Không sốt." };

// fetchImpl giả luôn ném lỗi nếu bị gọi để chứng minh chế độ mock không chạm mạng
async function forbidFetch() {
  throw new Error("Không được gọi fetch khi kiểm thử chuỗi agent giả");
}

// Bỏ comment dòng/khối trong mã JS nhưng giữ nguyên chuỗi ký tự để soát tĩnh chính xác
function stripJsComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\/|(["'`])(?:\\.|(?!\1)[\s\S])*\1|\/\/.*$/gm, (m, q) => (q ? m : ""));
}

// Gọi runAgentChainForUser với fetchImpl cấm mạng và đếm số lần recordRun được gọi
async function invokeMockService(overrides = {}) {
  let recordCalls = 0;
  const recordRun = async () => { recordCalls += 1; };
  const res = await runAgentChainForUser({ user: doctor1, body: baseBody, env: mockOnEnv, fetchImpl: forbidFetch, recordRun, ...overrides });
  return { res, recordCalls };
}

describe("T29 bước 7 — runAgentChainForUser ở chế độ giả (AGENT_CHAIN_MOCK)", () => {
  test("1. mock tắt (vắng hoặc 'false') giữ nguyên hành vi cũ: thiếu ANTHROPIC_API_KEY -> 503, DEMO_MODE=true -> 400", async () => {
    for (const mockFlag of [{}, { AGENT_CHAIN_MOCK: "false" }]) {
      let chainCalls = 0;
      const countChain = async () => { chainCalls += 1; return { status: "ok", degraded: false, steps: [], draft: "" }; };

      const noKey = await invokeMockService({
        env: { AGENT_CHAIN_ENABLED: "true", DEMO_MODE: "false", ...mockFlag },
        runChain: countChain,
      });
      assert.equal(noKey.res.status, 503);
      assert.equal(/anthropic/i.test(JSON.stringify(noKey.res.body)), false);
      assert.equal(noKey.recordCalls, 0);

      const demoRes = await invokeMockService({
        env: { AGENT_CHAIN_ENABLED: "true", DEMO_MODE: "true", ANTHROPIC_API_KEY: "fake-key", ...mockFlag },
        runChain: countChain,
      });
      assert.equal(demoRes.res.status, 400);
      assert.equal(demoRes.recordCalls, 0);
      assert.equal(chainCalls, 0);
    }
  });

  test("2. mock bật chạy đủ A1..A5 không cần ANTHROPIC_API_KEY với cả DEMO_MODE=true và false, không gọi mạng", async () => {
    for (const DEMO_MODE of ["true", "false"]) {
      const { res, recordCalls } = await invokeMockService({ env: { ...mockOnEnv, DEMO_MODE } });
      assert.equal(res.status, 200);
      assert.equal(recordCalls, 0);
      assert.equal(res.body.mode, "demo");
      assert.equal(res.body.provider, "agent-chain-mock");
      assert.ok(res.body.draft.includes("[Nguồn: ghi âm]"));
      assert.ok(res.body.bulletCount > 0);
      assert.equal(res.body.agentRun.status, "ok");
      assert.deepEqual(
        res.body.agentRun.steps.map((s) => [s.agentId, s.status]),
        [["A1", "ok"], ["A2", "ok"], ["A3", "ok"], ["A4", "ok"], ["A5", "ok"]],
      );
    }
  });

  test("3. mock bật nhưng AGENT_CHAIN_ENABLED tắt vẫn trả 404 trước cả bước xác thực", async () => {
    for (const flagEnv of [{}, { AGENT_CHAIN_ENABLED: "false" }, { AGENT_CHAIN_ENABLED: "0" }]) {
      for (const candidateUser of [null, doctor1]) {
        let chainCalls = 0;
        const { res, recordCalls } = await invokeMockService({
          user: candidateUser,
          env: { AGENT_CHAIN_MOCK: "true", ...flagEnv },
          runChain: async () => { chainCalls += 1; return { status: "ok", degraded: false, steps: [], draft: "" }; },
        });
        assert.equal(res.status, 404);
        assert.deepEqual(res.body, { error: "Không tìm thấy." });
        assert.equal(chainCalls, 0);
        assert.equal(recordCalls, 0);
      }
    }
  });

  test("4. mock bật vẫn chặn user null/admin, ca không thuộc bác sĩ, ghi chú bác sĩ và thiếu lời khám + viết tay", async () => {
    for (const candidate of [null, admin]) {
      const expectedAuth = checkOcrDoctorAuth(candidate, "chạy chuỗi agent");
      const { res, recordCalls } = await invokeMockService({ user: candidate });
      assert.equal(res.status, expectedAuth.status);
      assert.deepEqual(res.body, expectedAuth.body);
      assert.equal(recordCalls, 0);
    }
    for (const caseId of ["CA-004", "CA-999"]) {
      const expectedCase = getCaseForUser(doctor1, caseId);
      const { res, recordCalls } = await invokeMockService({ body: { caseId, speechText: "Ho khan 3 ngày." } });
      assert.equal(res.status, expectedCase.status);
      assert.deepEqual(res.body, expectedCase.body);
      assert.equal(recordCalls, 0);
    }
    const withNote = await invokeMockService({
      body: { caseId: "CA-001", speechText: "Ho khan 3 ngày.", doctorNote: "Theo dõi sát" },
    });
    assert.equal(withNote.res.status, 400);
    assert.equal(withNote.recordCalls, 0);

    for (const body of [
      { caseId: "CA-001", speechText: "   ", handwritingText: "  " },
      { caseId: "CA-001", labItems: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0-10,0" }] },
    ]) {
      const emptyText = await invokeMockService({ body });
      assert.equal(emptyText.res.status, 400);
      assert.equal(emptyText.recordCalls, 0);
    }
  });

  test("5. mock bật gắn đúng nhãn [Nguồn: viết tay] và không sinh dòng nội dung của nguồn không có dữ liệu", async () => {
    // Tách riêng ý nhãn giả lập (ngoại lệ hợp lệ) để kiểm tra chặt các dòng nội dung thật
    const stripNotice = (d) => d.split(/\r?\n/).filter((l) => !l.includes("[BẢN GIẢ LẬP, không phải kết quả của Claude]")).join("\n");
    const hwOnly = await invokeMockService({
      body: { caseId: "CA-001", handwritingText: "Mạch 80 lần/phút\nHuyết áp 120/80 mmHg" },
    });
    assert.equal(hwOnly.res.status, 200);
    const hwContent = stripNotice(hwOnly.res.body.draft);
    assert.ok(hwContent.includes("- Mạch 80 lần/phút [Nguồn: viết tay]"));
    assert.equal(hwContent.includes("[Nguồn: ghi âm]"), false);
    assert.equal(hwContent.includes("[Nguồn: xét nghiệm]"), false);

    const speechOnly = await invokeMockService({ body: { caseId: "CA-001", speechText: "Đau đầu âm ỉ 2 ngày." } });
    assert.equal(speechOnly.res.status, 200);
    const speechContent = stripNotice(speechOnly.res.body.draft);
    assert.ok(speechContent.includes("- Đau đầu âm ỉ 2 ngày. [Nguồn: ghi âm]"));
    assert.equal(speechContent.includes("[Nguồn: viết tay]"), false);
    assert.equal(speechContent.includes("[Nguồn: xét nghiệm]"), false);
  });

  test("6. A5 giả vẫn chạy lớp code thật: lời khám chứa SĐT 10 số hoặc câu kê đơn -> blocked -> 422, không lọt draft", async () => {
    for (const unsafeSpeech of ["Gọi số 0987654321 khi sốt cao.", "Kê đơn Paracetamol 500mg ngày 3 lần."]) {
      const { res, recordCalls } = await invokeMockService({ body: { caseId: "CA-001", speechText: unsafeSpeech } });
      assert.equal(res.status, 422);
      assert.equal(recordCalls, 0);
      assert.equal(res.body.agentRun.status, "blocked");
      assert.equal("draft" in res.body, false);
    }
  });
});

describe("T29 bước 7 — hợp đồng createMockAgentSet và kiểm thử tĩnh", () => {
  test("7. createMockAgentSet: A1 rỗng không lỗi, lời khám rất dài <= 20 ý x 500 ký tự, A1..A5 đều đạt validateAgentOutput", async () => {
    const agents = createMockAgentSet({
      payload: { computedLabs: [{ name: "WBC", value: "11,2", unit: "G/L", reference: "4,0-10,0" }], handwritingText: "Mạch 78 lần/phút" },
    });
    assert.deepEqual(await agents.A1({ caseRef: "CA-001", speechText: "" }), { points: [] });
    assert.deepEqual(await agents.A1({}), { points: [] });

    const a1Out = await agents.A1({
      caseRef: "CA-001",
      speechText: Array.from({ length: 26 }, (_, i) => `Câu ${i + 1} ${"x".repeat(540)}.`).join(" "),
    });
    assert.equal(a1Out.points.length, 20);
    assert.ok(a1Out.points.every((p) => p.length <= 500));

    const a2Out = await agents.A2({ caseRef: "CA-001", labText: "" });
    const a3Out = await agents.A3({ caseRef: "CA-001", imageRef: "" });
    const a4Out = await agents.A4({ caseRef: "CA-001", points: ["Ho khan 3 ngày"], labItems: a2Out.labItems, handwritingText: a3Out.handwritingText });
    const a5Out = await agents.A5({ caseRef: "CA-001", draft: a4Out.draft });
    for (const [id, out] of [["A1", a1Out], ["A2", a2Out], ["A3", a3Out], ["A4", a4Out], ["A5", a5Out]]) {
      assert.deepEqual(validateAgentOutput(id, out), { ok: true });
    }
  });

  test("8. tĩnh: agent-set-mock.js sạch mạng/env/log/db, .env.example có AGENT_CHAIN_MOCK=false, service < 200 dòng", async () => {
    const [rawMock, rawService, envExample] = await Promise.all([
      readFile(new URL("../lib/agents/agent-set-mock.js", import.meta.url), "utf8"),
      readFile(new URL("../lib/agents/agent-run-service.js", import.meta.url), "utf8"),
      readFile(new URL("../.env.example", import.meta.url), "utf8"),
    ]);
    for (const source of [rawMock, stripJsComments(rawMock)]) {
      assert.equal(source.includes("fetch("), false);
      assert.equal(source.includes("process.env"), false);
      assert.equal(source.includes("console."), false);
      assert.doesNotMatch(source, /lib\/db/);
    }
    assert.match(envExample, /^AGENT_CHAIN_MOCK=false\r?$/m);
    assert.ok(rawService.replace(/\r?\n$/, "").split(/\r?\n/).length < 200);
  });
});
