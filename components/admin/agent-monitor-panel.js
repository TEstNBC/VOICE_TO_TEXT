"use client";

// Phân hệ Giám sát chuỗi agent (/admin): hiển thị sức khỏe A1..A5 và 20 lần chạy gần nhất.
// Chỉ hiển thị metadata vận hành (không userId, không email bác sĩ, không nội dung khám).

import { useEffect, useState } from "react";

const RUN_STATUS_META = {
  done: { label: "Thành công", cls: "bg-ok-soft text-ok-ink" },
  failed: { label: "Lỗi", cls: "border border-alert-line bg-alert-soft text-alert-ink" },
  blocked: { label: "Bị chặn", cls: "border border-alert-line bg-alert-soft text-alert-ink" },
  timeout: { label: "Quá giờ", cls: "border border-alert-line bg-alert-soft text-alert-ink" },
};

// Định dạng thời gian bắt đầu ngắn gọn theo múi giờ Việt Nam
function formatTime(isoValue) {
  if (!isoValue) return "-";
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// Chuyển mili-giây sang chuỗi giây ngắn gọn
function formatSec(ms) {
  const num = Number(ms);
  return Number.isFinite(num) && num > 0 ? `${(num / 1000).toFixed(1)}s` : "0.0s";
}

export default function AgentMonitorPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    async function fetchMonitor() {
      try {
        const res = await fetch("/api/admin/agent-monitor", { method: "GET", cache: "no-store", signal: controller.signal });
        const payload = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          // Chỉ tin câu lỗi của API với mã đã biết; lỗi từ proxy dùng câu mặc định. Bỏ số liệu cũ để không tưởng là mới
          setData(null);
          setError([401, 403, 503].includes(res.status) && typeof payload?.error === "string" ? payload.error : "Không thể tải dữ liệu giám sát chuỗi agent.");
          return;
        }
        setData(payload);
        setError("");
      } catch {
        if (!cancelled) { setData(null); setError("Không thể kết nối máy chủ để tải dữ liệu giám sát."); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchMonitor();
    return () => { cancelled = true; controller.abort(); };
  }, [reloadTick]);

  // Kích hoạt tải lại dữ liệu khi bấm Làm mới hoặc Thử lại
  function handleRefresh() {
    setLoading(true);
    setError("");
    setReloadTick((n) => n + 1);
  }

  const totals = data?.totals;
  const perAgent = Array.isArray(data?.perAgent) ? data.perAgent : [];
  const recent = Array.isArray(data?.recent) ? data.recent : [];
  const issueCount = (totals?.failed ?? 0) + (totals?.blocked ?? 0) + (totals?.timeout ?? 0);
  const summaryCards = [
    { label: "Số lần chạy", value: totals?.runs ?? 0, cls: "text-ink" },
    { label: "Thành công", value: totals?.done ?? 0, cls: "text-ok-ink" },
    { label: "Lỗi / chặn / quá giờ", value: issueCount, cls: "text-alert-ink" },
    { label: "Thời gian TB", value: formatSec(totals?.avgTotalMs), cls: "text-ink" },
  ];

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-ink">Giám sát chuỗi agent (A1–A5)</h1>
          <p className="mt-0.5 text-xs text-muted">
            Thống kê trên tối đa 200 lần chạy gần nhất; Lỗi % không tính bước bị bỏ qua. Token chưa được ghi nhận.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="shrink-0 rounded-xl border border-line bg-page px-3 py-1.5 text-xs font-semibold text-ink transition-opacity disabled:opacity-60"
        >
          {loading ? "Đang tải..." : "Làm mới"}
        </button>
      </div>

      {error ? (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alert-line bg-alert-soft px-3.5 py-2.5 text-xs text-alert-ink">
          <span className="break-words">{error}</span>
          <button type="button" onClick={handleRefresh} disabled={loading} className="rounded-lg border border-alert-line bg-paper px-2.5 py-1 text-[11px] font-semibold text-alert-ink">
            Thử lại
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <p className="mt-5 rounded-xl border border-line bg-page p-5 text-center text-xs text-muted">
          Đang tải dữ liệu giám sát chuỗi agent...
        </p>
      ) : null}

      {!loading && !error && (!totals || totals.runs === 0) ? (
        <p className="mt-5 rounded-xl border border-line bg-page p-5 text-center text-xs text-muted">
          Chưa có lần chạy nào
        </p>
      ) : null}

      {totals && totals.runs > 0 ? (
        <div className="mt-4 space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {summaryCards.map((card) => (
              <div key={card.label} className="min-w-0 rounded-xl border border-line bg-page p-3">
                <p className="text-[11px] text-muted">{card.label}</p>
                <p className={`mt-1 text-xl font-bold ${card.cls}`}>{card.value}</p>
              </div>
            ))}
          </div>

          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-ink">Hiệu năng từng agent</h2>
            <div className="mt-2 overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                <thead className="bg-page text-[11px] text-muted">
                  <tr className="border-b border-line">
                    <th className="px-3 py-2 font-semibold">Agent</th>
                    <th className="px-3 py-2 font-semibold">Lỗi %</th>
                    <th className="px-3 py-2 font-semibold">TB (ms)</th>
                    <th className="px-3 py-2 font-semibold">Tối đa (ms)</th>
                    <th className="px-3 py-2 font-semibold">Thử lại</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {perAgent.map((row) => (
                    <tr key={row.agentId} className="bg-paper">
                      <td className="px-3 py-2 text-ink">
                        <span className="font-semibold">{row.agentId}</span>
                        <span className="text-muted"> · {row.label}</span>
                      </td>
                      <td className="px-3 py-2 font-medium text-ink">{row.errorRatePercent}%</td>
                      <td className="px-3 py-2 text-ink">{row.avgMs}</td>
                      <td className="px-3 py-2 text-ink">{row.maxMs}</td>
                      <td className="px-3 py-2 text-ink">{row.retries}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-ink">20 lần chạy gần nhất</h2>
            <ul className="mt-2 space-y-2">
              {recent.map((run) => {
                const statusMeta = RUN_STATUS_META[run.status] ?? RUN_STATUS_META.failed;
                return (
                  <li key={run.id} className="min-w-0 rounded-xl border border-line bg-page p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-ink">{run.caseRef}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        {run.degraded ? (
                          <span className="rounded-full border border-alert-line bg-alert-soft px-2 py-0.5 text-[11px] font-semibold text-alert-ink">
                            degraded
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[11px] text-muted">
                        {formatSec(run.totalMs)} · {formatTime(run.startedAt)}
                      </span>
                    </div>
                    {run.errorCode ? (
                      <p className="mt-1 break-words text-[11px] text-alert-ink">Mã lỗi: {run.errorCode}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}
