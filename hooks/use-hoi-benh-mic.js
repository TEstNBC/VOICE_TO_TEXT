"use client";

// Hook mic cho trang Hỏi bệnh: MỘT phiên Soniox cho cả buổi hỏi (xin khóa một lần, không đóng mở mỗi câu).
// Không lưu âm thanh; chữ chỉ nằm trong bộ nhớ trang. Rời trang hoặc Kết thúc thì hủy sạch (tắt track mic).
// micState: "idle" | "connecting" | "on" | "demo" | "lost" | "error".

import { useCallback, useEffect, useRef, useState } from "react";
import { requestSonioxSessionKey } from "./soniox-recorder-helpers.js";
import { openSonioxLiveSession } from "../lib/soniox/live-client.js";

export const DEMO_MIC_LABEL =
  "Chế độ Demo: không có giọng nói thật, hãy chọn đáp án hoặc nhập tay";

// onText(fullText): gọi mỗi khi Soniox trả chuỗi DỒN mới của cả phiên (đi qua segmenter ở hook session)
export function useHoiBenhMic({ caseId, onText }) {
  const [micState, setMicState] = useState("idle");
  const [fullText, setFullText] = useState("");
  const [message, setMessage] = useState("");
  const liveRef = useRef(null);
  const abortRef = useRef(null);
  const idRef = useRef(0); // đổi số này để vô hiệu mọi callback của phiên cũ
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  });

  // Hủy sạch: yêu cầu xin khóa đang bay + phiên Live (tắt mic, đóng socket)
  const teardown = useCallback(() => {
    idRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    const live = liveRef.current;
    liveRef.current = null;
    live?.abort();
  }, []);

  const open = useCallback(async () => {
    if (!caseId) return;
    teardown();
    const myId = idRef.current;
    const isActive = () => idRef.current === myId;
    const controller = new AbortController();
    abortRef.current = controller;
    setFullText("");
    setMessage("");
    setMicState("connecting");

    const key = await requestSonioxSessionKey(caseId, controller.signal);
    if (!isActive()) return;
    abortRef.current = null;
    if (!key.ok) {
      setMessage(key.error || "Không bật được mic.");
      setMicState("error");
      return;
    }
    if (key.mode === "demo") {
      setMessage(DEMO_MIC_LABEL);
      setMicState("demo");
      return;
    }
    // Mất mic giữa chừng (phiên tự kết thúc hoặc lỗi): báo "lost", câu đã trả lời vẫn giữ nguyên ở reducer
    const lose = (text) => {
      if (!isActive()) return;
      liveRef.current = null;
      setMessage(text);
      setMicState("lost");
    };
    liveRef.current = openSonioxLiveSession({
      temporaryApiKey: key.temporaryApiKey,
      initialText: "",
      onOpen: () => isActive() && setMicState("on"),
      onTranscript: (text) => {
        if (!isActive()) return;
        setFullText(text);
        onTextRef.current?.(text);
      },
      onFinish: () => lose("Mic đã dừng. Bấm \"Bật lại mic\" để nói tiếp."),
      onError: (text) => lose(text || "Mic bị ngắt."),
    });
  }, [caseId, teardown]);

  const stop = useCallback(() => {
    teardown();
    setMicState("idle");
  }, [teardown]);

  // Rời trang: tắt mic và hủy mọi thứ đang chờ
  useEffect(() => teardown, [teardown]);

  return { micState, fullText, message, start: open, restart: open, stop };
}
