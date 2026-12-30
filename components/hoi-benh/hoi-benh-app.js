"use client";

// Máy trạng thái 3 màn: chuan-bi -> hoi -> xem-lai. Giữ toàn bộ câu trả lời trong bộ nhớ trang (mất khi đóng tab).

import { useState } from "react";
import { useHoiBenhSession } from "@/hooks/use-hoi-benh-session";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import { buildAnswerList } from "@/lib/hoi-benh/session-state";
import PrepScreen from "./prep-screen";
import QuestionScreen from "./question-screen";
import ReviewScreen from "./review-screen";

export default function HoiBenhApp({ cases }) {
  const [prep, setPrep] = useState({ caseId: "", readAloud: true, headset: false, consent: false });
  const [started, setStarted] = useState(false);
  const session = useHoiBenhSession({
    caseId: prep.caseId,
    active: started,
    readAloud: prep.readAloud,
    headset: prep.headset,
  });
  const { state, mic } = session;
  const hasAnswers = started && buildAnswerList(state).some((a) => a.way !== "chua-tra-loi");
  useLeaveWarning(hasAnswers);

  // Bấm tay mới xin khóa và mở mic (trình duyệt cần thao tác người dùng cho mic/giọng đọc)
  const begin = () => {
    setStarted(true);
    mic.start();
  };

  if (!started) return <PrepScreen cases={cases} prep={prep} setPrep={setPrep} onStart={begin} error="" />;
  if (state.finished) {
    return <ReviewScreen state={state} dispatch={session.dispatch} onRestart={session.restartAll} />;
  }
  return <QuestionScreen session={session} />;
}
