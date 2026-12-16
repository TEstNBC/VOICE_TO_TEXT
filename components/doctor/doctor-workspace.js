"use client";

// Màn hình làm việc chính của bác sĩ: giữ state phiên khám, điều phối ghi âm Soniox (T3), đọc chữ viết tay OCR (T4), đọc phiếu xét nghiệm (T5) và ghép các khối con.
// Nhận props từ server: doctor ({ id, name, email }) và cases (đã lọc quyền qua canViewCase ở server).
// Giai đoạn 1 chỉ lưu nháp trong bộ nhớ phiên trình duyệt, không lưu ca khám vào database.

import { useCallback, useEffect, useRef, useState } from "react";
import { buildMergedDraft } from "@/lib/draft-merger";
import { createEmptyCaseDraft, formatCurrentTimeHHMM, formatFileSize } from "@/lib/doctor-workspace-helpers";
import { LAB_DEFAULT_NOTE } from "@/lib/labs/constants";
import { useSonioxRecorder } from "@/hooks/use-soniox-recorder";
import { useHandwritingOcr } from "@/hooks/use-handwriting-ocr";
import { useLabOcr } from "@/hooks/use-lab-ocr";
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
  const [activeCaseId, setActiveCaseId] = useState(() => cases[0]?.id ?? "");
  const [draftStateByCaseId, setDraftStateByCaseId] = useState({});
  const [speechStatusLabel, setSpeechStatusLabel] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef(null);
  const draftStateRef = useRef(draftStateByCaseId);
  const currentCaseIdRef = useRef("");

  const currentCase = cases.find((item) => item.id === activeCaseId) ?? cases[0] ?? null;
  const currentCaseId = currentCase?.id ?? "";
  const sampleSources = currentCase?.sampleSources;
  const currentSampleSpeech = sampleSources?.speech ?? "";
  const currentDraft = (currentCaseId && draftStateByCaseId[currentCaseId]) || createEmptyCaseDraft();

  // Đồng bộ bản nháp và mã ca hiện tại vào ref để hook ghi âm đọc văn bản nền mới nhất
  useEffect(() => {
    draftStateRef.current = draftStateByCaseId;
    currentCaseIdRef.current = currentCaseId;
  }, [draftStateByCaseId, currentCaseId]);

  // Hiện thông báo ngắn góc dưới và hẹn giờ tự ẩn sau 2,4 giây
  const showToast = useCallback((message) => {
    clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage("");
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  // Dọn timer toast khi rời màn hình
  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  // Đọc văn bản lời trao đổi hiện có của ca đang mở để nối tiếp khi bắt đầu ghi âm
  const getCurrentSpeechText = useCallback(() => {
    const activeId = currentCaseIdRef.current;
    return activeId ? draftStateRef.current[activeId]?.speechText ?? "" : "";
  }, []);

  // Cập nhật bản nháp theo đúng mã ca được truyền vào (tránh ghi nhầm khi chuyển ca)
  const updateCaseDraftById = useCallback((targetCaseId, updater) => {
    if (!targetCaseId) return;
    setDraftStateByCaseId((prev) => {
      const existing = prev[targetCaseId] ?? createEmptyCaseDraft();
      const nextValue = typeof updater === "function" ? updater(existing) : { ...existing, ...updater };
      return { ...prev, [targetCaseId]: nextValue };
    });
  }, []);

  // Ghi nhận văn bản nhận dạng giọng nói vào đúng mã ca của phiên ghi (tránh lẫn giữa các ca)
  const handleTranscriptChange = useCallback(
    (targetCaseId, speechText) => updateCaseDraftById(targetCaseId, { speechText }),
    [updateCaseDraftById]
  );

  // Lưu tên ảnh hợp lệ vào bản nháp khi bác sĩ chọn ảnh viết tay trên trình duyệt
  const handleHandwritingFileAccepted = useCallback(
    (targetCaseId, file) =>
      updateCaseDraftById(targetCaseId, {
        handwritingFileName: `${file.name} · ${formatFileSize(file.size)}`,
        handwritingStatus: "Đã chọn ảnh",
      }),
    [updateCaseDraftById]
  );

  // Xóa tên ảnh cũ về trạng thái trống nếu bác sĩ chọn lại tệp không hợp lệ
  const handleHandwritingFileCleared = useCallback(
    (targetCaseId) =>
      updateCaseDraftById(targetCaseId, {
        handwritingFileName: "",
        handwritingStatus: "Chưa có ảnh",
      }),
    [updateCaseDraftById]
  );

  // Ghi nhận văn bản OCR vào đúng mã ca đã gửi yêu cầu đọc chữ viết tay
  const handleHandwritingRecognized = useCallback(
    (targetCaseId, handwritingText) =>
      updateCaseDraftById(targetCaseId, {
        handwritingText,
        handwritingStatus: "Chờ bác sĩ xác nhận",
      }),
    [updateCaseDraftById]
  );

  // Lưu tên tệp phiếu xét nghiệm hợp lệ vào bản nháp theo đúng mã ca
  const handleLabFileAccepted = useCallback(
    (targetCaseId, file) =>
      updateCaseDraftById(targetCaseId, {
        labFileName: `${file.name} · ${formatFileSize(file.size)}`,
        labStatus: "Đã chọn tệp",
      }),
    [updateCaseDraftById]
  );

  // Xóa tên tệp xét nghiệm cũ khi bác sĩ chọn tệp không hợp lệ
  const handleLabFileCleared = useCallback(
    (targetCaseId) =>
      updateCaseDraftById(targetCaseId, (prev) => ({
        ...prev,
        labFileName: "",
        labStatus:
          prev.labItems.length > 0
            ? prev.labStatus === "Đã chọn tệp"
              ? "Chờ bác sĩ xác nhận"
              : prev.labStatus
            : "Không bắt buộc",
      })),
    [updateCaseDraftById]
  );

  // Ghi nhận danh sách chỉ số xét nghiệm đã trích xuất vào đúng mã ca đã gửi yêu cầu
  const handleLabRecognized = useCallback(
    (targetCaseId, labItems) =>
      updateCaseDraftById(targetCaseId, {
        labItems,
        labStatus: "Chờ bác sĩ xác nhận",
        labNote: LAB_DEFAULT_NOTE,
      }),
    [updateCaseDraftById]
  );

  const recorder = useSonioxRecorder({
    caseId: currentCaseId,
    sampleSpeech: currentSampleSpeech,
    getCurrentText: getCurrentSpeechText,
    onTranscriptChange: handleTranscriptChange,
    onStatusLabelChange: setSpeechStatusLabel,
    onNotify: showToast,
  });

  const handwritingOcr = useHandwritingOcr({
    caseId: currentCaseId,
    onFileAccepted: handleHandwritingFileAccepted,
    onFileCleared: handleHandwritingFileCleared,
    onRecognized: handleHandwritingRecognized,
    onNotify: showToast,
  });

  const labOcr = useLabOcr({
    caseId: currentCaseId,
    onFileAccepted: handleLabFileAccepted,
    onFileCleared: handleLabFileCleared,
    onRecognized: handleLabRecognized,
    onNotify: showToast,
  });

  // Cập nhật từng phần bản nháp của ca khám đang mở
  function updateCurrentCaseDraft(updater) {
    updateCaseDraftById(currentCaseId, updater);
  }

  // Dừng sạch phiên ghi âm và hủy các yêu cầu đọc ảnh/PDF đang chạy trước khi đổi ca khám
  function handleSelectCase(nextCaseId) {
    if (nextCaseId === activeCaseId) return;
    recorder.abortRecording();
    handwritingOcr.abortOcr();
    labOcr.abortOcr();
    setSpeechStatusLabel("");
    setActiveCaseId(nextCaseId);
  }

  // Cập nhật ô lời trao đổi khi bác sĩ tự chỉnh sửa trực tiếp
  function handleManualSpeechChange(speechText) {
    updateCurrentCaseDraft({ speechText });
    if (!recorder.isBusy && !speechText.trim()) setSpeechStatusLabel("");
  }

  // Điền dữ liệu mẫu cho từng khối nguồn (lời trao đổi, viết tay, xét nghiệm, ghi chú bác sĩ)
  function handleFillSample(kind) {
    if (kind === "speech" && sampleSources?.speech && !recorder.isBusy) {
      updateCurrentCaseDraft({ speechText: sampleSources.speech });
      setSpeechStatusLabel("");
      return showToast("Đã điền lời trao đổi mẫu.");
    }
    if (kind === "handwriting" && sampleSources?.handwriting && !handwritingOcr.isReading) {
      handwritingOcr.clearError();
      handwritingOcr.resetOcrMeta();
      updateCurrentCaseDraft({ handwritingText: sampleSources.handwriting, handwritingStatus: "Đã điền mẫu" });
      return showToast("Đã điền ghi chú viết tay mẫu.");
    }
    if (kind === "lab" && !labOcr.isReading) {
      labOcr.clearError();
      labOcr.resetOcrMeta();
      updateCurrentCaseDraft({
        labItems: sampleSources?.labs ?? [],
        labStatus: "Đã điền phiếu mẫu",
        labNote: LAB_DEFAULT_NOTE,
      });
      return showToast("Đã điền phiếu xét nghiệm mẫu.");
    }
    if (kind === "doctorNote" && sampleSources?.doctorNote) {
      updateCurrentCaseDraft({ doctorNote: sampleSources.doctorNote });
      showToast("Đã điền ghi chú bác sĩ mẫu.");
    }
  }

  // Xóa dữ liệu phiếu xét nghiệm của ca đang mở, hủy request đang chạy và đặt lại checkbox
  function handleClearLab() {
    labOcr.clearLabFile();
    updateCurrentCaseDraft({ labFileName: "", labStatus: "Không bắt buộc", labItems: [], labNote: "" });
    showToast("Đã xóa dữ liệu phiếu xét nghiệm.");
  }

  // Ghép nội dung từ 4 nguồn thành bản nháp tổng hợp có gắn nhãn nguồn
  function handleMergeDraft() {
    const merged = buildMergedDraft({
      speechText: currentDraft.speechText,
      handwritingText: currentDraft.handwritingText,
      labItems: currentDraft.labItems,
      doctorNote: currentDraft.doctorNote,
    });
    if (!merged) return showToast("Chưa có nội dung để gộp.");
    updateCurrentCaseDraft({ mergedDraft: merged, draftStatus: "editing" });
    showToast("Đã ghép bản nháp theo từng nguồn.");
  }

  // Cập nhật nội dung và trạng thái khi bác sĩ sửa trực tiếp bản nháp
  function handleMergedDraftChange(value) {
    updateCurrentCaseDraft((prev) => ({ ...prev, mergedDraft: value, draftStatus: value.trim() ? "editing" : "empty" }));
  }

  // Đánh dấu lưu nháp (kèm giờ HH:MM) hoặc gửi duyệt ngay trong bộ nhớ phiên, không ghi DB
  function handleFinalizeDraft(action) {
    if (!currentDraft.mergedDraft.trim()) {
      return showToast(action === "save" ? "Hãy gộp hoặc nhập bản nháp trước." : "Hãy tạo bản nháp trước khi gửi duyệt.");
    }
    if (action === "save") {
      const timeLabel = formatCurrentTimeHHMM();
      updateCurrentCaseDraft({ draftStatus: "saved", savedAt: timeLabel });
      return showToast(`Đã lưu bản nháp trong phiên lúc ${timeLabel}.`);
    }
    updateCurrentCaseDraft({ draftStatus: "submitted" });
    showToast("Bản nháp đã chuyển sang chờ duyệt (trong phiên).");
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
              onChangeText={(handwritingText) => updateCurrentCaseDraft({ handwritingText })}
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
              onChangeText={(doctorNote) => updateCurrentCaseDraft({ doctorNote })}
            />
          </div>
          <MergePanel
            mergedDraft={currentDraft.mergedDraft}
            draftStatus={currentDraft.draftStatus}
            savedAt={currentDraft.savedAt}
            onMergeDraft={handleMergeDraft}
            onChangeMergedDraft={handleMergedDraftChange}
            onSaveDraft={() => handleFinalizeDraft("save")}
            onSubmitDraft={() => handleFinalizeDraft("submit")}
          />
        </>
      )}
      <Toast message={toastMessage} />
    </div>
  );
}
