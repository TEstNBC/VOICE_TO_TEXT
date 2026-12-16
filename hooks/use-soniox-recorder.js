"use client";

// Hook quản lý trạng thái ghi âm & nhận dạng giọng nói Soniox stt-rt-v6 (chế độ Demo và Live).
// Nhận { caseId, sampleSpeech, getCurrentText, onTranscriptChange, onStatusLabelChange, onNotify }.
// Khóa phiên theo từng mã ca (sessionId + targetCaseId) để không ghi nhầm văn bản giữa các ca.

import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_STREAM_INTERVAL_MS, splitDemoSpeechChunks } from "@/lib/soniox/demo-stream";
import { openSonioxLiveSession } from "@/lib/soniox/live-client";

// Hook điều phối vòng đời ghi âm cho khối 01 · Lời trao đổi
export function useSonioxRecorder({
  caseId,
  sampleSpeech,
  getCurrentText,
  onTranscriptChange,
  onStatusLabelChange,
  onNotify,
}) {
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
  const clearTimers = useCallback(() => {
    clearInterval(timersRef.current.seconds);
    clearInterval(timersRef.current.demo);
    timersRef.current = { seconds: null, demo: null };
  }, []);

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
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    clearTimers();
    if (liveSessionRef.current) {
      const activeLive = liveSessionRef.current;
      liveSessionRef.current = null;
      // Gọi abort trước khi tăng sessionId để chốt kịp phần chữ đang nói dở vào đúng ca cũ
      activeLive.abort();
    }
    sessionIdRef.current += 1;
    modeRef.current = null;
    setMode(null);
    phaseRef.current = "idle";
    setPhase("idle");
    setRecordingSeconds(0);
    setErrorMessage("");
    latestRef.current.onStatusLabelChange?.("");
  }, [clearTimers]);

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
      latestRef.current.onStatusLabelChange?.("Đang ghi (Demo)");
      startSecondsTimer(mySessionId);

      const baseText = (latestRef.current.getCurrentText?.() ?? "").trimEnd();
      const chunks = splitDemoSpeechChunks(latestRef.current.sampleSpeech);
      const spoken = [];
      let index = 0;

      timersRef.current.demo = setInterval(() => {
        if (sessionIdRef.current !== mySessionId) return;
        if (index >= chunks.length) {
          resetToIdle("", "Đã hoàn tất (Demo)");
          latestRef.current.onNotify?.("Đã hoàn tất ghi âm mô phỏng (Chế độ Demo).");
          return;
        }
        spoken.push(chunks[index]);
        index += 1;
        const streamed = spoken.join(" ");
        latestRef.current.onTranscriptChange?.(targetCaseId, baseText ? `${baseText}\n${streamed}` : streamed);
      }, DEMO_STREAM_INTERVAL_MS);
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
    latestRef.current.onStatusLabelChange?.("Đang kết nối...");

    fetchAbortRef.current?.abort();
    const fetchController = new AbortController();
    fetchAbortRef.current = fetchController;

    let response;
    let data = {};
    try {
      response = await fetch("/api/soniox-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: targetCaseId }),
        signal: fetchController.signal,
      });
      data = await response.json().catch(() => ({}));
    } catch {
      if (fetchAbortRef.current === fetchController) fetchAbortRef.current = null;
      if (!fetchController.signal.aborted && sessionIdRef.current === mySessionId) {
        resetToIdle("Không kết nối được tới máy chủ để khởi tạo phiên ghi âm.", "");
      }
      return;
    }

    if (fetchAbortRef.current === fetchController) fetchAbortRef.current = null;

    if (sessionIdRef.current !== mySessionId) return;
    if (!response.ok) return resetToIdle(data?.error || "Không thể bắt đầu ghi âm lúc này.", "");
    if (data?.mode === "demo") return runDemoStream(mySessionId, targetCaseId);

    if (data?.mode === "live" && typeof data?.temporaryApiKey === "string") {
      modeRef.current = "live";
      setMode("live");
      liveSessionRef.current = openSonioxLiveSession({
        temporaryApiKey: data.temporaryApiKey,
        initialText: latestRef.current.getCurrentText?.() ?? "",
        onOpen: () => {
          if (sessionIdRef.current !== mySessionId) return;
          startSecondsTimer(mySessionId);
          updatePhase("recording");
          latestRef.current.onStatusLabelChange?.("Đang ghi (Soniox Live)");
        },
        onTranscript: (text) => {
          if (sessionIdRef.current === mySessionId) latestRef.current.onTranscriptChange?.(targetCaseId, text);
        },
        onFinish: () => {
          if (sessionIdRef.current === mySessionId) resetToIdle("", "Đã chốt văn bản");
        },
        onError: (message) => {
          if (sessionIdRef.current === mySessionId) resetToIdle(message, "");
        },
      });
      return;
    }

    resetToIdle("Phản hồi cấu hình nhận dạng giọng nói không hợp lệ.", "");
  }, [caseId, resetToIdle, runDemoStream, startSecondsTimer, updatePhase]);

  // Dừng ghi âm: dừng tức thì với Demo; tắt micro ngay và chờ Soniox chốt chữ với Live
  const stopRecording = useCallback(() => {
    if (phaseRef.current !== "recording") return;
    if (modeRef.current === "demo") {
      sessionIdRef.current += 1;
      resetToIdle("", "Đã dừng (Demo)");
      latestRef.current.onNotify?.("Đã dừng ghi âm mô phỏng.");
      return;
    }
    clearTimers();
    updatePhase("stopping");
    latestRef.current.onStatusLabelChange?.("Đang chốt chữ...");
    if (liveSessionRef.current) liveSessionRef.current.requestStop();
    else resetToIdle("", "Đã chốt văn bản");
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
    abortRecording,
  };
}
