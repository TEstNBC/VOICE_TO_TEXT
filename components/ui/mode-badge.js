// Huy hiệu chế độ chạy dùng chung cho các nguồn: demo (xanh dương nhạt) và live (xanh ngọc).
// Nhận props: mode ("demo" | "live"), label (nhãn hiển thị, đã gồm tên nhà cung cấp nếu có).

export default function ModeBadge({ mode, label }) {
  const toneClassName =
    mode === "demo"
      ? "border border-brand-soft-line bg-brand-soft text-brand-ink"
      : "bg-ok-soft text-ok-ink";

  return (
    <span
      className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${toneClassName}`}
    >
      {label}
    </span>
  );
}
