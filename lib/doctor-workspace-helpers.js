// Các hàm thuần hỗ trợ màn hình làm việc bác sĩ (tạo nháp rỗng, định dạng dung lượng/giờ, nhãn trạng thái).
// Không phụ thuộc React hay DOM để có thể kiểm thử trực tiếp bằng node --test.

// Tạo dữ liệu bản nháp rỗng mặc định cho một ca khám mới trong phiên làm việc
export function createEmptyCaseDraft() {
  return {
    speechText: "",
    symptoms: null,
    handwritingFileName: "",
    handwritingStatus: "Chưa có ảnh",
    handwritingText: "",
    labFileName: "",
    labStatus: "Không bắt buộc",
    labItems: [],
    labNote: "",
    doctorNote: "",
    mergedDraft: "",
    draftStatus: "empty",
    savedAt: "",
    workflowStatus: "empty",
    approvalConfirmed: false,
    approvedAt: "",
    approvedBy: "",
    exportedAt: "",
  };
}

// Chuyển kích thước tệp từ byte sang chuỗi KB hoặc MB gọn gàng để hiển thị
export function formatFileSize(bytes) {
  if (typeof bytes !== "number" || Number.isNaN(bytes) || bytes < 0) {
    return "0 KB";
  }
  if (bytes >= 1048576) {
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// Nhãn trung tính cho tệp đã chọn: "Tệp N · dung lượng" (N đếm từ 1).
// Cố ý KHÔNG dùng tên tệp gốc vì tên tệp có thể chứa họ tên bệnh nhân.
export function formatNeutralFileLabel(position, bytes) {
  const n = Number.isInteger(position) && position > 0 ? position : 1;
  return `Tệp ${n} · ${formatFileSize(bytes)}`;
}

// Định dạng thời điểm thành chuỗi HH:MM (mặc định dùng giờ hiện tại của máy)
export function formatCurrentTimeHHMM(date = new Date()) {
  const now =
    date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

// Rút gọn mã ca (ví dụ "CA-001" -> "001") để hiển thị trong vòng tròn đại diện
export function getShortCaseCode(caseId) {
  if (typeof caseId !== "string") {
    return "CA";
  }
  const suffix = caseId.replace(/^CA-/, "").trim();
  return suffix || caseId;
}

// Trả về class màu badge theo cờ mức độ chỉ số xét nghiệm (cao/thấp màu cảnh báo, bình thường màu xanh, unknown màu xám)
export function getLabFlagBadgeClass(flag) {
  if (flag === "high" || flag === "low") {
    return "border border-alert-line bg-alert-soft text-alert-ink";
  }
  if (flag === "normal") {
    return "bg-ok-soft text-ok-ink";
  }
  return "border border-line bg-page text-muted";
}

// Trả về class màu chữ cho trạng thái góc phải của thẻ nguồn theo ngữ cảnh:
// xám = chưa có dữ liệu/đã dừng, cam = đang xử lý/chờ bác sĩ xác nhận, xanh = đã có dữ liệu.
// Lưu ý: chuỗi không khớp nhóm nào mặc định ra XANH, nên khi thêm trạng thái mới (ví dụ "Lỗi...", "Hủy...")
// phải thêm vào nhóm xám hoặc cam ở đây và thêm một ca vào test.
export function getSourceStatusToneClass(statusText) {
  const text = typeof statusText === "string" ? statusText.trim() : "";
  if (!text || /^(Chưa|Không|Sẵn sàng|Đã dừng)/.test(text)) {
    return "text-muted";
  }
  if (/^(Chờ|Đang|Đã chọn)/.test(text)) {
    return "text-alert-ink";
  }
  return "text-ok";
}

// Trả về nhãn và class màu cho badge trạng thái của bản nháp tổng hợp trong phiên
export function getDraftStatusMeta(draftStatus, savedAt) {
  if (draftStatus === "saved") {
    return {
      label: savedAt
        ? `Đã lưu nháp trong phiên · ${savedAt}`
        : "Đã lưu nháp trong phiên",
      className: "bg-ok-soft text-ok-ink",
    };
  }
  if (draftStatus === "submitted") {
    return {
      label: "Chờ duyệt (trong phiên)",
      className: "border border-alert-line bg-alert-soft text-alert-ink",
    };
  }
  if (draftStatus === "editing") {
    return {
      label: "Đang chỉnh sửa",
      className: "border border-brand-soft-line bg-brand-soft text-brand-ink",
    };
  }
  return {
    label: "Chưa có bản nháp",
    className: "border border-line bg-page text-muted",
  };
}
