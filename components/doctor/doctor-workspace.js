"use client";

// Màn hình làm việc chính của bác sĩ: giữ tập trung state phiên khám, timer, handler và ghép các khối con.
// Nhận props từ server: doctor ({ id, name, email }) và cases (đã lọc quyền qua canViewCase ở server).
// T3 sẽ nối Soniox thật ở luồng ghi âm; giai đoạn 1 chỉ lưu nháp trong bộ nhớ phiên trình duyệt, không lưu DB.

import { useCallback, useEffect, useRef, useState } from "react";
import { buildMergedDraft } from "@/lib/draft-merger";
import { createEmptyCaseDraft, formatCurrentTimeHHMM, formatFileSize } from "@/lib/doctor-workspace-helpers";
import Toast from "@/components/ui/toast";
import WorkspaceHeader from "./workspace-header";
import CaseCard from "./case-card";
import SpeechSource from "./speech-source";
import HandwritingSource from "./handwriting-source";
import LabSource from "./lab-source";
import DoctorNoteSource from "./doctor-note-source";
import MergePanel from "./merge-panel";

export default function DoctorWorkspace({ doctor, cases = [] }) {
  const [activeCaseId, setActiveCaseId] = useState(() => cases[0]?.id ?? "");
  // Lưu riêng dữ liệu từng ca theo phiên trình duyệt (chưa lưu database ở giai đoạn 1)
  const [draftStateByCaseId, setDraftStateByCaseId] = useState({});
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef(null);

  const currentCase = cases.find((item) => item.id === activeCaseId) ?? cases[0] ?? null;
  const currentCaseId = currentCase?.id ?? "";
  const sampleSources = currentCase?.sampleSources;
  const currentSampleSpeech = sampleSources?.speech ?? "";
  const currentDraft = (currentCaseId && draftStateByCaseId[currentCaseId]) || createEmptyCaseDraft();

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

  // Bộ đếm giây ghi âm mô phỏng; tự điền lời trao đổi mẫu ở giây thứ 5 nếu đang trống
  useEffect(() => {
    if (!isRecording || !currentCaseId) return;
    let elapsed = 0;
    const intervalId = setInterval(() => {
      elapsed += 1;
      setRecordingSeconds(elapsed);
      if (elapsed === 5 && currentSampleSpeech) {
        setDraftStateByCaseId((prev) => {
          const existing = prev[currentCaseId] ?? createEmptyCaseDraft();
          if (existing.speechText.trim()) return prev;
          return {
            ...prev,
            [currentCaseId]: {
              ...existing,
              speechText: `${currentSampleSpeech}\n\n[Nội dung giọng nói mô phỏng · bác sĩ cần kiểm tra]`,
            },
          };
        });
      }
    }, 1000);
    // Dọn interval khi dừng ghi âm, đổi ca hoặc rời màn hình
    return () => clearInterval(intervalId);
  }, [isRecording, currentCaseId, currentSampleSpeech]);

  // Cập nhật từng phần bản nháp của ca khám đang mở
  function updateCurrentCaseDraft(updater) {
    if (!currentCaseId) return;
    setDraftStateByCaseId((prev) => {
      const existing = prev[currentCaseId] ?? createEmptyCaseDraft();
      const nextValue = typeof updater === "function" ? updater(existing) : { ...existing, ...updater };
      return { ...prev, [currentCaseId]: nextValue };
    });
  }

  // Dừng ghi âm mô phỏng trước khi chuyển sang ca khám khác
  function handleSelectCase(nextCaseId) {
    setIsRecording(false);
    setRecordingSeconds(0);
    setActiveCaseId(nextCaseId);
  }

  // Bật hoặc tắt trạng thái ghi âm mô phỏng
  function handleToggleRecording() {
    setRecordingSeconds(0);
    if (isRecording) {
      setIsRecording(false);
      return showToast("Đã dừng ghi âm mô phỏng.");
    }
    setIsRecording(true);
  }

  // Đọc tên và dung lượng tệp ảnh/PDF ngay trên trình duyệt, không tải lên máy chủ
  function handleFilePick(event, fileNameKey, statusKey) {
    const file = event.target.files?.[0];
    if (!file) return;
    updateCurrentCaseDraft({
      [fileNameKey]: `${file.name} · ${formatFileSize(file.size)}`,
      [statusKey]: "Đã chọn tệp",
    });
    // Reset input để chọn lại cùng một tệp vẫn kích hoạt sự kiện onChange
    event.target.value = "";
  }

  // Điền dữ liệu mẫu cho từng khối nguồn (lời trao đổi, viết tay, xét nghiệm, ghi chú bác sĩ)
  function handleFillSample(kind) {
    if (kind === "speech" && sampleSources?.speech) {
      updateCurrentCaseDraft({ speechText: sampleSources.speech });
      return showToast("Đã điền lời trao đổi mẫu.");
    }
    if (kind === "handwriting" && sampleSources?.handwriting) {
      updateCurrentCaseDraft({ handwritingText: sampleSources.handwriting, handwritingStatus: "Đã điền mẫu" });
      return showToast("Đã điền ghi chú viết tay mẫu.");
    }
    if (kind === "lab") {
      updateCurrentCaseDraft({
        labItems: sampleSources?.labs ?? [],
        labStatus: "Đã điền phiếu mẫu",
        labNote: "Dữ liệu xét nghiệm mẫu của ca khám. Vui lòng đối chiếu phiếu gốc và không thay thế nhận định chuyên môn.",
      });
      return showToast("Đã điền phiếu xét nghiệm mẫu.");
    }
    if (kind === "doctorNote" && sampleSources?.doctorNote) {
      updateCurrentCaseDraft({ doctorNote: sampleSources.doctorNote });
      showToast("Đã điền ghi chú bác sĩ mẫu.");
    }
  }

  // Mô phỏng OCR cho ảnh ghi chú viết tay hoặc phiếu xét nghiệm để bác sĩ rà soát
  function handleRunMockOcr(kind) {
    if (kind === "handwriting") {
      if (!currentDraft.handwritingFileName) return showToast("Chọn ảnh ghi chú trước.");
      updateCurrentCaseDraft({
        handwritingText: `${sampleSources?.handwriting ?? ""}\n\n[OCR mô phỏng · cần đối chiếu ảnh gốc]`,
        handwritingStatus: "Chờ bác sĩ xác nhận",
      });
      return showToast("Đã tạo văn bản OCR mẫu để rà soát.");
    }
    if (!currentDraft.labFileName) return showToast("Chọn phiếu xét nghiệm trước.");
    updateCurrentCaseDraft({
      labItems: sampleSources?.labs ?? [],
      labStatus: "Chờ bác sĩ xác nhận",
      labNote: "OCR mô phỏng · số liệu mẫu, không đọc từ tệp đã chọn. Vui lòng đối chiếu phiếu gốc và không dùng để tự kết luận chẩn đoán.",
    });
    showToast("Đã trích xuất các chỉ số mẫu để rà soát.");
  }

  // Xóa dữ liệu phiếu xét nghiệm của ca đang mở về trạng thái trống
  function handleClearLab() {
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
    updateCurrentCaseDraft((prev) => ({
      ...prev,
      mergedDraft: value,
      draftStatus: value.trim() ? "editing" : "empty",
    }));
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
              isRecording={isRecording}
              recordingSeconds={recordingSeconds}
              onToggleRecording={handleToggleRecording}
              onFillSample={() => handleFillSample("speech")}
              onChangeText={(speechText) => updateCurrentCaseDraft({ speechText })}
            />
            <HandwritingSource
              caseId={currentCase.id}
              fileName={currentDraft.handwritingFileName}
              statusText={currentDraft.handwritingStatus}
              text={currentDraft.handwritingText}
              onFileChange={(event) => handleFilePick(event, "handwritingFileName", "handwritingStatus")}
              onReadHandwriting={() => handleRunMockOcr("handwriting")}
              onFillSample={() => handleFillSample("handwriting")}
              onChangeText={(handwritingText) => updateCurrentCaseDraft({ handwritingText })}
            />
            <LabSource
              caseId={currentCase.id}
              fileName={currentDraft.labFileName}
              statusText={currentDraft.labStatus}
              labItems={currentDraft.labItems}
              labNote={currentDraft.labNote}
              onFileChange={(event) => handleFilePick(event, "labFileName", "labStatus")}
              onReadLab={() => handleRunMockOcr("lab")}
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
