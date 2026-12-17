// Hằng số dùng chung cho khu quản trị (/admin): giới hạn body, danh sách vai trò và ma trận quyền GĐ1.
// Ma trận quyền ở đây phản ánh chính xác hành vi thực thi fail-closed của canViewCase và canAccessAdmin.

export const ADMIN_MAX_BODY_BYTES = 16 * 1024;

export const ADMIN_ALLOWED_ROLES = Object.freeze(["doctor", "admin"]);

export const ADMIN_ROLE_LABELS = Object.freeze({
  doctor: "Bác sĩ",
  admin: "Quản trị viên",
});

// Tạo một dòng quyền đã đóng băng để tránh thay đổi ngoài ý muốn ở runtime
function freezeMatrixRow(row) {
  return Object.freeze({
    ...row,
    doctor: Object.freeze({ ...row.doctor }),
    admin: Object.freeze({ ...row.admin }),
  });
}

// Ma trận 6 nhóm chức năng cốt lõi khớp tuyệt đối với canViewCase và canAccessAdmin
export const ADMIN_PERMISSION_MATRIX = Object.freeze([
  freezeMatrixRow({
    id: "assigned_cases",
    label: "Hồ sơ ca khám được phân công",
    doctor: { view: true, edit: true, approve: true },
    admin: { view: false, edit: false, approve: false },
    note: "Bác sĩ chỉ xem ca của mình; Quản trị viên không xem ca khám",
  }),
  freezeMatrixRow({
    id: "other_cases",
    label: "Hồ sơ ca khám của bác sĩ khác",
    doctor: { view: false, edit: false, approve: false },
    admin: { view: false, edit: false, approve: false },
    note: "Chặn chéo 403 qua hàm canViewCase",
  }),
  freezeMatrixRow({
    id: "sources_ocr_voice",
    label: "Ghi âm Soniox & OCR chữ viết / phiếu XN",
    doctor: { view: true, edit: true, approve: false },
    admin: { view: false, edit: false, approve: false },
    note: "Chỉ bác sĩ phụ trách ca được trích xuất nguồn",
  }),
  freezeMatrixRow({
    id: "sign_export_word",
    label: "Duyệt ký xác nhận & Xuất Word (.docx)",
    doctor: { view: true, edit: false, approve: true },
    admin: { view: false, edit: false, approve: false },
    note: "Chỉ xuất file trên RAM sau khi bác sĩ ký duyệt",
  }),
  freezeMatrixRow({
    id: "admin_accounts",
    label: "Quản trị tài khoản & phân quyền (/admin)",
    doctor: { view: false, edit: false, approve: false },
    admin: { view: true, edit: true, approve: true },
    note: "Chặn 403 bác sĩ qua hàm canAccessAdmin",
  }),
  freezeMatrixRow({
    id: "admin_access_logs",
    label: "Nhật ký truy cập & phiên đăng nhập",
    doctor: { view: false, edit: false, approve: false },
    admin: { view: true, edit: false, approve: false },
    note: "Chỉ đọc siêu dữ liệu phiên, không lưu nội dung khám",
  }),
]);
