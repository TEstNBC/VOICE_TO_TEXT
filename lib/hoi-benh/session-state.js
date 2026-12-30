// Reducer thuần (không React) cho buổi hỏi bệnh. Câu trả lời chỉ nằm trong bộ nhớ trang.

const EMPTY_ANSWER = { choiceIds: [], speech: "", typed: "", skipped: false, edited: false };

function emptyAnswer() {
  return { ...EMPTY_ANSWER, choiceIds: [] };
}

export function createInitialState(questions) {
  const answers = {};
  for (const q of questions) answers[q.id] = emptyAnswer();
  return { questions, answers, index: 0, finished: false };
}

// Câu đang hiện: showIf phải thoả VÀ câu được tham chiếu cũng đang hiện (chuỗi phụ thuộc)
export function getVisibleQuestions(questions, answers) {
  const visibleIds = new Set();
  const result = [];
  for (const q of questions) {
    if (q.showIf) {
      const ref = answers?.[q.showIf.questionId];
      const ok =
        visibleIds.has(q.showIf.questionId) &&
        ref &&
        q.showIf.anyOf.some((id) => ref.choiceIds.includes(id));
      if (!ok) continue;
    }
    visibleIds.add(q.id);
    result.push(q);
  }
  return result;
}

function visible(state) {
  return getVisibleQuestions(state.questions, state.answers);
}

function clampIndex(state, index) {
  const last = Math.max(visible(state).length - 1, 0);
  return Math.min(Math.max(index, 0), last);
}

export function getCurrentQuestion(state) {
  return visible(state)[clampIndex(state, state.index)] ?? null;
}

export function getProgress(state) {
  const total = visible(state).length;
  return { current: total === 0 ? 0 : clampIndex(state, state.index) + 1, total };
}

function withAnswer(state, questionId, change) {
  const prev = state.answers[questionId] ?? emptyAnswer();
  const answers = { ...state.answers, [questionId]: { ...prev, ...change } };
  const next = { ...state, answers };
  return { ...next, index: clampIndex(next, state.index) }; // đổi đáp án có thể làm ẩn/hiện câu sau
}

export function reduce(state, action) {
  const q = getCurrentQuestion(state);
  switch (action?.type) {
    case "select": {
      if (!q || !q.options?.some((o) => o.id === action.optionId)) return state;
      const cur = state.answers[q.id].choiceIds;
      let choiceIds;
      if (q.kind === "chon_mot") choiceIds = [action.optionId];
      else if (q.kind === "chon_nhieu")
        choiceIds = cur.includes(action.optionId)
          ? cur.filter((id) => id !== action.optionId)
          : [...cur, action.optionId];
      else return state;
      return withAnswer(state, q.id, { choiceIds, skipped: false });
    }
    case "speech":
      return q ? withAnswer(state, q.id, { speech: String(action.text ?? ""), skipped: false }) : state;
    case "typed":
      return q ? withAnswer(state, q.id, { typed: String(action.text ?? ""), skipped: false }) : state;
    case "skip":
      // Bỏ qua: xoá trả lời của câu này (không tự sang câu kế, giao diện gọi "next" sau)
      return q ? withAnswer(state, q.id, { choiceIds: [], speech: "", typed: "", skipped: true }) : state;
    case "next": {
      const last = visible(state).length - 1;
      if (state.index >= last) return { ...state, index: clampIndex(state, state.index), finished: true };
      return { ...state, index: clampIndex(state, state.index + 1) };
    }
    case "prev":
      return { ...state, index: clampIndex(state, state.index - 1), finished: false };
    case "finish":
      return { ...state, finished: true };
    case "edit": {
      const target = state.questions.find((x) => x.id === action.questionId);
      if (!target) return state;
      const p = action.patch ?? {};
      const change = { edited: true };
      if (Array.isArray(p.choiceIds))
        change.choiceIds = p.choiceIds.filter((id) => target.options?.some((o) => o.id === id));
      if (typeof p.speech === "string") change.speech = p.speech;
      if (typeof p.typed === "string") change.typed = p.typed;
      // Sửa nội dung thì không còn là "bỏ qua", trừ khi patch nói rõ
      change.skipped = typeof p.skipped === "boolean" ? p.skipped : false;
      return withAnswer(state, target.id, change);
    }
    case "reset":
      return createInitialState(state.questions);
    default:
      return state;
  }
}

function wayOf(a) {
  if (a.skipped) return "bo-qua";
  if (a.choiceIds.length > 0) return "chon";
  if (a.typed.trim()) return "go";
  if (a.speech.trim()) return "noi";
  return "chua-tra-loi";
}

// Danh sách kết quả theo thứ tự câu đang hiện; câu bị ẩn không được tính
export function buildAnswerList(state) {
  return visible(state).map((q) => {
    const a = state.answers[q.id] ?? emptyAnswer();
    return {
      questionId: q.id,
      text: q.text,
      kind: q.kind,
      choiceIds: [...a.choiceIds],
      choiceLabels: a.choiceIds.map((id) => q.options?.find((o) => o.id === id)?.label ?? id),
      speech: a.speech,
      typed: a.typed,
      way: wayOf(a),
      edited: a.edited,
    };
  });
}
