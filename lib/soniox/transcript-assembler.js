// Bộ ghép văn bản thời gian thực cho luồng token từ Soniox (tách phần đã chốt và phần tạm thời).
// Hỗ trợ nối tiếp vào văn bản có sẵn, gắn nhãn người nói và chốt phần đang nói dở khi rớt kết nối.

// Kiểm tra token có phải rỗng hoặc thẻ điều khiển nội bộ của Soniox cần bỏ qua hay không
function isIgnoredToken(token) {
  if (!token || typeof token.text !== "string" || token.text.length === 0) {
    return true;
  }
  const trimmed = token.text.trim();
  return trimmed === "" || trimmed === "<end>" || trimmed === "<fin>";
}

// Chuẩn hóa mã người nói (số hoặc chuỗi) thành nhãn gọn, trả null nếu không có
function normalizeSpeaker(speaker) {
  if (speaker === undefined || speaker === null) {
    return null;
  }
  const normalized = String(speaker).trim();
  return normalized || null;
}

// Nối danh sách token vào chuỗi hiện có và tự chèn nhãn [Người nói X] khi đổi người nói
function appendTokensToBuffer(initialText, initialSpeaker, tokens) {
  let text = initialText;
  let speaker = initialSpeaker;

  for (const token of tokens) {
    if (isIgnoredToken(token)) {
      continue;
    }

    const nextSpeaker = normalizeSpeaker(token.speaker);
    if (nextSpeaker !== null && nextSpeaker !== speaker) {
      const prefix =
        text.length > 0
          ? `\n[Người nói ${nextSpeaker}]: `
          : `[Người nói ${nextSpeaker}]: `;
      text += prefix + token.text.trimStart();
      speaker = nextSpeaker;
    } else if (text.length === 0) {
      text += token.text.trimStart();
    } else {
      text += token.text;
    }
  }

  return { text, speaker };
}

// Ghép văn bản nền đã có sẵn với phần văn bản mới của phiên ghi hiện tại
function combineWithBase(baseText, sessionText) {
  const cleanBase = baseText.trimEnd();
  const cleanSession = sessionText.trim();

  if (cleanBase && cleanSession) {
    return `${cleanBase}\n${cleanSession}`;
  }
  if (cleanSession) {
    return cleanSession;
  }
  return baseText;
}

// Tạo bộ ghép văn bản cho một phiên ghi âm Soniox dựa trên văn bản ban đầu trong ô nhập
export function createTranscriptAssembler(initialBaseText = "") {
  const baseText = typeof initialBaseText === "string" ? initialBaseText : "";
  let finalText = "";
  let lastFinalSpeaker = null;
  let pendingTokens = [];

  // Trả về chuỗi tổng hợp gồm văn bản nền, phần đã chốt và phần tạm thời hiện tại
  function getText() {
    const preview =
      pendingTokens.length > 0
        ? appendTokensToBuffer(finalText, lastFinalSpeaker, pendingTokens).text
        : finalText;
    return combineWithBase(baseText, preview);
  }

  // Nhận một gói JSON từ Soniox WebSocket, cộng dồn token final và thay thế bộ đệm non-final
  function ingestResponse(payload) {
    if (!payload || !Array.isArray(payload.tokens)) {
      return getText();
    }

    const nextFinalTokens = [];
    const nextPendingTokens = [];

    for (const token of payload.tokens) {
      if (isIgnoredToken(token)) {
        continue;
      }
      if (token.is_final) {
        nextFinalTokens.push(token);
      } else {
        nextPendingTokens.push(token);
      }
    }

    if (
      payload.finished === true &&
      nextFinalTokens.length === 0 &&
      nextPendingTokens.length === 0
    ) {
      return flushPendingAsFinal();
    }

    if (nextFinalTokens.length > 0) {
      const updated = appendTokensToBuffer(
        finalText,
        lastFinalSpeaker,
        nextFinalTokens
      );
      finalText = updated.text;
      lastFinalSpeaker = updated.speaker;
    }

    pendingTokens = nextPendingTokens;
    return getText();
  }

  // Chốt toàn bộ token tạm thời đang có thành văn bản chính thức để không mất câu đang nói dở
  function flushPendingAsFinal() {
    if (pendingTokens.length > 0) {
      const updated = appendTokensToBuffer(
        finalText,
        lastFinalSpeaker,
        pendingTokens
      );
      finalText = updated.text;
      lastFinalSpeaker = updated.speaker;
      pendingTokens = [];
    }
    return getText();
  }

  return {
    ingestResponse,
    flushPendingAsFinal,
    getText,
  };
}
