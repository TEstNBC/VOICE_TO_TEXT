// Badge trạng thái dùng chung cho cờ chỉ số xét nghiệm (flag) và trạng thái bản nháp (pill).
// Nhận props: children (nhãn hiển thị), variant ("pill" | "flag"), toneClassName (màu), className (bổ sung).

const VARIANT_CLASSES = {
  pill: "whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold",
  flag: "whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold",
};

export default function StatusBadge({
  children,
  variant = "pill",
  toneClassName = "",
  className = "",
}) {
  const baseClass = VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.pill;
  const mergedClassName = [className, baseClass, toneClassName]
    .filter(Boolean)
    .join(" ");

  return <span className={mergedClassName}>{children}</span>;
}
