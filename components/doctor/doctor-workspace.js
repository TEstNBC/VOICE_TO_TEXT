"use client";

// Màn hình làm việc chính của bác sĩ: điều phối ghi âm (T3), viết tay (T4), xét nghiệm (T5), gộp hồ sơ (T6), duyệt ký & xuất Word (T7).
// Nhận props từ server: doctor ({ id, name, email }) và cases (đã lọc quyền qua canViewCase ở server).
// Giai đoạn 1 chỉ lưu nháp trong bộ nhớ phiên trình duyệt, không lưu ca khám vào database.

import { useState } from "react";
import { useCaseDrafts } from "@/hooks/use-case-drafts";
import { useSonioxRecorder } from "@/hooks/use-soniox-recorder";
import { useHandwritingOcr } from "@/hooks/use-handwriting-ocr";
import { useLabOcr } from "@/hooks/use-lab-ocr";
import { useMeasureChange } from "@/hooks/use-measure-change";
import { useAutoDraft } from "@/hooks/use-auto-draft";
import { useInlineConfirm } from "@/hooks/use-inline-confirm";
import { useToastMessage } from "@/hooks/use-toast-message";
import { useMergeDraft } from "@/hooks/use-merge-draft";
import { useSymptoms } from "@/hooks/use-symptoms";
import { useSourceActions } from "@/hooks/use-source-actions";
import { useWordExport } from "@/hooks/use-word-export";
import { toWordSafeDraft } from "@/lib/auto-draft/word-safe-draft";
import { canExportWord } from "@/lib/review/case-workflow";
import { getKeptSymptoms } from "@/lib/symptoms/symptom-selection";
import Toast from "@/components/ui/toast";
import WorkspaceHeader from "./workspace-header";
import CaseCard from "./case-card";
import ClaudeChromePanel from "./claude-chrome-panel";
import SourcesGrid from "./sources-grid";
import MergePanel from "./merge-panel";
import ReviewPanel from "./review-panel";
import WorkspaceQuickNav from "./workspace-quick-nav";

// Thành phần điều phối màn hình làm việc bác sĩ với 4 nguồn, gộp nháp, duyệt 5 trạng thái và xuất Word (.docx)
export default function DoctorWorkspace({ doctor, cases = [], initialCaseId = "", initialTab = "", agentChainEnabled = false, aiApiEnabled = false, ocrAiEnabled = aiApiEnabled, labAiEnabled = aiApiEnabled, draftProviders = [] }) {
  const [speechStatusLabel, setSpeechStatusLabel] = useState("");
  const { toastMessage, showToast } = useToastMessage(); // thông báo ngắn tự ẩn sau 2,4 giây

  const drafts = useCaseDrafts({ cases, initialCaseId, onNotify: showToast });
  const { currentCase, currentCaseId, currentDraft, isLocked } = drafts;
  const handleMeasureChange = useMeasureChange(drafts.updateCurrentCaseDraft);
  const doctorLabel = doctor?.name || doctor?.email || "Bác sĩ phụ trách";

  const recorder = useSonioxRecorder({
    caseId: currentCaseId, sampleSpeech: drafts.currentSampleSpeech, getCurrentText: drafts.getCurrentSpeechText,
    onTranscriptChange: drafts.handleTranscriptChange, onStatusLabelChange: setSpeechStatusLabel, onNotify: showToast,
  });

  const handwritingOcr = useHandwritingOcr({
    caseId: currentCaseId, onFileAccepted: drafts.handleHandwritingFileAccepted,
    onFileCleared: drafts.handleHandwritingFileCleared, onRecognized: drafts.handleHandwritingRecognized, onNotify: showToast,
  });

  const labOcr = useLabOcr({
    caseId: currentCaseId, onFileAccepted: drafts.handleLabFileAccepted,
    onFileCleared: drafts.handleLabFileCleared, onRecognized: drafts.handleLabRecognized, onNotify: showToast,
  });

  const symptomsHook = useSymptoms({ caseId: currentCaseId, onExtracted: (id, symptoms) => drafts.updateUnlockedDraftById(id, { symptoms }), onNotify: showToast });
  const autoDraft = useAutoDraft({ currentCase, currentDraft, isLocked, applySyncedDraft: drafts.applySyncedDraft });
  const mergeDraft = useMergeDraft({ caseId: currentCaseId, onMerged: autoDraft.handleAiMerged, onNotify: showToast });
  // Ảnh đầu tiên mỗi loại (chỉ nằm trên RAM) để A2/A3 đọc lại đối chiếu
  const getCompareImages = () => ({ handwritingFile: handwritingOcr.getFirstFile(), handwritingRedacted: handwritingOcr.isRedactedConfirmed, handwritingUnread: handwritingOcr.hasUnreadFile(), labFile: labOcr.getFirstFile(), labRedacted: labOcr.isRedactedConfirmed, labUnread: labOcr.hasUnreadFile() });
  const agentChain = useMergeDraft({ caseId: currentCaseId, endpoint: "/api/agent-runs", onMerged: autoDraft.handleAiMerged, onNotify: showToast, getCompareImages });
  const wordExport = useWordExport({ caseId: currentCaseId, onExported: drafts.markWordExported, onNotify: showToast });
  const { handleManualSpeechChange, handleToggleSymptom, handleFillSample, handleClearLab } = useSourceActions({ drafts, recorder, handwritingOcr, labOcr, symptoms: symptomsHook, setSpeechStatusLabel });
  const confirm = useInlineConfirm(currentCaseId);
  const isSourceBusy = recorder.isBusy || handwritingOcr.isReading || labOcr.isReading || symptomsHook.isExtracting;

  // Dừng mọi luồng bất đồng bộ đang chạy trên các nguồn/gộp hồ sơ
  function abortEditingStreams() {
    recorder.abortRecording();
    symptomsHook.abortSymptoms();
    handwritingOcr.abortOcr();
    labOcr.abortOcr();
    mergeDraft.abortMerge();
    agentChain.abortMerge();
  }

  // Hủy sạch 5 luồng bất đồng bộ trước khi đổi ca khám
  function handleSelectCase(nextCaseId) {
    if (nextCaseId === drafts.activeCaseId) return;
    abortEditingStreams();
    wordExport.abortExport();
    setSpeechStatusLabel("");
    confirm.clear();
    drafts.setActiveCaseId(nextCaseId);
  }

  // Chặn thao tác với bản nháp khi ghi âm hoặc OCR đang chạy ngầm
  function blockIfSourceBusy() {
    if (!isSourceBusy) return false;
    showToast("Vui lòng dừng ghi âm hoặc chờ đọc tài liệu xong trước khi tiếp tục.");
    return true;
  }

  // Chạy gộp bằng hook được chọn (nút gộp cũ hoặc chuỗi agent) sau khi kiểm khóa/nguồn; nháp mất cấu trúc thì hỏi ngay trên trang
  function runMergeWithHook(targetHook, otherHook, action, confirmed) {
    if (isLocked || blockIfSourceBusy() || confirm.shouldAsk(action, { isPaused: autoDraft.isPaused }, confirmed)) return;
    otherHook.abortMerge(); // xóa lỗi, badge và bảng bước của luồng kia để không hiện số liệu cũ
    const { speechText, handwritingText, labItems, doctorNote, symptoms, measures } = currentDraft;
    autoDraft.rememberAiSources({ speechText, handwritingText, labItems, doctorNote, symptoms, measures }); // số đo chỉ để ghép nháp, không gửi cho AI
    targetHook.mergeDraft({ speechText, handwritingText, labItems, doctorNote, keptSymptoms: getKeptSymptoms({ symptoms, speechText }) });
  }

  function handleMergeDraft(confirmed) { runMergeWithHook(mergeDraft, agentChain, "merge", confirmed); }
  function handleRunAgentChain(confirmed) { runMergeWithHook(agentChain, mergeDraft, "agent", confirmed); }

  // Ghép lại từ đầu luôn hỏi trước vì bỏ cả phần bác sĩ đã sửa
  function handleRestartDraft(confirmed) {
    if (!isLocked && !blockIfSourceBusy() && !confirm.shouldAsk("restart", {}, confirmed)) autoDraft.handleRestart();
  }
  // "Tiếp tục" chạy lại đúng thao tác đó, vẫn qua các bước kiểm khóa/nguồn bận như lúc bấm
  const handleConfirmYes = () => confirm.runConfirmed({ merge: handleMergeDraft, agent: handleRunAgentChain, submit: handleSubmitForReview, restart: handleRestartDraft });

  // Xóa thông báo lỗi gộp hồ sơ khi bác sĩ tự chỉnh sửa ô bản nháp tổng hợp
  function handleChangeMergedDraft(value) { mergeDraft.clearError(); agentChain.clearError(); drafts.handleMergedDraftChange(value); }

  // Lưu bản nháp hiện tại nếu các nguồn đang rảnh
  function handleSaveDraft() { if (!blockIfSourceBusy()) { autoDraft.syncNow(); drafts.saveDraft(); } }

  // Gửi hồ sơ sang Chờ bác sĩ duyệt; chỉ dừng các luồng nếu đang thực sự chạy để giữ badge ocrMeta/mergeMeta
  function handleSubmitForReview(confirmed) {
    if (blockIfSourceBusy()) return;
    // Ghép nốt phần vừa nhập, rồi nhắc nếu còn ô có bản mới bác sĩ chưa xem
    const pendingCount = Object.keys(autoDraft.syncNow()?.sync?.offers ?? {}).length;
    if (confirm.shouldAsk("submit", { pendingCount }, confirmed) || !drafts.submitForReview()) return;
    confirm.clear(); // hồ sơ đã khoá: bỏ mọi câu hỏi cũ để "Mở lại để sửa" không hiện lại
    if (recorder.isBusy) recorder.abortRecording();
    if (symptomsHook.isExtracting) symptomsHook.abortSymptoms();
    if (handwritingOcr.isReading) handwritingOcr.abortOcr();
    if (labOcr.isReading) labOcr.abortOcr();
    if (mergeDraft.isMerging) mergeDraft.abortMerge();
    if (agentChain.isMerging) agentChain.abortMerge();
    wordExport.clearError();
  }

  // Gọi /api/xuat-word để tải file .docx của hồ sơ đã duyệt & ký
  function handleExportWord() {
    const { workflowStatus, approvalConfirmed, approvedAt, mergedDraft, labItems } = currentDraft;
    wordExport.exportWord({ workflowStatus, approvalConfirmed, approvedAt, mergedDraft: toWordSafeDraft(mergedDraft), labItems });
  }

  return (
    <div className="mx-auto w-full max-w-[1920px] min-w-0 px-3 py-4 pb-24 sm:px-6 sm:py-7 lg:pb-7">
      <WorkspaceHeader doctor={doctor} />
      {!currentCase ? (
        <section className="rounded-xl border border-line bg-paper p-4 text-base text-muted">
          Chưa có ca khám nào được phân công cho tài khoản này.
        </section>
      ) : (
        <>
          <CaseCard currentCase={currentCase} cases={cases} onSelectCase={handleSelectCase} />
          {/* Từ 1024px chia đôi: trái là 4 nguồn, phải là nháp đứng yên khi cuộn. Màn nhỏ hơn xếp một cột */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
            <SourcesGrid
              caseId={currentCase.id} currentDraft={currentDraft} isLocked={isLocked} aiApiEnabled={aiApiEnabled}
              ocrAiEnabled={ocrAiEnabled} labAiEnabled={labAiEnabled}
              speechStatusLabel={speechStatusLabel} recorder={recorder} symptomsHook={symptomsHook} handwritingOcr={handwritingOcr} labOcr={labOcr}
              onManualSpeechChange={handleManualSpeechChange} onToggleSymptom={handleToggleSymptom}
              onChangeHandwritingText={(handwritingText) => drafts.updateCurrentCaseDraft({ handwritingText })}
              onChangeDoctorNote={(doctorNote) => drafts.updateCurrentCaseDraft({ doctorNote })}
              onFillSample={handleFillSample} onClearLab={handleClearLab} onChangeMeasure={handleMeasureChange}
            />
            <MergePanel
              currentCase={currentCase} initialCaseId={initialCaseId} initialTab={initialTab} labItems={currentDraft.labItems}
              mergedDraft={currentDraft.mergedDraft} workflowStatus={currentDraft.workflowStatus}
              savedAt={currentDraft.savedAt} approvedAt={currentDraft.approvedAt}
              isLocked={isLocked} isSourceBusy={isSourceBusy}
              isMerging={mergeDraft.isMerging || agentChain.isMerging}
              aiApiEnabled={aiApiEnabled} agentChainEnabled={agentChainEnabled} isAgentRunning={agentChain.isMerging} agentRun={agentChain.agentRun}
              mergeMeta={agentChain.mergeMeta || mergeDraft.mergeMeta} errorMessage={agentChain.errorMessage || mergeDraft.errorMessage}
              onMergeDraft={handleMergeDraft} onRunAgentChain={handleRunAgentChain} onChangeMergedDraft={handleChangeMergedDraft}
              onSaveDraft={handleSaveDraft} onSubmitDraft={handleSubmitForReview}
              confirmPrompt={isLocked ? null : confirm.pending} onConfirmYes={handleConfirmYes} onConfirmNo={confirm.clear}
              offers={autoDraft.offers} isAutoPaused={autoDraft.isPaused}
              onResolveOffer={autoDraft.handleResolveOffer} onRestartDraft={handleRestartDraft} onLeavePlainEditor={autoDraft.syncNow} onAcceptClaudeDraft={autoDraft.acceptClaudeDraft}
              // Chỉ cho điền mẫu từ tờ Word khi mục lời trao đổi còn trống để không đè lời đã ghi
              onFillSample={currentDraft.speechText?.trim() ? undefined : () => handleFillSample("speech")}
            />
          </div>
          <ReviewPanel
            caseId={currentCase.id} workflowStatus={currentDraft.workflowStatus} savedAt={currentDraft.savedAt}
            approvalConfirmed={currentDraft.approvalConfirmed} approvedAt={currentDraft.approvedAt}
            approvedBy={currentDraft.approvedBy} exportedAt={currentDraft.exportedAt}
            canExport={canExportWord(currentDraft)} isExporting={wordExport.isExporting}
            exportError={wordExport.errorMessage} onToggleApprovalConfirm={drafts.toggleApprovalConfirm}
            onReturnForRevision={(fromApproved) => { wordExport.clearError(); confirm.clear(); drafts.returnForRevision(fromApproved); }}
            onApproveAndSign={() => drafts.approveAndSign(doctorLabel)} onExportWord={handleExportWord}
          />
          {/* Khu kỹ thuật cho Claude đặt cuối trang: bác sĩ làm việc chính (ghi âm, nháp, duyệt) trước */}
          <WorkspaceQuickNav />
          <ClaudeChromePanel key={currentCase.id} caseId={currentCase.id} drafts={drafts} handwritingOcr={handwritingOcr} labOcr={labOcr} isSourceBusy={isSourceBusy} isRecordingBusy={recorder.isBusy} aiApiEnabled={aiApiEnabled} draftProviders={draftProviders} />
        </>
      )}
      <Toast message={toastMessage} />
    </div>
  );
}
