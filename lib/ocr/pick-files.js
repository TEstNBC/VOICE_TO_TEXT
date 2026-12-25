// Chọn các tệp hợp lệ từ lần bác sĩ vừa chọn, cộng vào danh sách đang có (tối đa OCR_MAX_FILES).
// Xuất pickOcrFiles({ current, picked }) trả { accepted, firstError }; dùng chung cho hook và test.

import { OCR_MAX_FILES } from "./constants.js";
import { validateHandwritingFileMeta } from "./file-validator.js";

// Bỏ tệp sai loại/dung lượng hoặc vượt số lượng, chỉ giữ lý do lỗi đầu tiên để hiện cho bác sĩ
export function pickOcrFiles({ current = [], picked = [] } = {}) {
  const accepted = [...current];
  let firstError = "";
  for (const [index, file] of picked.entries()) {
    const metaCheck = validateHandwritingFileMeta({ size: file.size, type: file.type });
    if (!metaCheck.ok) {
      // Không đưa tên tệp vào thông báo
      firstError ||= `Tệp ${index + 1}: ${metaCheck.error}`;
    } else if (accepted.length >= OCR_MAX_FILES) {
      firstError ||= `Chỉ đọc tối đa ${OCR_MAX_FILES} tệp mỗi lần.`;
    } else {
      accepted.push(file);
    }
  }
  return { accepted, firstError };
}
