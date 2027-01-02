"use client";

// Khối "Số đo" ngay sau lời trao đổi: bác sĩ gõ thẳng huyết áp, SpO2, nhiệt độ, PI. Số vào đúng ô 4a, 4d, 4e của nháp.
// Nền để sau này máy đo và lời nói đưa số vào cùng chỗ (source "may_do", "ghi_am"). Không lưu đâu ngoài bộ nhớ trang.

import { useEffect, useMemo, useRef, useState } from "react";
import SourceCard from "@/components/ui/source-card";
import { findMeasureConflicts } from "@/lib/measures/conflicts";
import { getMeasure, hasAnyMeasure, makeMeasure } from "@/lib/measures/measures-state";
import { getMeasuresPanelStatus } from "@/lib/measures/panel-status";
import { isBpPair } from "@/lib/measures/ranges";
import { buildSpokenSuggestions, dismissSuggestion, filterVisibleSuggestions } from "@/lib/measures/spoken-suggestions";
import MeasureField from "./measure-field";
import MeasuresPiTable from "./measures-pi-table";
import SpokenSuggestions from "./spoken-suggestions";

const SIDES = [["left", "Trái"], ["right", "Phải"]];
const ZONES = [["forehead", "Trán"], ["palm", "Lòng bàn tay"], ["sole", "Lòng bàn chân"]];

export default function MeasuresPanel({ measures = null, sources = {}, isLocked = false, isRecording = false, onChange }) {
  const { speechText, handwritingText, doctorNote } = sources;
  // Chỉ nhớ đề xuất đã xử lý (nhận hoặc bỏ qua) trong bộ nhớ trang; MeasuresPanel có key={caseId} nên đổi ca sẽ tự quên
  const [dismissed, setDismissed] = useState({});
  // Đếm phiên bản theo từng ô để chỉ tạo lại đúng MeasureField vừa nhận số xác nhận, giữ nguyên chữ đang gõ ở các ô khác
  const [fieldRev, setFieldRev] = useState({});
  const panelRef = useRef(null);
  // Chỉ đặt đích chuyển tiêu điểm ngay sau khi bác sĩ bấm nhận hoặc bỏ qua; các lần render khác không đụng tiêu điểm
  const pendingFocusRef = useRef(null);

  const conflicts = useMemo(() => findMeasureConflicts({ speechText, handwritingText, doctorNote }, measures), [speechText, handwritingText, doctorNote, measures]);
  const spokenSuggestions = useMemo(() => (isLocked ? [] : buildSpokenSuggestions(speechText, measures)), [isLocked, speechText, measures]);
  const visibleSuggestions = useMemo(() => filterVisibleSuggestions(spokenSuggestions, dismissed), [spokenSuggestions, dismissed]);

  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;
    const root = panelRef.current;
    if (!root) return;
    if (target.type === "field") {
      root.querySelector(`[data-measure-path="${target.pathKey}"]`)?.focus();
      return;
    }
    const nextButton = target.key ? root.querySelector(`[data-suggestion-action="${target.key}"]`) : null;
    (nextButton ?? root.querySelector("input"))?.focus();
  }, [dismissed, fieldRev]);

  // Xác nhận một đề xuất: ghi đúng các ô liên quan với nguồn "ghi_am" (huyết áp không đụng nhịp tim) và đánh dấu số đó đã xử lý
  function handleAcceptSuggestion(item) {
    if (isLocked || isRecording || !item?.entries?.length) return;
    const at = new Date().toISOString();
    const updatedKeys = [];
    for (const [path, value] of item.entries) {
      onChange?.(path, makeMeasure(value, "ghi_am", at));
      updatedKeys.push(path.join("."));
    }
    pendingFocusRef.current = { type: "field", pathKey: updatedKeys[0] };
    setDismissed((prev) => dismissSuggestion(prev, item));
    setFieldRev((prev) => {
      const next = { ...prev };
      for (const pathKey of updatedKeys) next[pathKey] = (next[pathKey] ?? 0) + 1;
      return next;
    });
  }

  function handleDismissSuggestion(item) {
    if (isLocked || isRecording || !item) return;
    const idx = visibleSuggestions.findIndex((s) => s.key === item.key);
    const remaining = visibleSuggestions.filter((s) => s.key !== item.key);
    const nextKey = remaining.length > 0 ? remaining[Math.min(Math.max(idx, 0), remaining.length - 1)].key : null;
    pendingFocusRef.current = { type: "dismiss", key: nextKey };
    setDismissed((prev) => dismissSuggestion(prev, item));
  }

  const get = (path) => getMeasure(measures, path);
  const field = (label, kind, path, extra = {}) => {
    const pathKey = path.join(".");
    const rev = fieldRev[pathKey] ?? 0;
    return (
      <MeasureField
        key={rev ? `${pathKey}:${rev}` : pathKey}
        label={label}
        kind={kind}
        path={path}
        entry={get(path)}
        isLocked={isLocked}
        onChange={onChange}
        {...extra}
      />
    );
  };

  // Khi có số nghe được chờ xác nhận hoặc số lệch giữa các nguồn, ép mở khối trên màn nhỏ để bác sĩ không bỏ sót
  const status = getMeasuresPanelStatus({
    pendingCount: visibleSuggestions.length,
    conflictCount: conflicts.length,
    hasAny: hasAnyMeasure(measures),
  });

  return (
    <SourceCard
      title="Số đo"
      description="Gõ số đo tại chỗ. Số nhập sẽ thay số đọc từ ghi chú."
      statusText={status.statusText}
      collapsible
      forceOpen={status.needsAttention}
    >
      <div ref={panelRef} className="mt-3 flex min-w-0 flex-col gap-4">
        <SpokenSuggestions
          suggestions={visibleSuggestions}
          isLocked={isLocked}
          isRecording={isRecording}
          onAccept={handleAcceptSuggestion}
          onDismiss={handleDismissSuggestion}
        />
        <section aria-label="Huyết áp và SpO2" className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-ink">Huyết áp và SpO2</h3>
          {SIDES.map(([side, name]) => {
            const { sys, dia } = measures?.bp?.[side] ?? {};
            const hasSys = Boolean(sys && Number.isFinite(sys.value));
            const hasDia = Boolean(dia && Number.isFinite(dia.value));
            const bad = hasSys && hasDia && !isBpPair(sys.value, dia.value);
            const halfPair = hasSys !== hasDia;
            return (
              <div key={side} className="flex min-w-0 flex-col gap-1">
                <div className="grid min-w-0 grid-cols-3 gap-2.5">
                  {field(`Tâm thu ${name}`, "sys", ["bp", side, "sys"])}
                  {field(`Tâm trương ${name}`, "dia", ["bp", side, "dia"], { extraError: bad })}
                  {field(`Nhịp tim ${name}`, "hr", ["bp", side, "hr"])}
                </div>
                {halfPair && (
                  <p role="status" className="text-sm text-muted">
                    Cần đủ tâm thu và tâm trương thì huyết áp mới vào nháp
                  </p>
                )}
              </div>
            );
          })}
          <div className="grid grid-cols-3 gap-2.5">{field("SpO2", "spo2", ["spo2"], { unit: "%" })}</div>
        </section>
        <section aria-label="Nhiệt độ" className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-ink">Nhiệt độ (°C)</h3>
          <div className="grid min-w-0 grid-cols-3 gap-2.5">{ZONES.map(([zone, name]) => field(name, "temp", ["thermals", zone]))}</div>
        </section>
        <MeasuresPiTable measures={measures} isLocked={isLocked} onChange={onChange} />
        {conflicts.length > 0 && (
          <ul role="status" className="list-disc rounded-lg border border-warn-line-strong bg-warn-soft py-2 pl-7 pr-3 text-sm text-ink">
            {conflicts.map((line) => <li key={line}>{line}</li>)}
          </ul>
        )}
      </div>
    </SourceCard>
  );
}
