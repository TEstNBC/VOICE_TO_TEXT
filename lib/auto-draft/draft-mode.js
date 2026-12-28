// Chế độ xem bản nháp bác sĩ đã chọn chỉ có hiệu lực cho đúng ca đó; sang ca khác thì về "auto".

// saved = { caseId, mode } lưu ở MergePanel; trả về chế độ dùng cho ca đang mở
export function modeForCase(saved, caseId) {
  return saved && saved.caseId === caseId ? saved.mode : "auto";
}
