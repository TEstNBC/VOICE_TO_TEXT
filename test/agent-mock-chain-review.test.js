// Kiểm thử T29 bước 7 (sau soát): chặn mock ở production, bỏ qua recordRun khi chạy giả và gắn nhãn BẢN GIẢ LẬP.
// Không gọi mạng thật, không cần ANTHROPIC_API_KEY hay DATABASE_URL; chỉ dùng dữ liệu giả với ca CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildMockNoticeBullet } from "../lib/agents/agent-set-mock.js";
import { isAgentChainMock, runAgentChainForUser } from "../lib/agents/agent-run-service.js";

const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const mockEnv = { AGENT_CHAIN_ENABLED: "true", AGENT_CHAIN_MOCK: "true" };
const baseBody = { caseId: "CA-001", speechText: "Ho khan 3 ngày. Không sốt." };
const MOCK_NOTICE_TEXT = "BẢN GIẢ LẬP, không phải kết quả của Claude";

// fetchImpl giả ném lỗi ngay nếu bị gọi để đảm bảo kiểm thử không chạm mạng
async function forbidFetch() {
  throw new Error("Không được gọi fetch trong kiểm thử T29 bước 7 sau soát");
}

describe("T29 bước 7 (sau soát) — chặn production, nhãn giả lập và không ghi metadata", () => {
  test("1. isAgentChainMock trả false khi NODE_ENV là production (không phân biệt hoa thường/khoảng trắng), true ở dev hoặc vắng NODE_ENV", () => {
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "true", NODE_ENV: "production" }), false);
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "true", NODE_ENV: "Production " }), false);
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "true", NODE_ENV: "  PRODUCTION " }), false);
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "true", NODE_ENV: "development" }), true);
    assert.equal(isAgentChainMock({ AGENT_CHAIN_MOCK: "true" }), true);
  });

  test("2. NODE_ENV=production bỏ qua AGENT_CHAIN_MOCK=true, đi nhánh thật: thiếu khóa trả 503 (hoặc 400 khi DEMO_MODE=true), không dùng bộ giả", async () => {
    const cases = [
      [{}, 503],
      [{ DEMO_MODE: "false" }, 503],
      [{ DEMO_MODE: "true" }, 400],
    ];
    for (const [extraEnv, expectedStatus] of cases) {
      let chainCalls = 0;
      let recordCalls = 0;
      const res = await runAgentChainForUser({
        user: doctor1,
        body: baseBody,
        env: { ...mockEnv, NODE_ENV: "production", ...extraEnv },
        fetchImpl: forbidFetch,
        runChain: async () => {
          chainCalls += 1;
          return { status: "ok", degraded: false, steps: [], draft: "- Ho khan 3 ngày. [Nguồn: ghi âm]" };
        },
        recordRun: async () => {
          recordCalls += 1;
        },
      });
      assert.notEqual(res.status, 200);
      assert.equal(res.status, expectedStatus);
      assert.notEqual(res.body.provider, "agent-chain-mock");
      assert.equal(chainCalls, 0);
      assert.equal(recordCalls, 0);
    }
  });

  test("3. chế độ giả thành công: draft chứa đúng 1 lần nhãn BẢN GIẢ LẬP và nhãn nguồn khớp nguồn đang bật", async () => {
    const res = await runAgentChainForUser({
      user: doctor1,
      body: baseBody,
      env: mockEnv,
      fetchImpl: forbidFetch,
    });
    assert.equal(res.status, 200);
    const occurrences = res.body.draft.split(MOCK_NOTICE_TEXT).length - 1;
    assert.equal(occurrences, 1);

    const noticeLine = res.body.draft.split(/\r?\n/).find((line) => line.includes(MOCK_NOTICE_TEXT));
    assert.ok(noticeLine, "phải tìm thấy dòng bullet chứa nhãn giả lập");
    assert.equal(noticeLine, `- [${MOCK_NOTICE_TEXT}] [Nguồn: ghi âm]`);
    const sourceMatch = noticeLine.match(/\[Nguồn:\s*([^\]]+)\]\s*$/);
    assert.ok(sourceMatch && res.body.sourcesUsed.includes(sourceMatch[1]));
  });

  test("4. chế độ giả với recordRun ném lỗi: vẫn trả 200 và recordRun tuyệt đối không bị gọi", async () => {
    let recordCalls = 0;
    const res = await runAgentChainForUser({
      user: doctor1,
      body: baseBody,
      env: mockEnv,
      fetchImpl: forbidFetch,
      recordRun: async () => {
        recordCalls += 1;
        throw new Error("Không được gọi recordRun ở chế độ giả");
      },
    });
    assert.equal(res.status, 200);
    assert.equal(recordCalls, 0);
  });

  test("5. chế độ thật (mock tắt, có khóa giả, runChain trả ok): recordRun gọi đúng 1 lần và draft không chứa BẢN GIẢ LẬP", async () => {
    let recordCalls = 0;
    const res = await runAgentChainForUser({
      user: doctor1,
      body: baseBody,
      env: {
        AGENT_CHAIN_ENABLED: "true",
        AGENT_CHAIN_MOCK: "false",
        DEMO_MODE: "false",
        ANTHROPIC_API_KEY: "fake-live-key",
      },
      fetchImpl: forbidFetch,
      runChain: async () => ({
        status: "ok",
        degraded: false,
        steps: [{ agentId: "A1", status: "ok", durationMs: 12, attempts: 1 }],
        draft: "- Ho khan 3 ngày. [Nguồn: ghi âm]",
      }),
      recordRun: async () => {
        recordCalls += 1;
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.mode, "live");
    assert.equal(res.body.provider, "agent-chain");
    assert.equal(recordCalls, 1);
    assert.equal(res.body.draft.includes("BẢN GIẢ LẬP"), false);
  });

  test("6. buildMockNoticeBullet không đối số hoặc chuỗi khoảng trắng dùng nguồn mặc định 'ghi âm', luôn bắt đầu '- ' và kết thúc ']'", () => {
    for (const rawSource of [undefined, "  "]) {
      const bullet = buildMockNoticeBullet(rawSource);
      assert.ok(bullet.startsWith("- "));
      assert.ok(bullet.endsWith("]"));
      assert.equal(bullet, `- [${MOCK_NOTICE_TEXT}] [Nguồn: ghi âm]`);
    }
    const hwBullet = buildMockNoticeBullet("viết tay");
    assert.ok(hwBullet.startsWith("- "));
    assert.ok(hwBullet.endsWith("]"));
    assert.equal(hwBullet, `- [${MOCK_NOTICE_TEXT}] [Nguồn: viết tay]`);
  });

  test("7. kiểm thử tĩnh .env.example: có dòng AGENT_CHAIN_MOCK=false và cảnh báo nhắc NODE_ENV=production", async () => {
    const envExample = await readFile(new URL("../.env.example", import.meta.url), "utf8");
    assert.match(envExample, /^AGENT_CHAIN_MOCK=false\r?$/m);
    assert.match(envExample, /^#.*NODE_ENV=production/m);
  });
});
