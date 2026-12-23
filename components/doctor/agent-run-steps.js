"use client";

// Bảng hiển thị trạng thái 5 bước A1..A5 của chuỗi agent thử nghiệm ngay trong MergePanel.
// Thiết kế gọn, co giãn min-w-0 + flex-wrap + break-words và chữ tối thiểu 11px để không tràn ngang ở màn hình 360px.

import { getCompareWarnings } from "@/lib/agents/agent-run-request";
import { describeAgentRun } from "@/lib/agents/agent-run-view";

const TONE_CLASSES = {
  ok: "bg-ok-soft text-ok-ink",
  alert: "border border-alert-line bg-alert-soft text-alert-ink",
  muted: "border border-line bg-page text-muted",
};

// Hiển thị danh sách 5 bước A1..A5 kèm chip trạng thái, thời gian chạy, nhãn thử lại và cảnh báo degraded
export default function AgentRunSteps({ agentRun }) {
  const { steps, degraded, summary } = describeAgentRun(agentRun);

  return (
    <div className="mt-2.5 min-w-0 rounded-lg border border-line bg-page p-2.5">
      <p className="text-[11px] font-semibold text-muted">
        Trạng thái chuỗi agent (thử nghiệm)
      </p>

      {degraded && summary ? (
        <div
          role="status"
          className="mt-1.5 min-w-0 break-words rounded-md border border-alert-line bg-alert-soft px-2 py-1.5 text-[11px] leading-relaxed text-alert-ink"
        >
          {summary}
        </div>
      ) : null}

      <ul className="mt-2 flex min-w-0 flex-col gap-1.5">
        {steps.map((step) => {
          const chipClass = TONE_CLASSES[step.tone] ?? TONE_CLASSES.muted;
          const compareWarnings = getCompareWarnings(agentRun, step.id);
          return (
            <li
              key={step.id}
              className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-line bg-paper px-2 py-1.5"
            >
              <span className="min-w-0 break-words text-[11px] font-medium text-ink">
                <span className="font-semibold text-brand-ink">{step.id}</span> · {step.label}
              </span>

              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${chipClass}`}>
                  {step.statusLabel}
                </span>
                {step.seconds !== null ? (
                  <span className="text-[11px] text-muted tabular-nums">
                    {step.seconds.toFixed(1)}s
                  </span>
                ) : null}
                {step.retried ? (
                  <span className="inline-flex items-center rounded-full border border-brand-soft-line bg-brand-soft px-1.5 py-0.5 text-[11px] font-medium text-brand-ink">
                    thử lại
                  </span>
                ) : null}
              </div>

              {step.reasons?.length > 0 ? (
                <ul className="basis-full min-w-0 list-disc break-words pl-4 text-[11px] leading-relaxed text-alert-ink">
                  {step.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              ) : null}

              {compareWarnings.length > 0 ? (
                <div className="basis-full min-w-0 break-words rounded-md border border-alert-line bg-alert-soft px-2 py-1 text-[11px] leading-relaxed text-alert-ink">
                  <p className="font-semibold">Đối chiếu ảnh:</p>
                  <ul className="min-w-0 list-disc break-words pl-4 [overflow-wrap:anywhere]">
                    {compareWarnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
