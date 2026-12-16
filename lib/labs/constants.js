// Hằng số cấu hình, giới hạn trích xuất, ghi chú mặc định và prompt cho luồng đọc phiếu xét nghiệm.
// Dùng chung ở cả client (kiểm tra nhanh và hiển thị ghi chú) lẫn server (xác thực chặt và gọi AI).

export const LAB_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

export const LAB_PROVIDERS = ["claude", "gemini"];

export const LAB_MAX_ROWS = 50;
export const LAB_TIMEOUT_MS = 45000;
export const LAB_MAX_TOKENS = 4096;

export const LAB_MAX_NAME_LEN = 80;
export const LAB_MAX_VALUE_LEN = 24;
export const LAB_MAX_UNIT_LEN = 24;
export const LAB_MAX_REF_LEN = 48;

export const LAB_DEFAULT_NOTE =
  "Chỉ dùng để đối chiếu nhanh với phiếu gốc; bác sĩ tự đánh giá chuyên môn.";

export const LAB_OCR_PROMPT = [
  "Bạn là trợ lý trích xuất bảng chỉ số xét nghiệm từ ảnh hoặc PDF cho bác sĩ. Hãy thực hiện đúng các quy tắc sau:",
  '1. Chỉ trích xuất các dòng chỉ số xét nghiệm có trong tài liệu và trả về DUY NHẤT một mảng JSON hợp lệ gồm các phần tử dạng {"name": "...", "value": "...", "unit": "...", "reference": "..."}.',
  "2. Chép nguyên văn tên chỉ số, giá trị đo, đơn vị và khoảng tham chiếu từ phiếu; không tự quy đổi đơn vị và không làm tròn số.",
  '3. Ô nào mờ, bị cắt hoặc không đọc chắc chắn thì ghi "[không rõ]", không tự đoán số liệu.',
  "4. Bỏ qua hoàn toàn họ tên, số điện thoại, địa chỉ, năm sinh và mã định danh cá nhân trên phiếu.",
  "5. Không thêm bất kỳ trường nhận xét, đánh dấu mức độ hay lời giải thích nào ngoài mảng JSON.",
].join("\n");
