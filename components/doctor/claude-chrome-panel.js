"use client";

// Khu vực cho Claude đặt ngay dưới CaseCard, rộng hết trang, đóng/mở được và đặt key theo mã ca ở nơi gọi.
// Cho phép tiện ích Claude in Chrome nhìn ảnh/PDF đã xác nhận che tên trên RAM và điền kết quả vào 3 ô cố định.

import { useState } from "react";
import { useClaudeChrome } from "@/hooks/use-claude-chrome";
import {
  CLAUDE_CHROME_APPLY_ARIA_LABELS,
  CLAUDE_CHROME_FAKE_DATA_WARNING,
  CLAUDE_CHROME_FIELD_LABELS,
  CLAUDE_CHROME_PANEL_TITLE,
} from "@/lib/claude-chrome/constants";
import ClaudeChromeMedia from "./claude-chrome-media";
import ClaudeChromeResultBox from "./claude-chrome-result-box";

export default function ClaudeChromePanel({
  caseId,
  drafts,
  handwritingOcr,
  labOcr,
  isSourceBusy = false,
  isRecordingBusy = false,
  aiApiEnabled = false,
}) {
  const { currentDraft, isLocked } = drafts;
  const { selectedFiles: handwritingFiles, isRedactedConfirmed: handwritingRedacted } = handwritingOcr;
  const { selectedFile: labFile, isRedactedConfirmed: labRedacted } = labOcr;
  const [isOpen, setIsOpen] = useState(() => !aiApiEnabled);
  const hasLab = Boolean(labRedacted && labFile);

  const chrome = useClaudeChrome({
    caseId,
    currentDraft,
    isLocked,
    isSourceBusy,
    isRecordingBusy,
    handwritingCount: handwritingRedacted ? handwritingFiles.length : 0,
    hasLab,
    // Xóa nhãn và lỗi của lần đọc API trước để không đứng cạnh dữ liệu mới của Claude
    onHandwritingRecognized: (...args) => {
      handwritingOcr.clearError(); handwritingOcr.resetOcrMeta();
      drafts.handleHandwritingRecognized(...args);
    },
    onLabRecognized: (...args) => {
      labOcr.clearError(); labOcr.resetOcrMeta();
      drafts.handleLabRecognized(...args);
    },
    onUpdateDraftById: drafts.updateUnlockedDraftById,
  });

  const canCopyPrompt = Boolean(chrome.promptText) && !chrome.isAllDisabled;
  const symptomHint = !currentDraft?.speechText?.trim()
    ? "Cần có lời trao đổi ở mục 1 trước khi nhận kết quả triệu chứng."
    : isRecordingBusy
      ? "Đang ghi âm ở mục 1, hãy dừng ghi âm trước khi dùng ô này."
      : "";

  return (
    <section
      aria-label={CLAUDE_CHROME_PANEL_TITLE}
      className="mb-4 min-w-0 w-full rounded-xl border border-line bg-paper p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink">{CLAUDE_CHROME_PANEL_TITLE} · ca {caseId}</h2>
          <p className="mt-0.5 break-words text-sm text-muted">
            Dùng tiện ích Claude in Chrome đọc ảnh/lời thoại trên trang này hoặc tự dán kết quả dự phòng.
          </p>
        </div>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className="min-h-11 shrink-0 rounded-lg border border-line bg-page px-3.5 py-2 text-sm font-semibold text-ink hover:border-brand"
        >
          {isOpen ? "Thu gọn khu vực" : "Mở khu vực cho Claude"}
        </button>
      </div>

      <p className="mt-2.5 break-words rounded-lg border border-alert-line bg-alert-soft px-3 py-2 text-sm font-semibold leading-relaxed text-alert-ink">
        {CLAUDE_CHROME_FAKE_DATA_WARNING}
      </p>

      {isOpen ? (
        <div className="mt-3 flex min-w-0 flex-col gap-3.5">
          <div className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-brand-soft-line bg-brand-soft p-3">
            <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink">
              <li>Nhập lời trao đổi ở mục 1, hoặc chọn ảnh/PDF ở mục 2, 3 và tích xác nhận đã che họ tên, SĐT.</li>
              <li>Bấm sao chép câu lệnh bên dưới rồi dán vào tiện ích Claude in Chrome để Claude đọc trang và điền ô.</li>
              <li>Đối chiếu dữ liệu đã nhận ở từng nguồn (nếu nguồn đã có dữ liệu cũ, bấm Thay thế hoặc Giữ cái cũ).</li>
            </ol>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canCopyPrompt}
                onClick={chrome.copyPrompt}
                className={`min-h-11 w-full rounded-lg border px-3.5 py-2 text-sm font-semibold sm:w-auto ${
                  !canCopyPrompt
                    ? "cursor-not-allowed border-line bg-paper text-muted opacity-60"
                    : "border-brand bg-brand text-paper hover:opacity-95"
                }`}
              >
                Sao chép câu lệnh cho Claude
              </button>
              {!chrome.promptText ? (
                <span className="break-words text-sm text-muted">
                  Chưa có dữ liệu ở mục 1 hoặc ảnh đã xác nhận che tên ở mục 2, 3 để tạo câu lệnh.
                </span>
              ) : null}
            </div>

            {chrome.copyStatus ? (
              <p role="status" className="break-words text-sm font-semibold text-brand-ink">
                {chrome.copyStatus}
              </p>
            ) : null}

            {chrome.showPromptFallback && chrome.promptText ? (
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor={`chrome-prompt-fallback-${caseId}`} className="text-sm font-semibold text-ink">
                  Câu lệnh cho Claude (chỉ đọc — hãy chọn tất cả và sao chép):
                </label>
                <textarea
                  id={`chrome-prompt-fallback-${caseId}`}
                  readOnly
                  value={chrome.promptText}
                  onFocus={(event) => event.target.select()}
                  onCopy={chrome.markPromptCopied}
                  className="min-h-[120px] w-full resize-y rounded-lg border border-line bg-paper p-2.5 text-sm leading-relaxed text-ink"
                />
              </div>
            ) : null}
          </div>

          <ClaudeChromeMedia
            handwritingFiles={handwritingFiles}
            handwritingRedacted={handwritingRedacted}
            labFile={labFile}
            labRedacted={labRedacted}
          />

          <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-3">
            <ClaudeChromeResultBox
              id={`chrome-handwriting-${caseId}`}
              label={CLAUDE_CHROME_FIELD_LABELS.handwriting}
              ariaLabel={CLAUDE_CHROME_APPLY_ARIA_LABELS.handwriting}
              placeholder="Claude điền hoặc bác sĩ dán văn bản chữ viết tay tại đây..."
              value={chrome.boxes.handwriting.raw}
              disabled={chrome.isAllDisabled}
              statusMessage={chrome.boxes.handwriting.statusMessage}
              errorMessage={chrome.boxes.handwriting.errorMessage}
              confirmMessage={chrome.boxes.handwriting.confirmMessage}
              onChange={(val) => chrome.setBoxRaw("handwriting", val)}
              onApply={() => chrome.applyBox("handwriting")}
              onConfirmReplace={() => chrome.confirmReplace("handwriting")}
              onCancelReplace={() => chrome.cancelReplace("handwriting")}
            />
            <ClaudeChromeResultBox
              id={`chrome-lab-${caseId}`}
              label={CLAUDE_CHROME_FIELD_LABELS.lab}
              ariaLabel={CLAUDE_CHROME_APPLY_ARIA_LABELS.lab}
              placeholder='[{"name": "...", "value": "...", "unit": "...", "reference": "..."}]'
              value={chrome.boxes.lab.raw}
              disabled={chrome.isAllDisabled}
              statusMessage={chrome.boxes.lab.statusMessage}
              errorMessage={chrome.boxes.lab.errorMessage}
              confirmMessage={chrome.boxes.lab.confirmMessage}
              onChange={(val) => chrome.setBoxRaw("lab", val)}
              onApply={() => chrome.applyBox("lab")}
              onConfirmReplace={() => chrome.confirmReplace("lab")}
              onCancelReplace={() => chrome.cancelReplace("lab")}
            />
            <ClaudeChromeResultBox
              id={`chrome-symptom-${caseId}`}
              label={CLAUDE_CHROME_FIELD_LABELS.symptom}
              ariaLabel={CLAUDE_CHROME_APPLY_ARIA_LABELS.symptom}
              placeholder='[{"text": "...", "quote": "...", "certain": true}]'
              value={chrome.boxes.symptom.raw}
              disabled={chrome.isSymptomDisabled}
              disabledHint={symptomHint}
              statusMessage={chrome.boxes.symptom.statusMessage}
              errorMessage={chrome.boxes.symptom.errorMessage}
              confirmMessage={chrome.boxes.symptom.confirmMessage}
              onChange={(val) => chrome.setBoxRaw("symptom", val)}
              onApply={() => chrome.applyBox("symptom")}
              onConfirmReplace={() => chrome.confirmReplace("symptom")}
              onCancelReplace={() => chrome.cancelReplace("symptom")}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
