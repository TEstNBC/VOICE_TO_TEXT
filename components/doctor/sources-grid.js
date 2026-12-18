"use client";

// Lưới hiển thị 4 nguồn thông tin buổi khám (lời trao đổi, ghi chú viết tay, phiếu xét nghiệm, ghi chú bác sĩ).
// Truyền thống nhất cờ isLocked xuống từng nguồn để đảm bảo dữ liệu không bị thay đổi khi hồ sơ chờ duyệt hoặc đã ký.

import SpeechSource from "./speech-source";
import HandwritingSource from "./handwriting-source";
import HandwritingNoteBar from "./handwriting-note-bar";
import LabSource from "./lab-source";
import DoctorNoteSource from "./doctor-note-source";

// Hiển thị lưới 2 cột (1 cột trên 360px) gồm 4 nguồn thông tin và khóa thao tác khi isLocked = true
export default function SourcesGrid({
  caseId,
  currentDraft,
  isLocked = false,
  speechStatusLabel,
  recorder,
  handwritingOcr,
  labOcr,
  onManualSpeechChange,
  onChangeHandwritingText,
  onChangeDoctorNote,
  onFillSample,
  onClearLab,
}) {
  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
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
        onFillSample={() => onFillSample("speech")}
        onChangeText={onManualSpeechChange}
      />
      <HandwritingSource
        caseId={caseId}
        statusText={currentDraft.handwritingStatus}
        text={currentDraft.handwritingText}
        isReading={handwritingOcr.isReading}
        isLocked={isLocked}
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
        caseId={caseId}
        fileName={currentDraft.labFileName}
        statusText={currentDraft.labStatus}
        labItems={currentDraft.labItems}
        labNote={currentDraft.labNote}
        isReading={labOcr.isReading}
        isLocked={isLocked}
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
    </div>
  );
}
