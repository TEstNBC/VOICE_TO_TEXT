"use client";

// Nút "Soạn nháp bằng <nhãn> (thử)" trong Khu vực cho Claude. Danh sách nhà cung cấp do server truyền xuống.
// 0 nhà: không hiện gì; 1 nhà: chỉ nút; nhiều nhà: thêm ô chọn (lựa chọn chỉ nằm trong state React).
// Bị khóa khi ca đã khóa, đang ghi âm hoặc đang đọc nguồn; bản nháp mới hiện ở tab "Nháp từ Claude".

import { useState } from "react";
import { useAiDraft } from "@/hooks/use-ai-draft";

export const aiDraftNotice = (label) => `Thử nghiệm: chỉ dữ liệu giả, nháp do ${label} soạn, bác sĩ rà soát kỹ.`;

export default function AiDraftButton({ caseId, providers = [], isLocked = false, isSourceBusy = false, isRecordingBusy = false }) {
  const list = Array.isArray(providers) ? providers.filter((p) => p && typeof p.name === "string" && typeof p.label === "string") : [];
  const [picked, setPicked] = useState("");
  // Lựa chọn phải còn trong danh sách; nếu danh sách đổi và không còn thì quay về nhà đầu tiên
  const current = list.find((p) => p.name === picked) ?? list[0] ?? null;
  const { isComposing, errorMessage, successMessage, compose } = useAiDraft({
    caseId,
    provider: current?.name ?? "",
    label: current?.label ?? "",
  });
  if (!current) return null;

  const blocked = isLocked || isSourceBusy || isRecordingBusy;
  const disabled = blocked || isComposing;
  const hint = isLocked
    ? "Ca đã khóa, không soạn thêm nháp."
    : isRecordingBusy
      ? "Đang ghi âm, hãy dừng ghi âm trước khi soạn nháp."
      : isSourceBusy
        ? "Đang đọc nguồn, hãy chờ xong rồi soạn nháp."
        : "";

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-page p-3">
      <div className="flex flex-wrap items-center gap-2">
        {list.length > 1 ? (
          <label className="flex w-full min-w-0 flex-col gap-1 text-sm font-semibold text-ink sm:w-auto">
            Soạn nháp bằng
            <select
              value={current.name}
              disabled={disabled}
              onChange={(event) => setPicked(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm font-normal text-ink sm:w-auto"
            >
              {list.map((p) => (
                <option key={p.name} value={p.name}>{p.label}</option>
              ))}
            </select>
          </label>
        ) : null}
        <button
          type="button"
          disabled={disabled}
          aria-busy={isComposing}
          onClick={compose}
          className={`min-h-11 w-full rounded-lg border px-3.5 py-2 text-sm font-semibold sm:w-auto ${
            disabled
              ? "cursor-not-allowed border-line bg-paper text-muted opacity-60"
              : "border-brand bg-brand text-paper hover:opacity-95"
          }`}
        >
          {isComposing ? `Đang soạn nháp bằng ${current.label}...` : `Soạn nháp bằng ${current.label} (thử)`}
        </button>
        {hint ? <span className="break-words text-sm text-muted">{hint}</span> : null}
      </div>
      <p className="break-words text-sm text-muted">{aiDraftNotice(current.label)}</p>
      {errorMessage ? (
        <p role="alert" className="break-words text-sm font-semibold text-alert-ink">{errorMessage}</p>
      ) : null}
      {successMessage ? (
        <p role="status" className="break-words text-sm font-semibold text-brand-ink">{successMessage}</p>
      ) : null}
    </div>
  );
}
