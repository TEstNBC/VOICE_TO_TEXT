"use client";

// Màn Xem lại: mỗi câu một thẻ, sửa trực tiếp qua action "edit". Bản tạm trong bộ nhớ trang, chưa lưu vào ca.

import { buildAnswerList } from "@/lib/hoi-benh/session-state";

const WAY_LABEL = { chon: "Đã chọn", noi: "Đã nói", go: "Đã gõ", "bo-qua": "Bỏ qua", "chua-tra-loi": "Chưa trả lời" };

function AnswerCard({ item, options, dispatch }) {
  const edit = (patch) => dispatch({ type: "edit", questionId: item.questionId, patch });
  const toggle = (id) => {
    const has = item.choiceIds.includes(id);
    if (item.kind === "chon_mot") return edit({ choiceIds: has ? [] : [id] });
    edit({ choiceIds: has ? item.choiceIds.filter((x) => x !== id) : [...item.choiceIds, id] });
  };
  return (
    <section className="rounded-2xl border border-line bg-paper p-4">
      <h2 className="break-words text-base font-bold text-ink">{item.text}</h2>
      <p className="mt-1 text-xs text-muted">{WAY_LABEL[item.way]}{item.edited ? " · đã sửa" : ""}</p>
      {options.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={item.choiceIds.includes(o.id)}
              onClick={() => toggle(o.id)}
              className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${
                item.choiceIds.includes(o.id) ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-paper text-ink"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      ) : null}
      <label className="mt-3 block text-xs font-semibold text-muted" htmlFor={`sp-${item.questionId}`}>Chữ đã nói</label>
      <textarea id={`sp-${item.questionId}`} rows={2} value={item.speech} onChange={(e) => edit({ speech: e.target.value })} className="mt-1 w-full rounded-xl border border-line p-2 text-sm text-ink" />
      <label className="mt-2 block text-xs font-semibold text-muted" htmlFor={`ty-${item.questionId}`}>Chữ đã gõ</label>
      <textarea id={`ty-${item.questionId}`} rows={2} value={item.typed} onChange={(e) => edit({ typed: e.target.value })} className="mt-1 w-full rounded-xl border border-line p-2 text-sm text-ink" />
    </section>
  );
}

export default function ReviewScreen({ state, dispatch, onRestart }) {
  const items = buildAnswerList(state);
  const optionsOf = (id) => state.questions.find((q) => q.id === id)?.options ?? [];
  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-6">
      <h1 className="text-2xl font-bold text-ink">Xem lại câu trả lời</h1>
      <p className="mt-1 rounded-xl border border-warn-line bg-warn-soft p-3 text-sm text-warn-ink">
        Máy có thể nghe nhầm tên thuốc và số, hãy kiểm lại.
      </p>
      <p className="mt-2 text-xs text-muted">Bản tạm trong bộ nhớ trang, chưa lưu vào ca. Đóng tab là mất.</p>
      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <AnswerCard key={item.questionId} item={item} options={optionsOf(item.questionId)} dispatch={dispatch} />
        ))}
      </div>
      <button type="button" onClick={onRestart} className="mt-5 min-h-12 w-full rounded-xl border border-line bg-paper px-4 text-sm font-semibold text-ink">
        Làm lại buổi hỏi
      </button>
    </div>
  );
}
