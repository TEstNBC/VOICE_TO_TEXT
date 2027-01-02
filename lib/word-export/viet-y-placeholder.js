// Nhận diện chữ giữ chỗ và dòng trống cho chế độ "final" (T126).
// Chỉ coi là chỗ trống khi khớp đúng trọn cụm do code sinh; ngoặc vuông chứa chữ khác là chữ thật, không được xóa.

// Đúng trọn các cụm trong ngoặc vuông do code sinh (không phân biệt hoa thường, cho phép thừa khoảng trắng)
export const EXACT_BRACKET_PLACEHOLDERS = [
  "trống",
  "chờ\\s+ghi\\s+âm",
  "chưa\\s+có",
  "chưa\\s+có\\s+trong\\s+nguồn",
  "chưa\\s+có\\s+dữ\\s+liệu",
  "chưa\\s+có\\s+thông\\s+tin",
  "chưa\\s+có\\s+ý\\s+tóm\\s+tắt\\s+từ\\s+ghi\\s+âm\\s*\\/\\s*viết\\s+tay",
  "BS\\s+điền",
  "BS\\s+điền\\s+khi\\s+thăm\\s+khám",
  "BS\\s+điền\\s+khi\\s+duyệt\\s*&\\s*xuất\\s+Word",
  "BS\\s+đánh\\s+dấu\\s+trên\\s+mẫu\\s+Word\\s*\\/\\s*chưa\\s+có\\s+dữ\\s+liệu\\s+Stick",
];

// Nguồn regex khớp đúng trọn một cụm giữ chỗ trong ngoặc vuông (dùng chung cho bộ đọc nháp T126d)
export const EXACT_BRACKET_PLACEHOLDER_SOURCE = `\\[\\s*(?:${EXACT_BRACKET_PLACEHOLDERS.join("|")})\\s*\\]`;

const PLACEHOLDER_TOKEN_RE = new RegExp(
  `${EXACT_BRACKET_PLACEHOLDER_SOURCE}|\\(\\s*trống\\s*\\)`,
  "gi"
);
const PLACEHOLDER_CORE_RE = new RegExp(`^(?:${PLACEHOLDER_TOKEN_RE.source})\\.?$`, "i");
// [BS xác nhận]: chỉ coi là trống khi đứng một mình (cả dòng hoặc cả ô); đứng cạnh chữ thật thì giữ nguyên và tô vàng
const CONFIRM_ONLY_RE = /^\[\s*BS\s+xác\s+nhận\s*\]\.?$/i;

// Danh sách nhãn do code sinh ra: chỉ bỏ dòng "Nhãn: [giữ chỗ]" khi phần trước ":" khớp trọn một nhãn trong đây
const GENERATED_LABEL_RE = new RegExp(
  "^(?:" +
    [
      "Mã\\s+ca(?:\\s+khám)?", "Mã\\s+hồ\\s+sơ", "Ngày\\s+khám", "Phiên\\s+khám",
      "Giới\\s+tính", "Tuổi", "Năm\\s+sinh", "Chiều\\s+cao", "Cân\\s+nặng", "Thể\\s+trọng", "BMI",
      "Ghi\\s+âm\\s+hội\\s+thoại",
      "Áp\\s+huyết", "Huyết\\s+áp", "Nhịp\\s+tim", "SpO2",
      "pH\\s+nước\\s+tiểu", "pH\\s+nước\\s+bọt", "Glucose(?:\\s+huyết)?", "Đường\\s+huyết",
      "Định\\s+danh\\s+mạch\\s+viết\\s+tay", "Bảng\\s+Lục\\s+bộ(?:\\s*\\(\\s*Thốn\\s*[–-]\\s*Quan\\s*[–-]\\s*Xích\\s+Trái\\s*\\/\\s*Phải\\s*\\))?",
      "(?:\\(0\\)\\s*)?Ưu\\s+tiên\\s+cắt\\s+nguy\\s+cơ",
      "\\(1\\)\\s*[–-]\\s*\\(10\\)\\s*Định\\s+hướng\\s*&\\s*chỉ\\s+định\\s+điều\\s+trị",
    ].join("|") +
    ")$",
  "i"
);
// Chỉ bỏ dòng YBS khi phần trước ":" hoặc "=" đúng trọn là "YBS kết luận" hoặc "YBS nhận định"
const YBS_LABEL_RE = /^YBS\s+(?:kết\s+luận|nhận\s+định)$/i;

// Thay cụm giữ chỗ giữa câu bằng "……" ở bước in cuối (không thay [BS xác nhận] hay ngoặc vuông chứa chữ thật)
export const replacePlaceholders = (text) => String(text ?? "").replace(PLACEHOLDER_TOKEN_RE, "……");

// Bỏ nhãn [Nguồn: ...] và dấu gạch đầu dòng ở chữ in ra file Word cuối
export const cleanFinalLine = (raw) =>
  String(raw ?? "").replace(/\s*\[Nguồn:[^\]]*\]/gi, "").replace(/^\s*[-*•–—]\s+/, "").replace(/\s+/g, " ").trim();

// Kiểm tra chuỗi chỉ là chỗ trống tự sinh (gồm cả [BS xác nhận] khi đứng một mình)
export function isPlaceholderText(raw) {
  const text = cleanFinalLine(raw);
  return !text || PLACEHOLDER_CORE_RE.test(text) || CONFIRM_ONLY_RE.test(text);
}

// Dòng trống khi toàn bộ là chỗ trống, hoặc phần trước ":"/"=" là đúng trọn nhãn YBS / nhãn do code sinh kèm chỗ trống.
// Nhãn ngoài danh sách (ví dụ câu tiền sử hoặc "YBS kết luận tăng huyết áp độ 1: [BS điền]") được giữ để không mất chữ.
export function isBlankLine(line) {
  const text = cleanFinalLine(line);
  if (!text || isPlaceholderText(text)) return true;
  const sep = text.search(/[:=]/);
  if (sep > 0 && YBS_LABEL_RE.test(text.slice(0, sep).trim()) && isPlaceholderText(text.slice(sep + 1))) return true;
  const colon = text.indexOf(":");
  return colon > 0 && GENERATED_LABEL_RE.test(text.slice(0, colon).trim()) && isPlaceholderText(text.slice(colon + 1));
}
