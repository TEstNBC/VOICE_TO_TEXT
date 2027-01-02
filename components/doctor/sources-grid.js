"use client";

// Cột hiển thị 4 nguồn thông tin buổi khám (lời trao đổi, ghi chú viết tay, phiếu xét nghiệm, ghi chú bác sĩ).
// Truyền thống nhất cờ isLocked xuống từng nguồn để đảm bảo dữ liệu không bị thay đổi khi hồ sơ chờ duyệt hoặc đã ký.

import SpeechSource from "./speech-source";
import MeasuresPanel from "./measures-panel";
import SymptomPicker from "./symptom-picker";
import HandwritingSource from "./handwriting-source";
import HandwritingNoteBar from "./handwriting-note-bar";
import LabSource from "./lab-source";
import TempSourceBar from "./temp-source-bar";
import DoctorNoteSource from "./doctor-note-source";
import { useTempSources } from "@/hooks/use-temp-sources";
import { useJustApproved } from "@/hooks/use-just-approved";

// Xếp dọc 4 nguồn theo thứ tự 1, 2, 3, 4 và khóa thao tác khi isLocked = true
export default function SourcesGrid({
  caseId,
  currentDraft,
  isLocked = false,
  aiApiEnabled = false,
  ocrAiEnabled = aiApiEnabled,
  labAiEnabled = aiApiEnabled,
  speechStatusLabel,
  recorder,
  symptomsHook,
  handwritingOcr,
  labOcr,
  onManualSpeechChange,
  onToggleSymptom,
  onChangeHandwritingText,
  onChangeDoctorNote,
  onFillSample,
  onClearLab,
  onChangeMeasure,
}) {
  // Đặt hook tại đây để giữ trạng thái gửi/đếm phiên bản xuyên qua lúc đổi ca khám
  const temp = useTempSources({ caseId });
  // Tự xoá nguồn tạm ngay khi ca hiện tại vừa chuyển sang trạng thái đã duyệt
  useJustApproved({ caseId, workflowStatus: currentDraft.workflowStatus, onApproved: temp.remove });
  const isSourceFileLocked = isLocked || Boolean(temp.busy);

  return (
    <div id="muc-nguon" className="grid min-w-0 scroll-mt-3 grid-cols-1 gap-4">
      <SpeechSource
        speechText={currentDraft.speechText}
        phase={recorder.phase}
        mode={recorder.mode}
        recordingSeconds={recorder.recordingSeconds}
        statusLabel={speechStatusLabel}
        errorMessage={recorder.errorMessage}
        isLocked={isLocked}
        onStartRecording={recorder.startRecording}
        onStopRecording={recorder.stopRecording}
        onCancelConnecting={recorder.cancelConnecting}
        onFillSample={() => onFillSample("speech")}
        onChangeText={onManualSpeechChange}
        footer={
          <SymptomPicker
            aiApiEnabled={aiApiEnabled}
            speechText={currentDraft.speechText}
            symptoms={currentDraft.symptoms}
            isRecordingBusy={recorder.isBusy}
            isExtracting={symptomsHook?.isExtracting}
            isLocked={isLocked}
            errorMessage={symptomsHook?.errorMessage}
            emptyMessage={symptomsHook?.emptyMessage}
            onFindSymptoms={symptomsHook?.findSymptoms}
            onToggleItem={onToggleSymptom}
          />
        }
      />
      <HandwritingSource
        aiApiEnabled={ocrAiEnabled}
        caseId={caseId}
        statusText={currentDraft.handwritingStatus}
        text={currentDraft.handwritingText}
        isReading={handwritingOcr.isReading}
        isLocked={isSourceFileLocked}
        errorMessage={handwritingOcr.errorMessage}
        ocrMeta={handwritingOcr.ocrMeta}
        isRedactedConfirmed={handwritingOcr.isRedactedConfirmed}
        onToggleRedactedConfirmed={handwritingOcr.setRedactedConfirmed}
        fileItems={handwritingOcr.fileItems}
        onFileChange={handwritingOcr.selectFiles}
        onRemoveFile={handwritingOcr.removeFile}
        onReadHandwriting={handwritingOcr.readHandwriting}
        onFillSample={() => onFillSample("handwriting")}
        onChangeText={onChangeHandwritingText}
        footer={
          <HandwritingNoteBar
            key={caseId}
            caseId={caseId}
            text={currentDraft.handwritingText}
            fileCount={handwritingOcr.fileItems.length}
            provider={handwritingOcr.ocrMeta?.provider ?? ""}
            isLocked={isLocked}
            isReading={handwritingOcr.isReading}
            onLoadText={onChangeHandwritingText}
          />
        }
      />
      <LabSource
        aiApiEnabled={labAiEnabled}
        caseId={caseId}
        fileName={currentDraft.labFileName}
        statusText={currentDraft.labStatus}
        labItems={currentDraft.labItems}
        labNote={currentDraft.labNote}
        isReading={labOcr.isReading}
        isLocked={isSourceFileLocked}
        errorMessage={labOcr.errorMessage}
        ocrMeta={labOcr.ocrMeta}
        isRedactedConfirmed={labOcr.isRedactedConfirmed}
        onToggleRedactedConfirmed={labOcr.setRedactedConfirmed}
        onFileChange={labOcr.selectFile}
        onReadLab={labOcr.readLab}
        onFillSample={() => onFillSample("lab")}
        onClearLab={onClearLab}
      />
      <DoctorNoteSource
        doctorNote={currentDraft.doctorNote}
        isLocked={isLocked}
        onFillSample={() => onFillSample("doctorNote")}
        onChangeText={onChangeDoctorNote}
      />
      {/* Sau 4 nguồn đánh số: số đo bổ sung, rồi lưu tạm cho Claude (không đánh số để mục 1–4 liền nhau) */}
      {/* Mỗi khối anh em cùng cấp phải có key khác nhau (kèm caseId) để React không báo trùng key và không giữ lại khối ca cũ khi đổi ca */}
      <MeasuresPanel key={`so-do-${caseId}`} measures={currentDraft.measures} sources={currentDraft} isLocked={isLocked} isRecording={recorder.isBusy} onChange={onChangeMeasure} />
      <TempSourceBar
        key={caseId}
        files={handwritingOcr.selectedFiles}
        handwritingRedacted={handwritingOcr.isRedactedConfirmed}
        labFile={labOcr.selectedFile}
        labRedacted={labOcr.isRedactedConfirmed}
        text={currentDraft.speechText}
        isRecordingBusy={recorder.isBusy}
        isLocked={isLocked}
        sources={temp.sources}
        loadStatus={temp.loadStatus}
        snapshot={temp.snapshot}
        busy={temp.busy}
        progress={temp.progress}
        message={temp.message}
        errorMessage={temp.errorMessage}
        onSave={temp.save}
        onRemove={temp.remove}
        onReload={temp.reload}
      />
    </div>
  );
}
