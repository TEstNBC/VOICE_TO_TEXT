"use client";

// Màn Chuẩn bị: chọn ca, bật/tắt đọc to, tai nghe, ô đồng ý rồi bấm Bắt đầu (bấm tay để trình duyệt cho phép mic/loa).

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex min-h-14 items-start gap-3 rounded-xl border border-line bg-paper p-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-5 shrink-0 accent-brand" />
      <span className="min-w-0 text-sm text-ink">
        <span className="block font-semibold">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

export default function PrepScreen({ cases, prep, setPrep, onStart, error }) {
  const canStart = Boolean(prep.caseId) && prep.consent;
  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-6">
      <h1 className="text-2xl font-bold text-ink">Hỏi bệnh</h1>
      <p className="mt-1 text-sm text-muted">Bệnh nhân trả lời câu hỏi bằng giọng nói hoặc bấm đáp án. Dữ liệu giả, chưa lưu vào ca.</p>

      <label className="mt-5 block text-sm font-semibold text-ink" htmlFor="hb-case">Chọn mã ca</label>
      <select
        id="hb-case"
        value={prep.caseId}
        onChange={(e) => setPrep({ ...prep, caseId: e.target.value })}
        className="mt-1 min-h-14 w-full rounded-xl border border-line bg-paper px-3 text-base text-ink"
      >
        <option value="">-- Chọn ca --</option>
        {cases.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      {cases.length === 0 ? <p className="mt-2 text-xs text-muted">Chưa có ca nào để chọn.</p> : null}

      <div className="mt-4 space-y-3">
        <Toggle checked={prep.readAloud} onChange={(v) => setPrep({ ...prep, readAloud: v })} label="Đọc to câu hỏi" />
        <Toggle
          checked={prep.headset}
          onChange={(v) => setPrep({ ...prep, headset: v })}
          label="Dùng tai nghe"
          hint="Cho phép nói chen khi máy đang đọc."
        />
      </div>

      {/* Chữ MẪU: nội dung đồng ý thật do người phụ trách pháp lý quyết */}
      <div className="mt-4 rounded-xl border border-warn-line bg-warn-soft p-3 text-sm text-warn-ink">
        <p className="text-xs font-semibold">Nội dung đồng ý (MẪU: nội dung đồng ý do pháp lý quyết)</p>
        <label className="mt-2 flex items-start gap-3">
          <input type="checkbox" checked={prep.consent} onChange={(e) => setPrep({ ...prep, consent: e.target.checked })} className="mt-1 size-5 shrink-0 accent-brand" />
          <span className="min-w-0">Tôi đồng ý để máy ghi lại lời tôi nói trong buổi hỏi này.</span>
        </label>
      </div>

      {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
      <button
        type="button"
        disabled={!canStart}
        onClick={onStart}
        className="mt-5 min-h-14 w-full rounded-xl bg-brand px-4 text-base font-semibold text-paper disabled:opacity-50"
      >
        Bắt đầu
      </button>
    </div>
  );
}
