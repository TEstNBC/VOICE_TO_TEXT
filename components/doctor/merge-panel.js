"use client";

// Khối Bước 1: Gộp 4 nguồn thành bản nháp chuẩn Mẫu Word Phòng khám Việt Y qua /api/gop-ho-so và chỉnh sửa trực tiếp.
// Hỗ trợ chuyển qua lại giữa Tờ mẫu Word Việt Y trực quan và chế độ Văn bản thuần; khóa readOnly khi chờ duyệt/đã ký.

import { useState } from "react";
import { getWorkflowBadgeMeta } from "@/lib/review/case-workflow";
import { extractEditableBlocksFromDraft } from "@/lib/merge/viet-y-editor-sync";
import StatusBadge from "@/components/ui/status-badge";
import VietYWordSheet from "./viet-y-word-sheet";
import AgentRunSteps from "./agent-run-steps";

// Hiển thị khối gộp hồ sơ vào mẫu Word Việt Y, chuyển chế độ xem, lưu nháp phiên và chốt để duyệt
export default function MergePanel({
  currentCase = null,
  labItems = [],
  mergedDraft = "",
  workflowStatus = "empty",
  savedAt = "",
  approvedAt = "",
  isLocked = false,
  isSourceBusy = false,
  isMerging = false,
  agentChainEnabled = false,
  isAgentRunning = false,
  agentRun = null,
  mergeMeta = null,
  errorMessage = "",
  onMergeDraft,
  onRunAgentChain,
  onChangeMergedDraft,
  onSaveDraft,
  onSubmitDraft,
}) {
  const [preferredMode, setPreferredMode] = useState("auto");
  const workflowMeta = getWorkflowBadgeMeta(workflowStatus, { savedAt, approvedAt });
  const { hasVietYBlocks } = extractEditableBlocksFromDraft(mergedDraft);
  const activeMode = preferredMode === "auto" ? (hasVietYBlocks ? "word" : "plain") : preferredMode;

  const hasDraft = Boolean(mergedDraft?.trim());
  const isBusyMerging = isMerging || isAgentRunning;
  const disableMerge = isBusyMerging || isSourceBusy || isLocked;
  const disableDraftActions = isBusyMerging || isSourceBusy || isLocked || !hasDraft;

  // Bấm gộp và đưa chế độ hiển thị về auto để tự mở Tờ mẫu Word Việt Y ngay khi gộp xong
  function handleClickMerge() {
    setPreferredMode("auto");
    onMergeDraft?.();
  }

  // Bấm chạy chuỗi agent thử nghiệm và đưa chế độ hiển thị về auto tương tự nút gộp chính
  function handleClickRunAgentChain() {
    setPreferredMode("auto");
    onRunAgentChain?.();
  }

  return (
    <section className="mt-3.5 min-w-0 rounded-xl border border-line bg-paper p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2.5 sm:items-center">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-ink">Bước 1 · Gộp bản nháp vào Mẫu Word Phòng khám Việt Y &amp; Chỉnh sửa</h3>
          <p className="mt-1 text-xs text-muted">
            Ghép lời trao đổi + ghi chú viết tay + xét nghiệm + ghi chú bác sĩ vào đúng các mục mẫu Word để bác sĩ sửa trực tiếp.
          </p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusBadge variant="pill" toneClassName={workflowMeta.toneClassName}>{workflowMeta.label}</StatusBadge>
          {mergeMeta ? (
            <span className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              mergeMeta.mode === "demo" ? "border border-brand-soft-line bg-brand-soft text-brand-ink" : "bg-ok-soft text-ok-ink"
            }`}>
              {mergeMeta.mode === "demo" ? `Chế độ Demo${mergeMeta.provider ? ` · ${mergeMeta.provider}` : ""}` : `Live${mergeMeta.provider ? ` · ${mergeMeta.provider}` : ""}`}
            </span>
          ) : null}
          <button
            type="button"
            onClick={handleClickMerge}
            disabled={disableMerge}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold ${
              disableMerge ? "cursor-not-allowed border-line bg-page text-muted opacity-60" : "border-brand bg-brand text-paper"
            }`}
          >
            {isMerging && !isAgentRunning ? "Đang gộp mẫu Word..." : "✦ Gộp vào mẫu Word"}
          </button>
          {agentChainEnabled ? (
            <button
              type="button"
              onClick={handleClickRunAgentChain}
              disabled={disableMerge}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                disableMerge ? "cursor-not-allowed border-line bg-page text-muted opacity-60" : "border-brand bg-paper text-brand-ink hover:bg-brand-soft"
              }`}
            >
              {isAgentRunning ? "Đang chạy chuỗi agent..." : "🧪 Gộp bằng chuỗi agent (thử nghiệm)"}
            </button>
          ) : null}
        </div>
      </div>

      {errorMessage ? (
        <div role="alert" className="mt-2.5 min-w-0 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-xs leading-relaxed text-alert-ink">
          {errorMessage}
        </div>
      ) : null}
      {agentChainEnabled && agentRun ? <AgentRunSteps agentRun={agentRun} /> : null}

      <div className="mt-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-muted">
            BẢN NHÁP HỒ SƠ · {isLocked ? "ĐANG KHÓA CHỈNH SỬA" : "BÁC SĨ CÓ THỂ CHỈNH SỬA TRỰC TIẾP"}
          </span>
          <div role="group" aria-label="Chế độ xem bản nháp" className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={activeMode === "word"}
              onClick={() => setPreferredMode("word")}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                activeMode === "word" ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-page text-muted hover:text-ink"
              }`}
            >
              📄 Tờ mẫu Word Việt Y (sửa trực tiếp)
            </button>
            <button
              type="button"
              aria-pressed={activeMode === "plain"}
              onClick={() => setPreferredMode("plain")}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                activeMode === "plain" ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-page text-muted hover:text-ink"
              }`}
            >
              📝 Văn bản thuần
            </button>
          </div>
        </div>

        {isLocked ? (
          <p className="text-[11px] text-alert-ink">
            Hồ sơ đang chờ duyệt hoặc đã duyệt; hãy bấm &quot;↩ Mở lại để sửa mẫu Word&quot; ở Bước 2 bên dưới nếu cần chỉnh sửa thêm.
          </p>
        ) : null}

        {activeMode === "word" ? (
          <VietYWordSheet
            mergedDraft={mergedDraft}
            currentCase={currentCase}
            labItems={labItems}
            readOnly={isLocked || isBusyMerging}
            onChangeMergedDraft={onChangeMergedDraft}
          />
        ) : (
          <textarea
            id="merged-draft"
            value={mergedDraft}
            readOnly={isLocked || isBusyMerging}
            onChange={(event) => onChangeMergedDraft(event.target.value)}
            placeholder="Bấm '✦ Gộp vào mẫu Word' để điền nháp tự động vào Tờ mẫu Bệnh án Việt Y, hoặc nhập văn bản tại đây..."
            className={`min-h-[220px] w-full resize-y rounded-lg border border-line p-2.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${
              isLocked ? "bg-page" : "bg-paper"
            }`}
          />
        )}
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[540px] text-[11px] leading-relaxed text-muted">
          Hệ thống chỉ hỗ trợ chuyển chữ và sắp xếp thông tin vào mẫu; không chẩn đoán, không tự kê toa thuốc. Bác sĩ kiểm tra, sửa trực tiếp rồi chốt duyệt.
        </p>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={disableDraftActions}
            className={`w-full rounded-lg border border-line bg-paper px-3.5 py-2 text-xs font-semibold sm:w-auto ${
              disableDraftActions ? "cursor-not-allowed text-muted opacity-60" : "text-ink hover:border-brand"
            }`}
          >
            Lưu nháp trên phiên
          </button>
          <button
            type="button"
            onClick={onSubmitDraft}
            disabled={disableDraftActions}
            className={`w-full rounded-lg border px-3.5 py-2 text-xs font-semibold sm:w-auto ${
              disableDraftActions ? "cursor-not-allowed border-line bg-page text-muted opacity-60" : "border-brand bg-brand text-paper"
            }`}
          >
            Chốt bản nháp để duyệt →
          </button>
        </div>
      </div>
    </section>
  );
}
