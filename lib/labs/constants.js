// Hằng số cấu hình, giới hạn trích xuất, ghi chú mặc định và prompt cho luồng đọc phiếu xét nghiệm.
// Dùng chung ở cả client (kiểm tra nhanh và hiển thị ghi chú) lẫn server (xác thực chặt và gọi AI).

export const LAB_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

export const LAB_PROVIDERS = ["claude", "gemini", "fpt-llm", "openai-compatible"];

export const LAB_MAX_ROWS = 100;
export const LAB_TIMEOUT_MS = 60_000;
export const LAB_MAX_TOKENS = 8192;

export const LAB_MAX_NAME_LEN = 120;
export const LAB_MAX_VALUE_LEN = 24;
export const LAB_MAX_UNIT_LEN = 24;
export const LAB_MAX_REF_LEN = 48;
export const LAB_BORDERLINE_BAND_RATIO = 0.1;

export const LAB_DEFAULT_NOTE =
  "Chỉ dùng để đối chiếu nhanh với phiếu gốc; bác sĩ tự đánh giá chuyên môn.";

export const LAB_OCR_PROMPT = [
  "Bạn là trợ lý trích xuất bảng chỉ số xét nghiệm từ ảnh hoặc PDF nhiều trang cho bác sĩ. Hãy thực hiện đúng các quy tắc sau:",
  '1. Đọc trọn vẹn mọi trang trong tài liệu và trả về DUY NHẤT một mảng JSON hợp lệ gồm các phần tử dạng {"name": "...", "value": "...", "unit": "...", "reference": "..."}.',
  '2. Nếu bảng có cột nhóm hoặc hệ thống đi kèm tên mục kiểm tra (ví dụ "Hệ thống" và "Mục kiểm tra"), hãy ghi "name": "<Hệ thống> · <Mục kiểm tra>" (hoặc trả thêm trường "system"). Nếu bảng không có cột đơn vị thì để "unit": "".',
  "3. Chép nguyên văn tên chỉ số, giá trị đo, đơn vị và khoảng tham chiếu từ phiếu; không tự quy đổi đơn vị và không làm tròn số.",
  '4. Ô nào mờ, bị cắt hoặc không đọc chắc chắn thì ghi "[không rõ]", không tự đoán số liệu.',
  "5. Bỏ qua hoàn toàn họ tên, số điện thoại, địa chỉ, năm sinh, mã định danh cá nhân và các dòng lưu ý hoặc miễn trừ trách nhiệm ở đầu hoặc cuối tài liệu.",
  "6. Không thêm bất kỳ trường nhận xét, đánh dấu mức độ hay lời giải thích nào ngoài mảng JSON.",
].join("\n");
