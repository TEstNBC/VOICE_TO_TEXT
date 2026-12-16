// Nghiệp vụ lấy danh sách và chi tiết ca khám ở server, bắt buộc lọc quyền qua hàm dùng chung canViewCase.
// Giai đoạn 1 đọc từ SAMPLE_CASES; việc sau sẽ thay bằng truy vấn PostgreSQL + Drizzle ORM.

import { canViewCase } from "./permissions.js";
import { SAMPLE_CASES } from "./sample-cases.js";

// Kiểm tra đối tượng user có id hợp lệ (đã đăng nhập) trước khi xử lý dữ liệu ca khám
function isAuthenticatedUser(user) {
  return (
    Boolean(user) &&
    typeof user === "object" &&
    typeof user.id === "string" &&
    user.id.trim() !== ""
  );
}

// Liệt kê danh sách ca khám người dùng hiện tại được phép xem (chỉ lọc qua canViewCase)
export function listCasesForUser(user) {
  if (!isAuthenticatedUser(user)) {
    return {
      status: 401,
      body: { error: "Chưa đăng nhập." },
    };
  }

  const cases = SAMPLE_CASES.filter((item) => canViewCase(user, item));
  return {
    status: 200,
    body: { cases },
  };
}

// Lấy chi tiết một ca khám theo mã ca, kiểm tra quyền duy nhất qua canViewCase
export function getCaseForUser(user, id) {
  if (!isAuthenticatedUser(user)) {
    return {
      status: 401,
      body: { error: "Chưa đăng nhập." },
    };
  }

  const found = SAMPLE_CASES.find((item) => item.id === id);
  if (!found) {
    return {
      status: 404,
      body: { error: "Không tìm thấy ca khám." },
    };
  }

  if (!canViewCase(user, found)) {
    return {
      status: 403,
      body: { error: "Bạn không có quyền xem ca khám này." },
    };
  }

  return {
    status: 200,
    body: { case: found },
  };
}
