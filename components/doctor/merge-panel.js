"use client";

// Khối bản nháp mẫu Word Phòng khám Việt Y: tự ghép từ 4 nguồn, sửa trực tiếp, và gộp bằng AI khi bác sĩ bấm nút.
// Hỗ trợ chuyển qua lại giữa tờ A4 dựng từ file Word mẫu của phòng khám và chế độ Văn bản thuần; khóa readOnly khi chờ duyệt/đã ký.

import { useState } from "react";
import { getWorkflowBadgeMeta } from "@/lib/review/case-workflow";
import { extractEditableBlocksFromDraft } from "@/lib/merge/viet-y-editor-sync";
import { useClaudeDraft } from "@/hooks/use-claude-draft";
import StatusBadge from "@/components/ui/status-badge";
import WordPaper from "./word-paper";
import AgentRunSteps from "./agent-run-steps";
import DraftModeTabs from "./draft-mode-tabs";
import { DraftOfferList } from "./draft-offer";
import ClaudeDraftPanel from "./claude-draft-panel";
import DraftActions from "./draft-actions";
import InlineConfirm from "./inline-confirm";
import { modeForCase, nextModeState } from "@/lib/auto-draft/draft-mode";
import { pickInitialDraftMode } from "@/lib/doctor-initial-view";

// Hiển thị khối gộp hồ sơ vào mẫu Word Việt Y, chuyển chế độ xem, lưu nháp phiên và chốt để duyệt
export default function MergePanel({
  currentCase = null, initialCaseId = "", initialTab = "", labItems = [], mergedDraft = "", workflowStatus = "empty", savedAt = "", approvedAt = "",
  isLocked = false, isSourceBusy = false, isMerging = false, aiApiEnabled = false, agentChainEnabled = false,
  isAgentRunning = false, agentRun = null, mergeMeta = null, errorMessage = "",
  onMergeDraft, onRunAgentChain, onChangeMergedDraft, onSaveDraft, onSubmitDraft,
  offers = {}, isAutoPaused = false, onResolveOffer, onRestartDraft, onLeavePlainEditor, onAcceptClaudeDraft,
  confirmPrompt = null, onConfirmYes, onConfirmNo, onFillSample,
}) {
  const caseId = currentCase?.id;
  // Lưu chế độ kèm mã ca thay vì đặt key={currentCase.id} ở DoctorWorkspace: key sẽ dựng lại cả khối
  // (mất trạng thái useClaudeDraft đang tải/lỗi và tờ Word phải vẽ lại).
  // Đổi ca thì đặt lại ngay trong lúc render (mẫu "adjusting state when a prop changes" của React) để quay lại ca cũ không hiện chế độ cũ
  const [modeState, setModeState] = useState(() => ({ caseId, mode: pickInitialDraftMode({ caseId, initialCaseId, initialTab }) }));
  if (modeState.caseId !== caseId) setModeState(nextModeState(modeState, caseId));
  const preferredMode = modeForCase(modeState, caseId);
  const setPreferredMode = (mode) => setModeState({ caseId, mode });
  const claude = useClaudeDraft({ caseId: currentCase?.id, workflowStatus });
  const workflowMeta = getWorkflowBadgeMeta(workflowStatus, { savedAt, approvedAt });
  const { hasVietYBlocks } = extractEditableBlocksFromDraft(mergedDraft);
  const hasDraft = Boolean(mergedDraft?.trim());
  // Khi bản nháp Claude biến mất (xoá/hết hạn/đổi ca không có), tự quay về chế độ auto
  const effectivePreferred = preferredMode === "claude" && !claude.draft ? "auto" : preferredMode;
  const activeMode = effectivePreferred === "auto" ? (hasVietYBlocks || !hasDraft ? "word" : "plain") : effectivePreferred;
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

  // Đưa nháp Claude vào thành công thì chuyển về auto để bác sĩ thấy ngay ô và đề xuất; tab Claude vẫn giữ
  function handleAcceptClaude(targetCaseId, text, options) {
    const res = onAcceptClaudeDraft?.(targetCaseId, text, options);
    if (res === "applied") setPreferredMode("auto");
    return res;
  }

  return (
    <section id="muc-nhap" className="flex min-w-0 scroll-mt-3 flex-col rounded-xl border border-line bg-paper p-3.5 sm:p-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)]">
      <div className="flex flex-wrap items-start justify-between gap-2.5 sm:items-center">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-ink">Bản nháp mẫu Word Việt Y</h3>
          <p className="mt-1 text-sm text-muted">Tự ghép khi bạn nhập mục 1–4. Ô bạn đã sửa sẽ không bị ghi đè.</p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusBadge variant="pill" toneClassName={workflowMeta.toneClassName}>{workflowMeta.label}</StatusBadge>
          {mergeMeta ? (
            <span className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-sm font-semibold ${
              mergeMeta.mode === "demo" ? "border border-brand-soft-line bg-brand-soft text-brand-ink" : "bg-ok-soft text-ok-ink"
            }`}>
              {mergeMeta.mode === "demo" ? `Chế độ Demo${mergeMeta.provider ? ` · ${mergeMeta.provider}` : ""}` : `Live${mergeMeta.provider ? ` · ${mergeMeta.provider}` : ""}`}
            </span>
          ) : null}
          {aiApiEnabled ? (
            <button
              type="button"
              onClick={handleClickMerge}
              disabled={disableMerge}
              className={`min-h-11 rounded-lg border px-3.5 py-2 text-sm font-semibold ${
                disableMerge ? "cursor-not-allowed border-line bg-page text-muted opacity-60" : "border-brand bg-brand text-paper"
              }`}
            >
              {isMerging && !isAgentRunning ? "Đang gộp..." : "✦ Gộp bằng AI"}
            </button>
          ) : null}
          {agentChainEnabled ? (
            <button
              type="button"
              onClick={handleClickRunAgentChain}
              disabled={disableMerge}
              className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold ${
                disableMerge ? "cursor-not-allowed border-line bg-page text-muted opacity-60" : "border-brand bg-paper text-brand-ink hover:bg-brand-soft"
              }`}
            >
              {isAgentRunning ? "Đang chạy chuỗi agent..." : "🧪 Chuỗi agent (thử nghiệm)"}
            </button>
          ) : null}
        </div>
      </div>

      {errorMessage ? (
        <div role="alert" className="mt-2.5 min-w-0 break-words rounded-lg border border-alert-line bg-alert-soft px-2.5 py-2 text-sm leading-relaxed text-alert-ink">
          {errorMessage}
        </div>
      ) : null}
      {agentChainEnabled && agentRun ? <AgentRunSteps agentRun={agentRun} /> : null}
      {/* Hỏi xác nhận ngay trên trang: gộp/ghép lại hiện ở đầu khối, chốt để duyệt hiện sát nút Chốt ở chân */}
      {confirmPrompt && confirmPrompt.action !== "submit" ? (
        <InlineConfirm question={confirmPrompt.question} onConfirm={onConfirmYes} onCancel={onConfirmNo} />
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted">
          {isLocked ? "Đang khóa chỉnh sửa" : isAutoPaused ? "Đang dừng tự ghép" : "Tự ghép đang bật · sửa trực tiếp được"}
        </span>
        <DraftModeTabs activeMode={activeMode} showClaude={Boolean(claude.draft)} onChange={setPreferredMode} />
      </div>

      {claude.errorMessage ? (
        <div role="alert" className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm leading-relaxed text-alert-ink">
          <span className="min-w-0 break-words">{claude.errorMessage}</span>
          <button
            type="button"
            disabled={Boolean(claude.busy)}
            onClick={claude.needsRemove ? claude.remove : claude.needsAck ? claude.markReceived : claude.reload}
            className="min-h-11 shrink-0 rounded-lg border border-alert-line bg-paper px-3 py-1.5 text-sm font-semibold text-alert-ink hover:border-danger disabled:cursor-not-allowed disabled:opacity-60"
          >
            {claude.needsRemove ? "Xoá nháp Claude" : "Thử lại"}
          </button>
        </div>
      ) : null}

      <div className="mt-2 flex min-w-0 flex-col gap-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {isLocked ? (
          <p className="text-sm text-alert-ink">
            Hồ sơ đang chờ duyệt hoặc đã duyệt; hãy bấm &quot;↩ Mở lại để sửa mẫu Word&quot; ở khối Duyệt bên dưới nếu cần chỉnh sửa thêm.
          </p>
        ) : null}

        {isAutoPaused && !isLocked ? (
          <div role="status" className="rounded-lg border border-alert-line bg-alert-soft p-3 text-sm text-alert-ink">
            <p>Bản nháp thiếu tiêu đề mục của mẫu nên hệ thống không tự ghép thêm. Chữ hiện có được giữ nguyên.</p>
            <button type="button" onClick={onRestartDraft} disabled={disableMerge} className="mt-2 min-h-11 rounded-lg border border-line bg-paper px-3 py-2 font-semibold text-ink hover:border-brand disabled:opacity-60">
              Ghép lại từ đầu
            </button>
          </div>
        ) : null}
        {activeMode === "plain" && !isLocked ? <DraftOfferList offers={offers} disabled={isBusyMerging} onResolve={onResolveOffer} /> : null}

        {activeMode === "claude" && claude.draft ? (
          <ClaudeDraftPanel
            key={claude.draft.id} caseId={currentCase?.id} draft={claude.draft} busy={claude.busy}
            isLocked={isLocked} isSourceBusy={isSourceBusy} isBusyMerging={isBusyMerging}
            onAcceptClaudeDraft={handleAcceptClaude} onMarkReceived={claude.markReceived} onDiscard={claude.discard}
          />
        ) : activeMode === "word" ? (
          <WordPaper
            mergedDraft={mergedDraft} currentCase={currentCase} labItems={labItems}
            readOnly={isLocked || isBusyMerging} onChangeMergedDraft={onChangeMergedDraft}
            offers={offers} onResolveOffer={onResolveOffer}
            onFillSample={isSourceBusy ? undefined : onFillSample}
          />
        ) : (
          <textarea
            id="merged-draft"
            aria-label="Văn bản bản nháp hồ sơ"
            value={mergedDraft}
            readOnly={isLocked || isBusyMerging}
            onChange={(event) => onChangeMergedDraft(event.target.value)}
            onBlur={onLeavePlainEditor}
            placeholder="Nhập mục 1–4 để nháp tự ghép, hoặc nhập văn bản tại đây..."
            className={`min-h-[420px] w-full resize-y rounded-lg border border-line p-2.5 text-base leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none ${
              isLocked ? "bg-page" : "bg-paper"
            }`}
          />
        )}
      </div>

      {confirmPrompt?.action === "submit" ? (
        <InlineConfirm question={confirmPrompt.question} onConfirm={onConfirmYes} onCancel={onConfirmNo} />
      ) : null}
      <DraftActions disabled={disableDraftActions} onSaveDraft={onSaveDraft} onSubmitDraft={onSubmitDraft} />
    </section>
  );
}
