// Câu báo trạng thái sau khi nhận kết quả ở Khu vực cho Claude (hàm thuần).

// Tạo thông báo trạng thái tiếng Việt rõ ràng sau khi nhận kết quả xét nghiệm hoặc triệu chứng
export function formatLabStatus(count, skipped) {
  if (skipped > 0) {
    return `Nhận ${count} chỉ số, bỏ ${skipped} dòng thiếu tên hoặc giá trị. Hãy đối chiếu phiếu gốc.`;
  }
  return `Nhận ${count} chỉ số. Hãy đối chiếu phiếu gốc.`;
}

export function formatHandwritingStatus(isTooLong) {
  return isTooLong
    ? "Đã nhận kết quả chữ viết tay, nhưng văn bản dài hơn giới hạn gộp hồ sơ nên phần cuối sẽ bị cắt khi gộp hoặc xuất Word; hãy rút bớt ở mục 2."
    : "Đã nhận kết quả chữ viết tay. Hãy đối chiếu với ảnh gốc ở mục 2.";
}

// Câu hỏi bác sĩ trước khi ghi: thiếu dòng mã ca và/hoặc mục đích đã có dữ liệu. Không có gì cần hỏi thì trả ""
export function buildConfirmMessage({ caseId, hasCaseCode, hasExisting }) {
  const parts = [];
  if (!hasCaseCode) parts.push(`Kết quả không ghi mã ca. Hãy chắc chắn đây là kết quả của ca ${caseId}.`);
  if (hasExisting) parts.push("Mục này đã có dữ liệu. Bạn muốn thay thế bằng kết quả mới hay giữ cái cũ?");
  return parts.join(" ");
}

export function formatSymptomStatus(nextSymptoms, skipped) {
  if (!nextSymptoms) {
    return skipped > 0
      ? `Không tìm thấy triệu chứng nào (bỏ ${skipped} dòng không khớp lời trao đổi).`
      : "Không tìm thấy triệu chứng nào";
  }
  const count = nextSymptoms.items.length;
  return skipped > 0
    ? `Nhận ${count} triệu chứng, bỏ ${skipped} dòng không khớp lời trao đổi. Hãy kiểm tra ở mục 1.`
    : `Nhận ${count} triệu chứng. Hãy kiểm tra danh sách ở mục 1.`;
}
