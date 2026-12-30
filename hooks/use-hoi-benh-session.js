"use client";

// Hook nối reducer câu trả lời + mic Soniox + giọng đọc (speechSynthesis) cho trang Hỏi bệnh.
// Mọi dữ liệu chỉ nằm trong bộ nhớ trang; không ghi ra đâu cả.

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useHoiBenhMic } from "./use-hoi-benh-mic.js";
import { SAMPLE_QUESTIONS } from "../lib/hoi-benh/question-bank.js";
import { createInitialState, getCurrentQuestion, reduce } from "../lib/hoi-benh/session-state.js";
import {
  SILENCE_MS_DEFAULT, createSpeechSegmenter, isSilenceElapsed, matchSpokenOption,
} from "../lib/hoi-benh/speech-utils.js";

const TICK_MS = 200;
const AUTO_NEXT_MS = 150;

function cancelSpeech() {
  if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
}

export function useHoiBenhSession({ caseId, active, readAloud, headset }) {
  const [state, dispatch] = useReducer(reduce, SAMPLE_QUESTIONS, createInitialState);
  const [liveText, setLiveText] = useState("");
  const segRef = useRef(null);
  if (segRef.current === null) segRef.current = createSpeechSegmenter();
  const speakingRef = useRef(false);
  const lastChangeRef = useRef(null);
  const liveRef = useRef("");
  const stateRef = useRef(state);
  const optRef = useRef({ readAloud, headset, active });
  const timerRef = useRef(null);

  useEffect(() => {
    stateRef.current = state;
    optRef.current = { readAloud, headset, active };
  });

  // Chữ Soniox đổi: cắt theo câu; nếu loa đang đọc mà không dùng tai nghe thì bỏ chữ (tránh loa dội vào mic)
  const handleText = useCallback((full) => {
    const { headset: hs } = optRef.current;
    const { text, changed } = segRef.current.update(full, { discard: speakingRef.current && !hs });
    if (!changed) return;
    liveRef.current = text;
    lastChangeRef.current = text ? Date.now() : null;
    setLiveText(text);
    if (text && speakingRef.current && hs) cancelSpeech(); // nói chen
  }, []);

  const mic = useHoiBenhMic({ caseId, onText: handleText });

  // Sang câu mới / đổi câu: dừng đọc, đặt mốc cắt chữ và xoá chữ đang nói
  const mark = useCallback(() => {
    cancelSpeech();
    segRef.current.markBoundary();
    liveRef.current = "";
    lastChangeRef.current = null;
    setLiveText("");
  }, []);

  // Mọi đường ĐỔI CÂU đi qua act: hủy hẹn giờ 150 ms cũ để không sang câu hai lần (nhảy cách một câu)
  const act = useCallback((action) => {
    clearTimeout(timerRef.current);
    mark();
    dispatch(action);
  }, [mark]);

  // Bấm đáp án: chọn một thì tự sang câu kế sau 150 ms (không bước xác nhận)
  const choose = useCallback((optionId) => {
    const q = getCurrentQuestion(stateRef.current);
    cancelSpeech();
    dispatch({ type: "select", optionId });
    if (q?.kind === "chon_mot") {
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => act({ type: "next" }), AUTO_NEXT_MS);
    }
  }, [act]);

  // Câu chọn: nhiều lần nói liên tiếp thì NỐI vào ghi chú cũ, không ghi đè làm mất chữ đã nói
  const addNote = useCallback((q, text) => {
    const old = stateRef.current.answers[q.id]?.speech ?? "";
    dispatch({ type: "speech", text: old ? `${old} ${text}` : text });
  }, []);

  // Một setInterval duy nhất: im lặng đủ lâu sau lần chữ đổi cuối thì chốt câu trả lời bằng giọng nói
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => {
      const text = liveRef.current;
      if (!text || !isSilenceElapsed({ lastChangeAt: lastChangeRef.current, now: Date.now(), silenceMs: SILENCE_MS_DEFAULT })) return;
      const q = getCurrentQuestion(stateRef.current);
      if (!q) return;
      if (q.kind === "chon_mot") {
        const optionId = matchSpokenOption(q, text);
        if (optionId) {
          dispatch({ type: "select", optionId });
          act({ type: "next" });
        } else {
          addNote(q, text); // không khớp: chỉ giữ làm ghi chú, KHÔNG tự sang câu
          mark();
        }
      } else if (q.kind === "chon_nhieu") {
        addNote(q, text);
        mark();
      } else {
        dispatch({ type: "speech", text });
        act({ type: "next" });
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, [active, act, mark, addNote]);

  // Đọc to câu hỏi mỗi khi đổi câu (trình duyệt không hỗ trợ thì bỏ qua êm)
  const questionId = getCurrentQuestion(state)?.id;
  const questionText = getCurrentQuestion(state)?.text;
  useEffect(() => {
    if (!active || !readAloud || !questionText) return undefined;
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") return undefined;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(questionText);
    u.lang = "vi-VN";
    let graceTimer = null;
    // Safety: trình duyệt không bắn onend thì vẫn thả cờ sau một hạn theo độ dài câu
    const safety = setTimeout(() => { speakingRef.current = false; }, Math.max(4000, questionText.length * 150));
    u.onstart = () => { clearTimeout(graceTimer); speakingRef.current = true; };
    // Chữ Soniox về trễ sau khi loa đọc xong: giữ bỏ chữ thêm ~700 ms để không nhận lời máy làm lời bệnh nhân
    u.onend = () => { clearTimeout(graceTimer); graceTimer = setTimeout(() => { speakingRef.current = false; }, 700); };
    u.onerror = () => { speakingRef.current = false; };
    synth.speak(u);
    return () => {
      clearTimeout(safety); clearTimeout(graceTimer); speakingRef.current = false;
      u.onstart = u.onend = u.onerror = null; // sự kiện muộn của câu cũ không được đụng cờ của câu mới
      synth.cancel();
    };
  }, [active, readAloud, questionId, questionText]);

  // Đã kết thúc (câu cuối hoặc Kết thúc sớm): tắt mic và giọng đọc
  const { stop: stopMic } = mic;
  useEffect(() => {
    if (state.finished) { stopMic(); cancelSpeech(); }
  }, [state.finished, stopMic]);

  useEffect(() => () => { clearTimeout(timerRef.current); cancelSpeech(); }, []);

  // Làm lại buổi hỏi: xoá câu trả lời, đặt lại mốc cắt chữ và mở lại mic
  const restartAll = useCallback(() => {
    clearTimeout(timerRef.current);
    mark();
    segRef.current.resetSession();
    dispatch({ type: "reset" });
    mic.restart();
  }, [mark, mic]);
  // Bật lại mic giữa buổi: GIỮ NGUYÊN câu đã trả lời, chỉ đặt lại mốc cho phiên mới
  const reopenMic = useCallback(() => {
    segRef.current.resetSession();
    mark();
    mic.restart();
  }, [mark, mic]);

  return { state, dispatch, act, choose, liveText, mic, restartAll, reopenMic };
}
