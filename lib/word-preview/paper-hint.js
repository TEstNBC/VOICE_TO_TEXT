// Quyết định dòng hướng dẫn thanh công cụ và nút điền mẫu trên tờ Word theo trạng thái ca.

export function getPaperHint({ readOnly = false, hasBlocks = false, hasDraft = false, canFillSample = false } = {}) {
  const toolbarText = readOnly ? "Chỉ xem, đang khóa sửa" : hasBlocks ? "Bấm khung xanh để sửa" : "";
  return {
    toolbarText,
    showEmptyNote: !hasBlocks,
    // Chỉ gợi ý điền mẫu khi ca thật sự trống và người dùng đang có quyền sửa
    showFillButton: !readOnly && !hasBlocks && !hasDraft && Boolean(canFillSample),
  };
}
