// Hàm thuần phía client cho chuỗi agent: chọn gửi FormData (kèm ảnh để đối chiếu) hay JSON như cũ,
// và lọc các trường bổ sung từ phản hồi server (compareWarnings của A2/A3, issueCodes của A5).

const AGENT_CHAIN_ENDPOINT = "/api/agent-runs";
const COMPARE_AGENT_IDS = ["A2", "A3"];
const MAX_WARNINGS = 20;
const MAX_WARNING_LENGTH = 200;
const ISSUE_CODE_RE = /^[A-Za-z0-9_.-]{1,60}$/;
const MAX_ISSUE_CODES = 10;
const UNREAD_FILE_WARNING = "Chưa đối chiếu ảnh: tệp đang chọn không khớp lần đọc gần nhất, hãy bấm đọc lại.";

// Trả { headers?, body } cho fetch. Ảnh nào bác sĩ CHƯA xác nhận che thông tin thì không được gửi đi.
export function buildMergeRequest({ endpoint, payload, images }) {
  // Nguồn chữ/chỉ số đang trống thì không có gì để đối chiếu, khỏi gửi ảnh đi
  const hasText = Boolean(String(payload?.handwritingText ?? "").trim());
  const hasLabItems = Array.isArray(payload?.labItems) && payload.labItems.length > 0;
  const handwritingFile =
    hasText && images?.handwritingRedacted === true ? (images.handwritingFile ?? null) : null;
  const labFile = hasLabItems && images?.labRedacted === true ? (images.labFile ?? null) : null;

  if (endpoint !== AGENT_CHAIN_ENDPOINT || (!handwritingFile && !labFile)) {
    return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };
  }

  const formData = new FormData();
  formData.append("payload", JSON.stringify(payload));
  if (handwritingFile) formData.append("handwritingImage", handwritingFile);
  if (labFile) formData.append("labFile", labFile);
  formData.append("redactedConfirmed", "true");
  // Không đặt Content-Type để trình duyệt tự gắn boundary
  return { body: formData };
}

// Chỉ giữ chuỗi không rỗng, tối đa 200 ký tự mỗi mục và 20 mục
export function sanitizeCompareWarnings(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => typeof item === "string" && item.trim())
    .slice(0, MAX_WARNINGS)
    .map((item) => item.slice(0, MAX_WARNING_LENGTH));
}

// Lấy cảnh báo của một bước A2/A3 (server chỉ đặt trên step)
export function getCompareWarnings(agentRun, agentId) {
  if (!COMPARE_AGENT_IDS.includes(agentId)) return [];
  const steps = Array.isArray(agentRun?.steps) ? agentRun.steps : [];
  return sanitizeCompareWarnings(steps.find((step) => step?.agentId === agentId)?.compareWarnings);
}

// Gắn các trường bổ sung đã lọc vào agentRun đã qua danh sách trắng (safeRun):
// cảnh báo đối chiếu của A2/A3 và mã lý do khi A5 chặn
export function withExtraRunFields(safeRun, rawRun, localWarnings = {}) {
  if (!safeRun) return safeRun;
  const steps = safeRun.steps.map((step) => {
    const compareWarnings = sanitizeCompareWarnings([
      ...(localWarnings[step.agentId] ?? []),
      ...getCompareWarnings(rawRun, step.agentId),
    ]);
    return compareWarnings.length > 0 ? { ...step, compareWarnings } : step;
  });
  const run = { status: safeRun.status, degraded: safeRun.degraded, steps };

  // Chỉ giữ mã dạng định danh ngắn khi chuỗi bị chặn, không bao giờ giữ chuỗi tự do
  if (safeRun.status === "blocked" && Array.isArray(rawRun?.issueCodes)) {
    const issueCodes = rawRun.issueCodes
      .filter((code) => typeof code === "string" && ISSUE_CODE_RE.test(code))
      .slice(0, MAX_ISSUE_CODES);
    if (issueCodes.length > 0) run.issueCodes = issueCodes;
  }
  return run;
}

// Cảnh báo phía trình duyệt: có nguồn để so nhưng ảnh không được gửi vì tệp đang chọn chưa đọc
export function buildUnreadFileWarnings({ payload, images }) {
  const warnings = {};
  if (images?.labUnread && payload?.labItems?.length > 0) warnings.A2 = [UNREAD_FILE_WARNING];
  if (images?.handwritingUnread && String(payload?.handwritingText ?? "").trim()) warnings.A3 = [UNREAD_FILE_WARNING];
  return warnings;
}

// Chỉ trả tệp đang chọn nếu nó chính là tệp đã đọc thành công gần nhất (so đúng đối tượng File);
// chọn tệp mới mà chưa bấm đọc thì trả null để không so ảnh mới với chỉ số của tệp cũ
export function onlyIfReadFile(currentFile, readFile) {
  return currentFile && readFile === currentFile ? currentFile : null;
}
