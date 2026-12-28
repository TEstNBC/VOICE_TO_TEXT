// Lọc tham số đường dẫn trang chủ (/?ca=CA-001&tab=claude) theo mẫu mã ca và danh sách ca đã kiểm quyền.
// Bỏ qua âm thầm mọi tham số sai mẫu hoặc không thuộc quyền bác sĩ để không lộ sự tồn tại của ca khám.

const CASE_ID_PATTERN = /^CA-\d{3,6}$/;

function firstParamValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

// Tách và kiểm tra tham số { ca, tab } từ searchParams với danh sách ca bác sĩ được phép xem
export function pickInitialView(params, visibleCases = []) {
  const { ca, tab } = params ?? {};
  const rawCa = firstParamValue(ca);
  const rawTab = firstParamValue(tab);

  const isValidCase =
    typeof rawCa === "string" &&
    CASE_ID_PATTERN.test(rawCa) &&
    Array.isArray(visibleCases) &&
    visibleCases.some((item) => item?.id === rawCa);

  return {
    caseId: isValidCase ? rawCa : "",
    tab: rawTab === "claude" ? "claude" : "",
  };
}

// Chọn mã ca mở ban đầu trong danh sách ca của bác sĩ; không khớp thì mở ca đầu tiên như mặc định
export function pickInitialCaseId(cases = [], initialCaseId = "") {
  return initialCaseId && Array.isArray(cases) && cases.some((item) => item?.id === initialCaseId)
    ? initialCaseId
    : (cases[0]?.id ?? "");
}

// Xác định chế độ hiển thị nháp lúc mới mở trang: chỉ mở tab "claude" cho đúng ca ban đầu được chỉ định
export function pickInitialDraftMode({ caseId, initialCaseId = "", initialTab = "" } = {}) {
  return initialTab === "claude" && Boolean(initialCaseId) && caseId === initialCaseId
    ? "claude"
    : "auto";
}
