// Hàm giao tiếp với /api/nguon-tam ở phía trình duyệt: tải danh sách, xóa kho tạm của ca và gửi tuần tự nguồn ca khám.
// Ảnh ghi chú seq 0 luôn gửi SAU CÙNG để bộ gửi dở (F5, mất mạng) thiếu seq 0 và bị nhận ra; không dùng AbortController và tự xóa phần gửi dở khi lỗi hoặc dừng.

const TEMP_SOURCES_API_URL = "/api/nguon-tam";
const JSON_HEADERS = { "Content-Type": "application/json" };
const NETWORK_ERROR_MESSAGE = "Không kết nối được tới máy chủ.";
const DEFAULT_LOAD_ERROR = "Không tải được trạng thái bản lưu tạm.";
const DEFAULT_DELETE_ERROR = "Không xóa được bản lưu tạm lúc này.";
const DEFAULT_SAVE_ERROR = "Không lưu tạm được nguồn ca khám lúc này.";
const ZERO_WIDTH_RE = /[\u200B-\u200D\u2060\uFEFF]/g;

// Gọi fetchImpl và chuẩn hóa kết quả về { ok, status, data }; lỗi mạng luôn trả câu cố định
async function requestTempApi(url, options, fetchImpl, fallbackError) {
  try {
    const response = await fetchImpl(url, options);
    const raw = await response.json().catch(() => null);
    const data = raw && typeof raw === "object" ? raw : {};
    if (!response.ok) {
      const error = typeof data.error === "string" && data.error.trim() ? data.error : fallbackError;
      return { ok: false, status: response.status, data: { ...data, error } };
    }
    return { ok: true, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: NETWORK_ERROR_MESSAGE } };
  }
}

// Lấy danh sách metadata các nguồn tạm còn hạn của một ca khám
export async function fetchTempSources({ caseId, fetchImpl = fetch } = {}) {
  const url = `${TEMP_SOURCES_API_URL}?caseId=${encodeURIComponent(caseId ?? "")}`;
  const res = await requestTempApi(url, { method: "GET", cache: "no-store" }, fetchImpl, DEFAULT_LOAD_ERROR);
  if (!res.ok) return res;
  return {
    ok: true,
    status: res.status,
    data: { ...res.data, sources: Array.isArray(res.data.sources) ? res.data.sources : [] },
  };
}

// Xóa toàn bộ nguồn tạm của một ca khám trên máy chủ
export async function clearTempSources({ caseId, fetchImpl = fetch } = {}) {
  return requestTempApi(
    TEMP_SOURCES_API_URL,
    { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ caseId: String(caseId ?? "") }) },
    fetchImpl,
    DEFAULT_DELETE_ERROR
  );
}

// Xếp thứ tự gửi tuần tự: ảnh ghi chú từ seq lớn nhất về 1, phiếu XN, lời thoại, cuối cùng là ảnh seq 0
function buildUploadSteps({ files, labFile, text }) {
  const steps = [];
  const fileList = Array.isArray(files) ? [...files] : [];
  const pushNote = (seq) => steps.push({ kind: "ghi_chu", seq, fileCount: fileList.length, file: fileList[seq] });
  for (let seq = fileList.length - 1; seq >= 1; seq -= 1) pushNote(seq);
  if (labFile) {
    steps.push({ kind: "phieu_xn", seq: 0, fileCount: 1, file: labFile });
  }
  const rawText = typeof text === "string" ? text : "";
  if (rawText.replace(ZERO_WIDTH_RE, "").trim().length > 0) {
    steps.push({ kind: "loi_thoai", seq: 0, text: rawText });
  }
  if (fileList.length > 0) pushNote(0);
  return steps;
}

// Gửi một bước POST multipart (ảnh/PDF) hoặc PUT JSON (lời thoại)
async function sendOneStep({ caseId, step, fetchImpl }) {
  if (step.kind === "loi_thoai") {
    const res = await requestTempApi(
      TEMP_SOURCES_API_URL,
      { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ caseId: String(caseId ?? ""), text: step.text }) },
      fetchImpl,
      DEFAULT_SAVE_ERROR
    );
    return { ok: res.ok, status: res.status, error: res.ok ? "" : res.data.error };
  }

  const formData = new FormData();
  formData.append("caseId", String(caseId ?? ""));
  formData.append("kind", step.kind);
  formData.append("seq", String(step.seq));
  formData.append("fileCount", String(step.fileCount));
  formData.append("redactedConfirmed", "true");
  formData.append("file", step.file);

  const res = await requestTempApi(TEMP_SOURCES_API_URL, { method: "POST", body: formData }, fetchImpl, DEFAULT_SAVE_ERROR);
  return { ok: res.ok, status: res.status, error: res.ok ? "" : res.data.error };
}

// Dọn phần đã gửi dở trên máy chủ khi gặp lỗi hoặc khi bác sĩ bấm dừng giữa chừng
async function cleanupPartialUpload({ caseId, fetchImpl, stopped, error, status }) {
  const cleanup = await clearTempSources({ caseId, fetchImpl });
  return {
    ok: false,
    stopped,
    cleaned: cleanup.ok,
    error: error || (cleanup.ok ? "" : cleanup.data?.error || DEFAULT_DELETE_ERROR),
    status: status || (cleanup.ok ? 0 : cleanup.status),
  };
}

// Xóa bản cũ rồi gửi tuần tự từng nguồn của ca; kiểm tra shouldStop() trước và sau mỗi yêu cầu kể cả yêu cầu cuối
export async function sendCaseSources({
  caseId,
  files = [],
  labFile = null,
  text = "",
  shouldStop = () => false,
  onProgress,
  fetchImpl = fetch,
} = {}) {
  let stopped = false;
  const isStopped = () => {
    if (!stopped && shouldStop?.()) stopped = true;
    return stopped;
  };

  const steps = buildUploadSteps({ files, labFile, text });
  if (isStopped()) return { ok: false, stopped: true, cleaned: true, error: "", status: 0 };

  const initialDelete = await clearTempSources({ caseId, fetchImpl });
  if (!initialDelete.ok) {
    // Bác sĩ đã bấm "Dừng và xoá" mà lệnh xoá lỗi thì phải báo chưa dọn được, không nuốt lỗi
    const stoppedNow = isStopped();
    return {
      ok: false,
      stopped: stoppedNow,
      cleaned: !stoppedNow,
      error: initialDelete.data?.error || DEFAULT_SAVE_ERROR,
      status: initialDelete.status,
    };
  }
  if (isStopped()) return { ok: false, stopped: true, cleaned: true, error: "", status: 0 };

  for (let i = 0; i < steps.length; i += 1) {
    if (isStopped()) {
      if (i === 0) return { ok: false, stopped: true, cleaned: true, error: "", status: 0 };
      return cleanupPartialUpload({ caseId, fetchImpl, stopped: true, error: "", status: 0 });
    }

    const step = steps[i];
    onProgress?.({ current: i + 1, total: steps.length, kind: step.kind, seq: step.seq });
    const res = await sendOneStep({ caseId, step, fetchImpl });

    if (!res.ok) {
      return cleanupPartialUpload({ caseId, fetchImpl, stopped: isStopped(), error: res.error, status: res.status });
    }
    if (isStopped()) {
      return cleanupPartialUpload({ caseId, fetchImpl, stopped: true, error: "", status: 0 });
    }
  }

  return { ok: true, stopped: false, cleaned: true, error: "", status: 200 };
}
