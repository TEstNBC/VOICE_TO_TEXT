"use client";

// Bảng PI 8 kinh (mặc định thu gọn): PI và PR hai bên, cộng ô "Sóng" bác sĩ tự gõ chữ.

import { useId } from "react";
import { VIET_Y_PI_MERIDIANS } from "@/lib/merge/viet-y-extractor";
import { getMeasure } from "@/lib/measures/measures-state";
import MeasureField from "./measure-field";

function WaveField({ label, value, isLocked, onChange }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1 sm:col-span-2">
      <label htmlFor={id} className="text-sm font-semibold text-muted">{label}</label>
      <input id={id} type="text" value={value ?? ""} readOnly={isLocked} onChange={(e) => onChange(e.target.value)} className={`min-h-11 w-full min-w-0 rounded-lg border border-line px-2.5 text-base text-ink focus:border-brand focus:outline-none ${isLocked ? "bg-page" : "bg-paper"}`} />
    </div>
  );
}

export default function MeasuresPiTable({ measures, isLocked, onChange }) {
  return (
    <details className="rounded-lg border border-line">
      <summary className="min-h-11 cursor-pointer px-3 py-2.5 text-sm font-semibold text-ink">PI 8 kinh (bấm để mở)</summary>
      <div className="flex flex-col gap-4 p-3">
        {VIET_Y_PI_MERIDIANS.map((m) => (
          <fieldset key={m.key} className="grid min-w-0 grid-cols-2 gap-2.5 border-t border-line pt-3 first:border-t-0 first:pt-0 sm:grid-cols-4">
            <legend className="mb-1 text-sm font-semibold text-ink">{m.name} ({m.group})</legend>
            {[["left", "T", "Trái"], ["right", "P", "Phải"]].map(([side, short]) => (
              <MeasureField key={`pi-${side}`} label={`PI(${short})`} kind="pi" path={["pi", m.key, side, "pi"]} entry={getMeasure(measures, ["pi", m.key, side, "pi"])} isLocked={isLocked} onChange={onChange} />
            ))}
            {[["left", "T"], ["right", "P"]].map(([side, short]) => (
              <MeasureField key={`pr-${side}`} label={`PR(${short})`} kind="pr" path={["pi", m.key, side, "pr"]} entry={getMeasure(measures, ["pi", m.key, side, "pr"])} isLocked={isLocked} onChange={onChange} />
            ))}
            <WaveField label="Sóng (chữ)" value={getMeasure(measures, ["pi", m.key, "wave"])} isLocked={isLocked} onChange={(v) => onChange(["pi", m.key, "wave"], v)} />
          </fieldset>
        ))}
      </div>
    </details>
  );
}
