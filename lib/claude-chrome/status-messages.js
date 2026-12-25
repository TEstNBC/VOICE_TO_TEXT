// Câu báo trạng thái sau khi nhận kết quả ở Khu vực cho Claude (hàm thuần).

// Tạo thông báo trạng thái tiếng Việt rõ ràng sau khi nhận kết quả xét nghiệm hoặc triệu chứng
export function formatLabStatus(count, skipped) {
  if (skipped > 0) {
    return `Nhận ${count} chỉ số, bỏ ${skipped} dòng thiếu tên hoặc giá trị. Hãy đối chiếu phiếu gốc.`;
  }
  return `Nhận ${count} chỉ số. Hãy đối chiếu phiếu gốc.`;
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
