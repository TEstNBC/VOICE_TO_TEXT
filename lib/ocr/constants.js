// Hằng số cấu hình, giới hạn tệp ảnh và prompt chuẩn cho chức năng đọc chữ viết tay.
// Dùng chung ở cả client (kiểm tra nhanh trước khi gửi) và server (kiểm tra chặt và gọi nhà cung cấp OCR).

export const OCR_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const OCR_MAX_CONTENT_LENGTH_BYTES = 6 * 1024 * 1024;
export const OCR_TIMEOUT_MS = 25000;

export const OCR_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export const OCR_PROVIDERS = ["claude", "gemini", "fpt"];

export const DEFAULT_ANTHROPIC_OCR_MODEL = "claude-sonnet-4-20250514";
export const DEFAULT_GEMINI_OCR_MODEL = "gemini-2.5-flash";
export const DEFAULT_FPT_OCR_URL = "https://api.fpt.ai/vision/idr/vnm/";

export const HANDWRITING_OCR_PROMPT = [
  "Bạn là trợ lý chép lại ghi chú viết tay y khoa cho bác sĩ. Hãy thực hiện đúng các quy tắc sau:",
  "1. Chỉ chép nguyên văn chữ viết tay tiếng Việt hoặc tiếng Anh và các con số (huyết áp, mạch, nhiệt độ, cân nặng, liều lượng) có trong ảnh.",
  "2. Chữ nào mờ, tẩy xóa hoặc không đọc chắc chắn bắt buộc ghi [không rõ], tuyệt đối không tự đoán chữ.",
  "3. Tuyệt đối không tự suy diễn chẩn đoán bệnh, không tự đề xuất hướng xử trí hay kê thêm thuốc.",
  "4. Nếu trong ảnh vô tình có họ tên riêng, số điện thoại hoặc địa chỉ bệnh nhân thì thay bằng [đã ẩn thông tin định danh].",
  "5. Chỉ trả về phần nội dung đã chép, không thêm lời mở đầu hay bình luận.",
].join("\n");
