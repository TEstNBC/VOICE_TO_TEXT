"use client";

// Màn hình làm việc chính của bác sĩ: điều phối ghi âm Soniox (T3), đọc chữ viết tay (T4), đọc phiếu xét nghiệm (T5) và gộp hồ sơ (T6).
// Nhận props từ server: doctor ({ id, name, email }) và cases (đã lọc quyền qua canViewCase ở server).
// Giai đoạn 1 chỉ lưu nháp trong bộ nhớ phiên trình duyệt, không lưu ca khám vào database.

import { useCallback, useEffect, useRef, useState } from "react";
import { useCaseDrafts } from "@/hooks/use-case-drafts";
import { useSonioxRecorder } from "@/hooks/use-soniox-recorder";
import { useHandwritingOcr } from "@/hooks/use-handwriting-ocr";
import { useLabOcr } from "@/hooks/use-lab-ocr";
import { useMergeDraft } from "@/hooks/use-merge-draft";
import Toast from "@/components/ui/toast";
import WorkspaceHeader from "./workspace-header";
import CaseCard from "./case-card";
import SpeechSource from "./speech-source";
import HandwritingSource from "./handwriting-source";
import LabSource from "./lab-source";
import DoctorNoteSource from "./doctor-note-source";
import MergePanel from "./merge-panel";

// Thành phần điều phối màn hình làm việc bác sĩ với 4 nguồn thông tin và bản nháp tổng hợp
export default function DoctorWorkspace({ doctor, cases = [] }) {
  const [speechStatusLabel, setSpeechStatusLabel] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef(null);

  // Hiện thông báo ngắn góc dưới và hẹn giờ tự ẩn sau 2,4 giây
  const showToast = useCallback((message) => {
    clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => setToastMessage(""), 2400);
  }, []);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  const drafts = useCaseDrafts({ cases, onNotify: showToast });
  const { currentCase, currentCaseId, currentDraft } = drafts;

  const recorder = useSonioxRecorder({
    caseId: currentCaseId,
    sampleSpeech: drafts.currentSampleSpeech,
    getCurrentText: drafts.getCurrentSpeechText,
    onTranscriptChange: drafts.handleTranscriptChange,
    onStatusLabelChange: setSpeechStatusLabel,
    onNotify: showToast,
  });

  const handwritingOcr = useHandwritingOcr({
    caseId: currentCaseId,
    onFileAccepted: drafts.handleHandwritingFileAccepted,
    onFileCleared: drafts.handleHandwritingFileCleared,
    onRecognized: drafts.handleHandwritingRecognized,
    onNotify: showToast,
  });

  const labOcr = useLabOcr({
    caseId: currentCaseId,
    onFileAccepted: drafts.handleLabFileAccepted,
    onFileCleared: drafts.handleLabFileCleared,
    onRecognized: drafts.handleLabRecognized,
    onNotify: showToast,
  });

  const mergeDraft = useMergeDraft({
    caseId: currentCaseId,
    onMerged: drafts.handleMergedDraftApplied,
    onNotify: showToast,
  });

  // Hủy sạch 4 luồng bất đồng bộ (ghi âm, viết tay, xét nghiệm, gộp hồ sơ) trước khi đổi ca khám
  function handleSelectCase(nextCaseId) {
    if (nextCaseId === drafts.activeCaseId) return;
    recorder.abortRecording();
    handwritingOcr.abortOcr();
    labOcr.abortOcr();
    mergeDraft.abortMerge();
    setSpeechStatusLabel("");
    drafts.setActiveCaseId(nextCaseId);
  }

  // Cập nhật ô lời trao đổi khi bác sĩ tự chỉnh sửa trực tiếp
  function handleManualSpeechChange(speechText) {
    drafts.updateCurrentCaseDraft({ speechText });
    if (!recorder.isBusy && !speechText.trim()) setSpeechStatusLabel("");
  }

  // Điền dữ liệu mẫu cho từng khối nguồn khi luồng tương ứng đang rảnh
  function handleFillSample(kind) {
    drafts.fillSample(kind, {
      isRecorderBusy: recorder.isBusy,
      isHandwritingReading: handwritingOcr.isReading,
      isLabReading: labOcr.isReading,
      onResetSpeechStatus: () => setSpeechStatusLabel(""),
      onResetHandwriting: () => { handwritingOcr.clearError(); handwritingOcr.resetOcrMeta(); },
      onResetLab: () => { labOcr.clearError(); labOcr.resetOcrMeta(); },
    });
  }

  // Xóa dữ liệu phiếu xét nghiệm của ca đang mở, hủy request đang chạy và đặt lại checkbox
  function handleClearLab() {
    labOcr.clearLabFile();
    drafts.clearLabDraft();
  }

  // Gọi /api/gop-ho-so để gộp 4 nguồn thành bản nháp có gắn nguồn từng dòng
  function handleMergeDraft() {
    const { speechText, handwritingText, labItems, doctorNote } = currentDraft;
    mergeDraft.mergeDraft({ speechText, handwritingText, labItems, doctorNote });
  }

  // Xóa thông báo lỗi gộp hồ sơ khi bác sĩ tự chỉnh sửa ô bản nháp tổng hợp
  function handleChangeMergedDraft(value) {
    mergeDraft.clearError();
    drafts.handleMergedDraftChange(value);
  }

  return (
    <div className="mx-auto w-full max-w-[1050px] min-w-0 px-3 py-4 sm:px-6 sm:py-7">
      <WorkspaceHeader doctor={doctor} />
      {!currentCase ? (
        <section className="rounded-xl border border-line bg-paper p-4 text-sm text-muted">
          Chưa có ca khám nào được phân công cho tài khoản này.
        </section>
      ) : (
        <>
          <CaseCard currentCase={currentCase} cases={cases} onSelectCase={handleSelectCase} />
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            <SpeechSource
              speechText={currentDraft.speechText}
              phase={recorder.phase}
              mode={recorder.mode}
              recordingSeconds={recorder.recordingSeconds}
              statusLabel={speechStatusLabel}
              errorMessage={recorder.errorMessage}
              onStartRecording={recorder.startRecording}
              onStopRecording={recorder.stopRecording}
              onFillSample={() => handleFillSample("speech")}
              onChangeText={handleManualSpeechChange}
            />
            <HandwritingSource
              caseId={currentCase.id}
              fileName={currentDraft.handwritingFileName}
              statusText={currentDraft.handwritingStatus}
              text={currentDraft.handwritingText}
              isReading={handwritingOcr.isReading}
              errorMessage={handwritingOcr.errorMessage}
              ocrMeta={handwritingOcr.ocrMeta}
              isRedactedConfirmed={handwritingOcr.isRedactedConfirmed}
              onToggleRedactedConfirmed={handwritingOcr.setRedactedConfirmed}
              onFileChange={handwritingOcr.selectFile}
              onReadHandwriting={handwritingOcr.readHandwriting}
              onFillSample={() => handleFillSample("handwriting")}
              onChangeText={(handwritingText) => drafts.updateCurrentCaseDraft({ handwritingText })}
            />
            <LabSource
              caseId={currentCase.id}
              fileName={currentDraft.labFileName}
              statusText={currentDraft.labStatus}
              labItems={currentDraft.labItems}
              labNote={currentDraft.labNote}
              isReading={labOcr.isReading}
              errorMessage={labOcr.errorMessage}
              ocrMeta={labOcr.ocrMeta}
              isRedactedConfirmed={labOcr.isRedactedConfirmed}
              onToggleRedactedConfirmed={labOcr.setRedactedConfirmed}
              onFileChange={labOcr.selectFile}
              onReadLab={labOcr.readLab}
              onFillSample={() => handleFillSample("lab")}
              onClearLab={handleClearLab}
            />
            <DoctorNoteSource
              doctorNote={currentDraft.doctorNote}
              onFillSample={() => handleFillSample("doctorNote")}
              onChangeText={(doctorNote) => drafts.updateCurrentCaseDraft({ doctorNote })}
            />
          </div>
          <MergePanel
            mergedDraft={currentDraft.mergedDraft}
            draftStatus={currentDraft.draftStatus}
            savedAt={currentDraft.savedAt}
            isMerging={mergeDraft.isMerging}
            mergeMeta={mergeDraft.mergeMeta}
            errorMessage={mergeDraft.errorMessage}
            onMergeDraft={handleMergeDraft}
            onChangeMergedDraft={handleChangeMergedDraft}
            onSaveDraft={() => drafts.finalizeDraft("save")}
            onSubmitDraft={() => drafts.finalizeDraft("submit")}
          />
        </>
      )}
      <Toast message={toastMessage} />
    </div>
  );
}
