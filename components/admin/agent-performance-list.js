// Hiệu năng từng agent: màn hình hẹp (dưới sm) hiện thẻ, từ sm trở lên hiện bảng.
// Thẻ và bảng dùng chung METRICS nên nhãn và cách định dạng số chỉ khai báo một chỗ.

const METRICS = [
  { key: "errorRatePercent", label: "Lỗi %", suffix: "%", cls: "font-medium" },
  { key: "avgMs", label: "TB (ms)" },
  { key: "maxMs", label: "Tối đa (ms)" },
  { key: "retries", label: "Thử lại" },
];

// Ghép số với đơn vị (nếu có)
function formatMetric(row, metric) {
  return `${row[metric.key] ?? ""}${metric.suffix ?? ""}`;
}

// Tên agent: mã in đậm kèm mô tả
function AgentName({ row }) {
  return (
    <>
      <span className="font-semibold">{row.agentId}</span>
      <span className="text-muted"> · {row.label}</span>
    </>
  );
}

export default function AgentPerformanceList({ rows }) {
  return (
    <>
      <ul className="mt-2 space-y-2 sm:hidden">
        {rows.map((row) => (
          <li key={row.agentId} className="min-w-0 rounded-xl border border-line bg-paper p-3 text-xs">
            <p className="break-words text-ink">
              <AgentName row={row} />
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
              {METRICS.map((metric) => (
                <div key={metric.key} className="min-w-0">
                  <dt className="text-[11px] text-muted">{metric.label}</dt>
                  <dd className={`break-words text-ink ${metric.cls ?? ""}`}>{formatMetric(row, metric)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <div className="mt-2 hidden overflow-x-auto rounded-xl border border-line sm:block">
        <table className="w-full min-w-[460px] border-collapse text-left text-xs">
          <thead className="bg-page text-[11px] text-muted">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-semibold">Agent</th>
              {METRICS.map((metric) => (
                <th key={metric.key} className="px-3 py-2 font-semibold">{metric.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.agentId} className="bg-paper">
                <td className="px-3 py-2 text-ink">
                  <AgentName row={row} />
                </td>
                {METRICS.map((metric) => (
                  <td key={metric.key} className={`px-3 py-2 text-ink ${metric.cls ?? ""}`}>
                    {formatMetric(row, metric)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
