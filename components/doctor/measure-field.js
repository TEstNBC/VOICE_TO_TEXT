"use client";

// Một ô số đo: nhãn, ô gõ số (inputMode decimal, cao >= 44px), cảnh báo "Kiểm tra lại số" và nguồn của số.
// Chữ gõ dở giữ trong ô; chỉ số hợp lệ mới được đưa lên nháp, số sai khoảng thì xoá khỏi nháp.

import { useId, useState } from "react";
import { formatMeasure, parseMeasureInput } from "@/lib/measures/ranges";
import { MEASURE_SOURCES, makeMeasure } from "@/lib/measures/measures-state";

export default function MeasureField({ label, kind, path, entry, isLocked, onChange, extraError = false, unit = "" }) {
  const id = useId();
  const [text, setText] = useState(entry ? formatMeasure(entry.value) : "");
  const parsed = parseMeasureInput(kind, text);
  const hasError = parsed.status === "error" || (extraError && parsed.status === "ok");

  function handleChange(event) {
    const next = event.target.value;
    setText(next);
    const result = parseMeasureInput(kind, next);
    onChange(path, result.status === "ok" ? makeMeasure(result.value) : null);
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-muted">{label}{unit ? ` (${unit})` : ""}</label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        data-measure-path={path.join(".")}
        value={text}
        readOnly={isLocked}
        onChange={handleChange}
        aria-invalid={hasError}
        aria-describedby={`${id}-note`}
        className={`min-h-11 w-full min-w-0 rounded-lg border px-2.5 text-base text-ink focus:border-brand focus:outline-none ${hasError ? "border-danger" : "border-line"} ${isLocked ? "bg-page" : "bg-paper"}`}
      />
      <span id={`${id}-note`} className={`min-h-5 text-sm ${hasError ? "font-semibold text-danger" : "text-muted"}`}>
        {hasError ? "Kiểm tra lại số" : entry ? MEASURE_SOURCES[entry.source] ?? "" : ""}
      </span>
    </div>
  );
}
