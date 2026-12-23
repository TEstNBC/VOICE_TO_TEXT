// Đọc lại ảnh viết tay / phiếu xét nghiệm CHỈ để đối chiếu, chạy song song ngoài chuỗi agent
// nên không ăn vào ngân sách thời gian của chuỗi. Không ghi đè bản đã duyệt, không lưu ảnh, không log nội dung.

import { readLabSheet } from "../labs/lab-service.js";
import { recognizeHandwriting } from "../ocr/ocr-service.js";
import { compareHandwriting, compareLabItems } from "./reread-compare.js";

// Tổng thời gian tối đa của việc đối chiếu, tính từ lúc bắt đầu
export const COMPARE_TIMEOUT_MS = 27000;
const TIMED_OUT = "Đọc lại ảnh quá thời gian, chưa đối chiếu được.";
const HANDWRITING_FAILED = "Không đọc lại được ảnh viết tay để đối chiếu.";
const LAB_FAILED = "Không đọc lại được phiếu xét nghiệm để đối chiếu.";
const NO_FIRST_FILE = "Chưa đối chiếu được: văn bản duyệt không có phần của tệp 1.";

// Tiêu đề do joinOcrTexts thêm khi ca có nhiều tệp
const FILE_HEADER_RE = /^[ \t]*=== Tệp (\d+) ===[ \t]*$/gm;

// Server chỉ nhận ảnh của Tệp 1 nên chỉ so với phần văn bản của Tệp 1; không có tiêu đề thì dùng nguyên văn.
// Có tiêu đề nhưng thiếu "Tệp 1" (tệp đầu đọc lỗi) thì trả null để báo cho bác sĩ.
export function firstFileText(text) {
  const value = typeof text === "string" ? text.normalize("NFC") : "";
  const headers = [...value.matchAll(FILE_HEADER_RE)];
  if (headers.length === 0) return value;
  const index = headers.findIndex((header) => header[1] === "1");
  if (index < 0) return null;
  const header = headers[index];
  return value.slice(header.index + header[0].length, headers[index + 1]?.index).trim();
}

// Một lượt đọc + so sánh; mọi lỗi hoặc quá hạn chỉ thành một cảnh báo, không bao giờ ném ra ngoài
async function rereadOne({ read, compare, failedMessage, fetchImpl, signal, timeoutMs }) {
  const deadline = new AbortController();
  let timedOut = false;
  let onAbort;
  const stopped = new Promise((_, reject) => {
    onAbort = () => reject(new Error("COMPARE_STOPPED"));
  });
  const stopSignal = AbortSignal.any([signal, deadline.signal].filter(Boolean));
  stopSignal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    deadline.abort();
  }, timeoutMs);
  // Hủy luôn request tới nhà cung cấp khi quá hạn hoặc không còn cần kết quả
  const boundedFetch = (url, init = {}) =>
    fetchImpl(url, { ...init, signal: AbortSignal.any([init.signal, stopSignal].filter(Boolean)) });

  try {
    const result = await Promise.race([read(boundedFetch), stopped]);
    if (result?.status !== 200) return [timedOut ? TIMED_OUT : failedMessage];
    return compare(result.body)
      .slice(0, 20)
      .map((item) => String(item).slice(0, 200));
  } catch {
    return [timedOut ? TIMED_OUT : failedMessage];
  } finally {
    clearTimeout(timer);
    stopSignal.removeEventListener("abort", onAbort);
  }
}

// Bắt đầu đối chiếu ngay, trả promise của { A2?: [...], A3?: [...] }; promise này không bao giờ reject.
// Không có ảnh hoặc không có gì để so thì không gọi model và không có khóa tương ứng.
export async function startRereadCompare({
  payload,
  files,
  user,
  caseId,
  env,
  fetchImpl,
  signal,
  timeoutMs = COMPARE_TIMEOUT_MS,
} = {}) {
  const labItems = Array.isArray(payload?.computedLabs) ? payload.computedLabs : [];
  const approvedText = firstFileText(payload?.handwritingText);
  const readArgs = (file, boundedFetch) => ({
    user,
    caseId,
    file,
    redactedConfirmed: files.redactedConfirmed,
    env,
    fetchImpl: boundedFetch,
  });

  const jobs = [];
  if (files?.labFile && labItems.length > 0) {
    jobs.push(["A2", {
      failedMessage: LAB_FAILED,
      read: (boundedFetch) => readLabSheet(readArgs(files.labFile, boundedFetch)),
      compare: (body) => compareLabItems(labItems, body.items),
    }]);
  }
  if (files?.handwritingImage && approvedText?.trim()) {
    jobs.push(["A3", {
      failedMessage: HANDWRITING_FAILED,
      read: (boundedFetch) => recognizeHandwriting(readArgs(files.handwritingImage, boundedFetch)),
      compare: (body) => compareHandwriting(approvedText, body.text),
    }]);
  }

  const entries = await Promise.all(
    jobs.map(async ([agentId, job]) => [
      agentId,
      await rereadOne({ ...job, fetchImpl, signal, timeoutMs }),
    ])
  );
  // Không có phần Tệp 1 thì không gọi model, nhưng phải nói rõ là chưa đối chiếu
  if (files?.handwritingImage && approvedText === null) entries.push(["A3", [NO_FIRST_FILE]]);
  return Object.fromEntries(entries);
}
