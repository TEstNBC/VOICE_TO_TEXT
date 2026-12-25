// Chính sách cấp quyền connector Claude: hàm thuần, mặc định chặn mọi trường hợp không phải bác sĩ.

export function decideConnectorConsent(user) {
  if (!user || typeof user !== "object") {
    return { allow: false, reason: "no_session" };
  }

  if (typeof user.id !== "string" || !user.id.trim()) {
    return { allow: false, reason: "no_session" };
  }

  if (user.role === "doctor") {
    return { allow: true, reason: "doctor" };
  }

  return { allow: false, reason: "not_doctor" };
}
