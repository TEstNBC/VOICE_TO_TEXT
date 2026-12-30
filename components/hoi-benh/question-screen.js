"use client";

// Màn Hỏi: tiến độ, câu hỏi chữ lớn, đáp án là nút lớn, ô chữ đang nói, Nhập tay / Bỏ qua / Kết thúc sớm.

import { useState } from "react";
import { getCurrentQuestion, getProgress } from "@/lib/hoi-benh/session-state";
import MicStatus from "./mic-status";

const BTN = "min-h-12 rounded-xl border border-line bg-paper px-4 text-sm font-semibold text-ink";

function OptionButton({ option, selected, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-14 w-full rounded-xl border px-4 text-left text-lg font-semibold ${
        selected ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-paper text-ink"
      }`}
    >
      {option.label}
    </button>
  );
}

export default function QuestionScreen({ session }) {
  const { state, dispatch, act, choose, liveText, mic, reopenMic } = session;
  const [showTyped, setShowTyped] = useState(false);
  const q = getCurrentQuestion(state);
  const { current, total } = getProgress(state);
  if (!q) return null;
  const ans = state.answers[q.id] ?? { choiceIds: [], speech: "", typed: "" };
  const isChoice = q.kind === "chon_mot" || q.kind === "chon_nhieu";
  const shownSpeech = liveText || ans.speech;

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={current <= 1} onClick={() => act({ type: "prev" })} className={`${BTN} disabled:opacity-50`}>
          Câu trước
        </button>
        <span className="text-sm font-semibold text-muted" aria-label={`Câu ${current} trên ${total}`}>{current}/{total}</span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full bg-brand" style={{ width: `${(current / total) * 100}%` }} />
      </div>

      <MicStatus mic={mic} onReopen={reopenMic} />

      <section className="mt-4 rounded-2xl border border-line bg-paper p-4">
        <h2 className="break-words text-2xl font-bold leading-snug text-ink">{q.text}</h2>
        {isChoice ? (
          <div className="mt-4 space-y-3">
            {q.options.map((o) => (
              <OptionButton key={o.id} option={o} selected={ans.choiceIds.includes(o.id)} onClick={() => choose(o.id)} />
            ))}
            {q.kind === "chon_nhieu" ? (
              <button type="button" onClick={() => act({ type: "next" })} className="min-h-14 w-full rounded-xl bg-brand px-4 text-base font-semibold text-paper">
                Tiếp tục
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Chữ đang nói theo thời gian thực */}
        <div aria-live="polite" className="mt-4 min-h-12 break-words rounded-xl bg-brand-soft p-3 text-base text-brand-ink">
          {shownSpeech || <span className="text-muted">Chữ bạn nói sẽ hiện ở đây...</span>}
        </div>

        {showTyped || ans.typed ? (
          <textarea
            aria-label="Nhập tay câu trả lời"
            value={ans.typed}
            onChange={(e) => dispatch({ type: "typed", text: e.target.value })}
            rows={3}
            className="mt-3 w-full rounded-xl border border-line bg-paper p-3 text-base text-ink"
          />
        ) : null}
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setShowTyped((v) => !v)} className={BTN}>Nhập tay</button>
        <button type="button" onClick={() => { act({ type: "skip" }); act({ type: "next" }); }} className={BTN}>Bỏ qua</button>
      </div>
      {!isChoice ? (
        <button type="button" onClick={() => act({ type: "next" })} className="mt-3 min-h-12 w-full rounded-xl bg-brand px-4 text-sm font-semibold text-paper">
          Tiếp tục
        </button>
      ) : null}
      <button type="button" onClick={() => act({ type: "finish" })} className={`${BTN} mt-3 w-full text-muted`}>
        Kết thúc sớm
      </button>
    </div>
  );
}
