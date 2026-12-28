"use client";

// Hook quản lý trạng thái ghi âm & nhận dạng giọng nói Soniox stt-rt-v6 (chế độ Demo và Live).
// Nhận { caseId, sampleSpeech, getCurrentText, onTranscriptChange, onStatusLabelChange, onNotify }.
// Khóa phiên theo từng mã ca (sessionId + targetCaseId) để không ghi nhầm văn bản giữa các ca.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  RECORDER_LABELS, abortActiveLiveSession, abortPendingKeyFetch,
  requestSonioxSessionKey, resetRecorderTimers, startDemoTranscriptTimer, startGuardedLiveSession,
} from "./soniox-recorder-helpers.js";

// Hook điều phối vòng đời ghi âm cho khối 01 · Lời trao đổi
export function useSonioxRecorder({ caseId, sampleSpeech, getCurrentText, onTranscriptChange, onStatusLabelChange, onNotify }) {
  const [phase, setPhase] = useState("idle");
  const [mode, setMode] = useState(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");

  const phaseRef = useRef("idle");
  const modeRef = useRef(null);
  const sessionIdRef = useRef(0);
  const activeCaseIdRef = useRef("");
  const liveSessionRef = useRef(null);
  const fetchAbortRef = useRef(null);
  const timersRef = useRef({ seconds: null, demo: null });
  const latestRef = useRef({});

  // Cập nhật các callback mới nhất qua ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = { sampleSpeech, getCurrentText, onTranscriptChange, onStatusLabelChange, onNotify };
  });

  // Cập nhật đồng thời state phase và ref để chặn bấm đúp ngay lập tức
  const updatePhase = useCallback((nextPhase) => {
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, []);

  // Xóa đồng hồ đếm giây và bộ phát từng cụm từ ở chế độ Demo
  const clearTimers = useCallback(() => resetRecorderTimers(timersRef), []);

  // Bật đồng hồ đếm giây cho phiên ghi âm hiện tại
  const startSecondsTimer = useCallback((mySessionId) => {
    clearInterval(timersRef.current.seconds);
    timersRef.current.seconds = setInterval(() => {
      if (sessionIdRef.current === mySessionId) setRecordingSeconds((prev) => prev + 1);
    }, 1000);
  }, []);

  // Đưa trạng thái về rảnh kèm thông báo lỗi hoặc nhãn trạng thái tùy chọn
  const resetToIdle = useCallback(
    (nextError = "", statusLabel = "") => {
      clearTimers();
      liveSessionRef.current = null;
      if (nextError) setErrorMessage(nextError);
      updatePhase("idle");
      latestRef.current.onStatusLabelChange?.(statusLabel);
    },
    [clearTimers, updatePhase]
  );

  // Hủy ngay phiên ghi đang chạy (gồm request fetch, micro, socket, timer) và giữ nguyên chữ của ca cũ
  const abortRecording = useCallback(() => {
    abortPendingKeyFetch(fetchAbortRef);
    clearTimers();
    abortActiveLiveSession(liveSessionRef);
    sessionIdRef.current += 1;
    modeRef.current = null;
    setMode(null);
    phaseRef.current = "idle";
    setPhase("idle");
    setRecordingSeconds(0);
    setErrorMessage("");
    latestRef.current.onStatusLabelChange?.("");
  }, [clearTimers]);

  // Huỷ khi đang kết nối (xin khoá/quyền micro/mở socket): dọn sạch và về sẵn sàng, không báo lỗi đỏ
  const cancelConnecting = useCallback(() => {
    if (phaseRef.current !== "connecting") return;
    abortRecording();
  }, [abortRecording]);

  // Theo dõi mã ca đang mở và tự động dọn phiên ghi khi đổi ca hoặc rời màn hình
  useEffect(() => {
    activeCaseIdRef.current = caseId;
    return () => {
      abortRecording();
    };
  }, [caseId, abortRecording]);

  // Chạy luồng mô phỏng phát từng cụm từ khi server trả mode="demo"
  const runDemoStream = useCallback(
    (mySessionId, targetCaseId) => {
      modeRef.current = "demo";
      setMode("demo");
      updatePhase("recording");
      latestRef.current.onStatusLabelChange?.(RECORDER_LABELS.recordingDemo);
      startSecondsTimer(mySessionId);

      timersRef.current.demo = startDemoTranscriptTimer({
        initialText: latestRef.current.getCurrentText?.(),
        sampleSpeech: latestRef.current.sampleSpeech,
        isActive: () => sessionIdRef.current === mySessionId,
        onChunk: (nextText) => latestRef.current.onTranscriptChange?.(targetCaseId, nextText),
        onComplete: () => {
          resetToIdle("", RECORDER_LABELS.doneDemo);
          latestRef.current.onNotify?.(RECORDER_LABELS.notifyDoneDemo);
        },
      });
    },
    [resetToIdle, startSecondsTimer, updatePhase]
  );

  // Bắt đầu phiên ghi âm: xin khóa tạm qua /api/soniox-key rồi chạy Demo hoặc Soniox Live
  const startRecording = useCallback(async () => {
    if (phaseRef.current !== "idle" || !caseId) return;
    const mySessionId = sessionIdRef.current + 1;
    sessionIdRef.current = mySessionId;
    const targetCaseId = caseId;

    setErrorMessage("");
    setRecordingSeconds(0);
    updatePhase("connecting");
    latestRef.current.onStatusLabelChange?.(RECORDER_LABELS.connecting);

    fetchAbortRef.current?.abort();
    const fetchController = new AbortController();
    fetchAbortRef.current = fetchController;

    const keyResult = await requestSonioxSessionKey(targetCaseId, fetchController.signal);
    if (fetchAbortRef.current === fetchController) fetchAbortRef.current = null;
    if (sessionIdRef.current !== mySessionId) return;
    if (!keyResult.ok) {
      if (!keyResult.aborted) resetToIdle(keyResult.error, "");
      return;
    }
    if (keyResult.mode === "demo") return runDemoStream(mySessionId, targetCaseId);

    modeRef.current = "live";
    setMode("live");
    liveSessionRef.current = startGuardedLiveSession({
      temporaryApiKey: keyResult.temporaryApiKey,
      initialText: latestRef.current.getCurrentText?.(),
      isActive: () => sessionIdRef.current === mySessionId,
      onActiveOpen: () => {
        startSecondsTimer(mySessionId);
        updatePhase("recording");
        latestRef.current.onStatusLabelChange?.(RECORDER_LABELS.recordingLive);
      },
      onActiveTranscript: (text) => latestRef.current.onTranscriptChange?.(targetCaseId, text),
      onActiveFinish: () => resetToIdle("", RECORDER_LABELS.finalizedLive),
      onActiveError: (message) => resetToIdle(message, ""),
    });
  }, [caseId, resetToIdle, runDemoStream, startSecondsTimer, updatePhase]);

  // Dừng ghi âm: dừng tức thì với Demo; tắt micro ngay và chờ Soniox chốt chữ với Live
  const stopRecording = useCallback(() => {
    if (phaseRef.current !== "recording") return;
    if (modeRef.current === "demo") {
      sessionIdRef.current += 1;
      resetToIdle("", RECORDER_LABELS.stoppedDemo);
      latestRef.current.onNotify?.(RECORDER_LABELS.notifyStoppedDemo);
      return;
    }
    clearTimers();
    updatePhase("stopping");
    latestRef.current.onStatusLabelChange?.(RECORDER_LABELS.stoppingLive);
    if (liveSessionRef.current) liveSessionRef.current.requestStop();
    else resetToIdle("", RECORDER_LABELS.finalizedLive);
  }, [clearTimers, resetToIdle, updatePhase]);

  return {
    phase,
    mode,
    recordingSeconds,
    errorMessage,
    isBusy: phase !== "idle",
    isRecording: phase === "recording",
    startRecording,
    stopRecording,
    cancelConnecting,
    abortRecording,
  };
}
