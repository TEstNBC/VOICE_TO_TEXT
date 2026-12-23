// Hàm thuần phía client cho chuỗi agent: chọn gửi FormData (kèm ảnh để đối chiếu) hay JSON như cũ,
// và lọc compareWarnings của A2/A3 từ phản hồi server.

const AGENT_CHAIN_ENDPOINT = "/api/agent-runs";
const COMPARE_AGENT_IDS = ["A2", "A3"];
const MAX_WARNINGS = 20;
const MAX_WARNING_LENGTH = 200;

// Trả { headers?, body } cho fetch. Ảnh nào bác sĩ CHƯA xác nhận che thông tin thì không được gửi đi.
export function buildMergeRequest({ endpoint, payload, images }) {
  const handwritingFile =
    images?.handwritingRedacted === true ? (images.handwritingFile ?? null) : null;
  const labFile = images?.labRedacted === true ? (images.labFile ?? null) : null;

  if (endpoint !== AGENT_CHAIN_ENDPOINT || (!handwritingFile && !labFile)) {
    return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) };
  }

  const formData = new FormData();
  formData.append("payload", JSON.stringify(payload));
  if (handwritingFile) formData.append("handwritingImage", handwritingFile);
  if (labFile) formData.append("labFile", labFile);
  formData.append("redactedConfirmed", "true");
  // Số tệp phiếu xét nghiệm của ca, để server biết bản duyệt có gộp nhiều tệp hay không
  formData.append("labFileCount", String(images.labFileCount ?? 0));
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

// Gắn cảnh báo đã lọc vào bước A2/A3 của agentRun đã qua danh sách trắng (safeRun)
export function withCompareWarnings(safeRun, rawRun) {
  if (!safeRun) return safeRun;
  const steps = safeRun.steps.map((step) => {
    const compareWarnings = getCompareWarnings(rawRun, step.agentId);
    return compareWarnings.length > 0 ? { ...step, compareWarnings } : step;
  });
  return { status: safeRun.status, degraded: safeRun.degraded, steps };
}
