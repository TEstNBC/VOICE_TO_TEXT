// Bộ điều phối (orchestrator) chạy chuỗi agent A1 -> (A2 || A3) -> A4 -> A5.
// Áp dụng trần tổng thời gian, timeout từng bước, retry 1 lần cho lỗi tạm thời,
// kiểm tra hợp đồng vào/ra và không lưu/log nội dung khám trong kết quả bước.

import { GLOBAL_RUN_BUDGET_MS } from "./contracts.js";
import { MOCK_AGENTS } from "./mock-agents.js";
import { createTaggedError, executeStep } from "./orchestrator-step.js";

// Chạy toàn bộ chuỗi A1 -> (A2, A3 song song) -> A4 -> A5
export async function runAgentChain({
  caseCode = "CA-001",
  input = {},
  agents = MOCK_AGENTS,
  budgetMs = GLOBAL_RUN_BUDGET_MS,
} = {}) {
  // Chỉ dùng MOCK_AGENTS khi KHÔNG truyền agents. Nếu có truyền mà thiếu agent nào thì để ra AGENT_UNAVAILABLE,
  // tránh việc quên khai báo agent thật rồi lặng lẽ đưa dữ liệu giả vào bản nháp.
  const resolvedAgents = agents ?? MOCK_AGENTS;
  const steps = [];

  // Trần tổng thời gian cho cả lần chạy dùng AbortController
  const globalController = new AbortController();
  const globalTimer = setTimeout(() => {
    globalController.abort(createTaggedError("GLOBAL_TIMEOUT"));
  }, budgetMs);

  const run = (agentId, agentInput) =>
    executeStep({
      agentId,
      agentFn: resolvedAgents[agentId],
      agentInput,
      globalSignal: globalController.signal,
    });

  try {
    // Bước 1: A1 làm sạch lời khám
    const a1 = await run("A1", { caseRef: caseCode, speechText: input?.speechText ?? "" });
    steps.push(a1.step);
    if (a1.globalTimeout || globalController.signal.aborted) return { status: "timeout", steps };
    if (!a1.ok) return { status: "error", steps };

    // Bước 2: A2 và A3 chạy song song bằng Promise.all
    const [a2, a3] = await Promise.all([
      run("A2", { caseRef: caseCode, labText: input?.labText ?? "" }),
      run("A3", { caseRef: caseCode, imageRef: input?.imageRef ?? "" }),
    ]);
    steps.push(a2.step, a3.step);
    if (a2.globalTimeout || a3.globalTimeout || globalController.signal.aborted) {
      return { status: "timeout", steps };
    }

    // Nếu A2 hoặc A3 lỗi cục bộ, A4 vẫn chạy với nguồn thay thế rỗng
    const labItems = a2.ok
      ? a2.output.labItems.map(({ name, value }) => ({ name, value }))
      : [];
    const handwritingText = a3.ok ? a3.output.handwritingText : "";

    // Bước 3: A4 gộp bản nháp
    const a4 = await run("A4", {
      caseRef: caseCode,
      points: a1.output.points,
      labItems,
      handwritingText,
    });
    steps.push(a4.step);
    if (a4.globalTimeout || globalController.signal.aborted) return { status: "timeout", steps };
    if (!a4.ok) return { status: "error", steps };

    // Bước 4: A5 soát an toàn luôn chạy cuối
    const a5 = await run("A5", { caseRef: caseCode, draft: a4.output.draft });
    if (a5.ok && !a5.output.passed) {
      steps.push({ ...a5.step, status: "blocked" });
      // Chỉ chuyển mã lỗi ngắn của A5 (không kèm nội dung nháp) để giao diện giải thích lý do chặn
      const issueCodes = Array.isArray(a5.output.issueCodes)
        ? a5.output.issueCodes.filter((code) => typeof code === "string")
        : [];
      return { status: "blocked", steps, issueCodes };
    }
    steps.push(a5.step);
    if (a5.globalTimeout || globalController.signal.aborted) return { status: "timeout", steps };
    if (!a5.ok) return { status: "error", steps };

    // degraded=true khi A2 hoặc A3 lỗi nhưng A4 vẫn gộp bằng nguồn rỗng: bản nháp thiếu nguồn, người gọi phải báo cho bác sĩ
    const degraded = !a2.ok || !a3.ok;
    return { status: "ok", degraded, steps, draft: a4.output.draft };
  } finally {
    clearTimeout(globalTimer);
  }
}
