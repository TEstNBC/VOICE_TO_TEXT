// Nguồn kiểm tra quyền xem ca khám duy nhất dùng chung cho trang server và API (có unit test riêng).
// Áp dụng nguyên tắc fail-closed (mặc định từ chối): chỉ bác sĩ mới xem được đúng ca của mình, admin không xem ca khám.
export function canViewCase(user, caseRecord) {
  if (!user || typeof user !== "object") {
    return false;
  }

  if (typeof user.id !== "string" || user.id.trim() === "") {
    return false;
  }

  if (!caseRecord || typeof caseRecord !== "object") {
    return false;
  }

  if (
    typeof caseRecord.doctorId !== "string" ||
    caseRecord.doctorId.trim() === ""
  ) {
    return false;
  }

  // Tài khoản quản trị chỉ quản trị tài khoản, không xem nội dung ca khám
  if (user.role === "admin") {
    return false;
  }

  // Chỉ bác sĩ mới được xem, và chỉ xem đúng ca thuộc về mình
  if (user.role === "doctor") {
    return caseRecord.doctorId === user.id;
  }

  return false;
}

// Kiểm tra quyền truy cập khu quản trị (/admin) theo nguyên tắc fail-closed:
// chỉ cho phép tài khoản có id chuỗi hợp lệ và vai trò đúng bằng "admin".
export function canAccessAdmin(user) {
  if (!user || typeof user !== "object" || Array.isArray(user)) {
    return false;
  }

  if (typeof user.id !== "string" || user.id.trim() === "") {
    return false;
  }

  return user.role === "admin";
}
