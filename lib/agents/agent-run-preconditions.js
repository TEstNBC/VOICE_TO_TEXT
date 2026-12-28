// Kiểm tra điều kiện trước khi chạy chuỗi agent (nguồn được hỗ trợ, cấu hình Live) — tách từ agent-run-service.js.
// Trả { status, body } khi lỗi, hoặc null nếu hợp lệ. Không import lib/db, không chạm nội dung khám.

// Bước 3: Chặn các nguồn chưa hỗ trợ ở giai đoạn 1 của chuỗi agent
export function checkChainPayloadSupport(payloadCheck) {
  if (Array.isArray(payloadCheck.keptSymptoms)) {
    return { status: 400, body: { error: "Chuỗi agent thử nghiệm chưa hỗ trợ triệu chứng đã chọn. Hãy dùng nút Gộp thường." } };
  }
  if (payloadCheck.doctorNote.trim()) {
    return {
      status: 400,
      body: { error: "Chuỗi agent thử nghiệm chưa hỗ trợ ghi chú bác sĩ. Hãy dùng nút Gộp thường." },
    };
  }
  if (!payloadCheck.speechText.trim() && !payloadCheck.handwritingText.trim()) {
    return { status: 400, body: { error: "Chuỗi agent cần có lời trao đổi hoặc ghi chú viết tay." } };
  }
  return null;
}

// Bước 4: Nếu không bật chế độ giả thì chuỗi agent chỉ chạy Live và cần có khóa Claude
export function checkLiveConfig(safeEnv, isMock) {
  if (isMock) return null;
  const isDemoMode = String(safeEnv.DEMO_MODE ?? "").trim().toLowerCase() === "true";
  if (isDemoMode) {
    return { status: 400, body: { error: "Chuỗi agent chỉ chạy ở chế độ Live (DEMO_MODE=false)." } };
  }
  if (!String(safeEnv.ANTHROPIC_API_KEY ?? "").trim()) {
    return { status: 503, body: { error: "Chưa cấu hình khóa dịch vụ cho chuỗi agent." } };
  }
  return null;
}

// Bước 8: ghi metadata vận hành; lỗi ghi bị nuốt để vẫn trả kết quả cho bác sĩ
export async function safeRecordRun(recordRun, payload) {
  try {
    await recordRun(payload);
  } catch {
    // Bỏ qua mọi lỗi ghi metadata để vẫn trả kết quả cho bác sĩ
  }
}
