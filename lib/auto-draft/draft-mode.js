// Chế độ xem bản nháp bác sĩ đã chọn chỉ có hiệu lực cho đúng ca đó; sang ca khác thì về "auto".

// saved = { caseId, mode } lưu ở MergePanel; trả về chế độ dùng cho ca đang mở
export function modeForCase(saved, caseId) {
  return saved && saved.caseId === caseId ? saved.mode : "auto";
}

// Trạng thái mới khi mã ca đổi: cùng ca giữ nguyên (trả đúng object cũ để React không vẽ lại),
// khác ca thì ghi đè bằng { caseId mới, "auto" } — nhờ vậy CA-001 → CA-002 → CA-001 không hiện lại chế độ cũ
export function nextModeState(saved, caseId) {
  return saved && saved.caseId === caseId ? saved : { caseId, mode: "auto" };
}
