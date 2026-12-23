// Hàm thuần chuyển đổi metadata agentRun sang dữ liệu hiển thị tiếng Việt cho từng bước A1..A5.
// Không ném lỗi khi dữ liệu đầu vào thiếu, sai kiểu hoặc chứa giá trị lạ; luôn trả đủ 5 bước theo đúng thứ tự.

const ORDERED_AGENTS = [
  { id: "A1", label: "Làm sạch lời khám" },
  { id: "A2", label: "Đọc phiếu xét nghiệm" },
  { id: "A3", label: "Đọc chữ viết tay" },
  { id: "A4", label: "Gộp bản nháp" },
  { id: "A5", label: "Soát an toàn" },
];

const STATUS_MAP = {
  ok: { statusLabel: "Xong", tone: "ok" },
  failed: { statusLabel: "Lỗi", tone: "alert" },
  error: { statusLabel: "Lỗi", tone: "alert" },
  blocked: { statusLabel: "Bị chặn", tone: "alert" },
  timeout: { statusLabel: "Quá giờ", tone: "alert" },
  skipped: { statusLabel: "Bỏ qua", tone: "muted" },
};

// Bảng duy nhất được phép hiển thị lý do chặn; mã lạ hoặc chuỗi từ model không bao giờ được hiện ra
const ISSUE_REASONS = {
  PII_FOUND: "Có thông tin định danh (tên, số điện thoại...)",
  RX_OR_DIAGNOSIS: "Có chẩn đoán hoặc kê đơn",
  UNSOURCED_CLAIM: "Có ý không có trong nguồn",
};
const UNKNOWN_REASON = "Không soát được, hãy thử lại";

// Đổi danh sách mã A5 sang câu tiếng Việt cố định, bỏ trùng; luôn có ít nhất 1 lý do
export function describeIssueCodes(issueCodes) {
  const codes = Array.isArray(issueCodes) ? issueCodes : [];
  const reasons = [];
  for (const code of codes) {
    const text =
      typeof code === "string" && Object.hasOwn(ISSUE_REASONS, code)
        ? ISSUE_REASONS[code]
        : UNKNOWN_REASON;
    if (!reasons.includes(text)) reasons.push(text);
  }
  return reasons.length > 0 ? reasons : [UNKNOWN_REASON];
}

const DEGRADED_SUMMARY = "Một số nguồn không được xử lý; hãy kiểm tra kỹ bản nháp.";

// Đổi mili-giây sang số giây làm tròn 1 chữ số thập phân; trả null nếu bước bị bỏ qua hoặc không hợp lệ
function toDisplaySeconds(durationMs, isSkipped) {
  if (isSkipped) return null;
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0) {
    return null;
  }
  return Math.round(durationMs / 100) / 10;
}

// Chuyển agentRun từ API sang cấu trúc { steps, degraded, summary } an toàn cho giao diện
export function describeAgentRun(agentRun) {
  const safeRun = agentRun && typeof agentRun === "object" ? agentRun : null;
  const rawSteps = Array.isArray(safeRun?.steps) ? safeRun.steps : [];

  // Lập bản đồ bước theo agentId để tra cứu theo đúng thứ tự cố định A1..A5
  const stepById = new Map();
  for (const item of rawSteps) {
    if (!item || typeof item !== "object") continue;
    const id = typeof item.agentId === "string" ? item.agentId.trim().toUpperCase() : "";
    if (id && !stepById.has(id)) {
      stepById.set(id, item);
    }
  }

  const steps = ORDERED_AGENTS.map(({ id, label }) => {
    const raw = stepById.get(id);
    const rawStatus = typeof raw?.status === "string" ? raw.status.trim().toLowerCase() : "skipped";
    const mapped = STATUS_MAP[rawStatus] ?? STATUS_MAP.skipped;
    const isSkipped = !raw || mapped === STATUS_MAP.skipped;
    const attempts =
      typeof raw?.attempts === "number" && Number.isFinite(raw.attempts) ? raw.attempts : 0;

    return {
      id,
      label,
      statusLabel: mapped.statusLabel,
      tone: mapped.tone,
      seconds: toDisplaySeconds(raw?.durationMs, isSkipped),
      retried: attempts > 1,
      // Chỉ bước A5 bị chặn mới có trường reasons (giữ nguyên hình dạng cũ cho các bước khác)
      ...(id === "A5" && rawStatus === "blocked"
        ? { reasons: describeIssueCodes(safeRun?.issueCodes) }
        : {}),
    };
  });

  const degraded = Boolean(safeRun?.degraded);
  return {
    steps,
    degraded,
    summary: degraded ? DEGRADED_SUMMARY : "",
  };
}
