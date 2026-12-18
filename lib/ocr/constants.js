// Hằng số cấu hình, giới hạn tệp ảnh và prompt chuẩn cho chức năng đọc chữ viết tay.
// Dùng chung ở cả client (kiểm tra nhanh trước khi gửi) và server (kiểm tra chặt và gọi nhà cung cấp OCR).

export const OCR_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const OCR_MAX_CONTENT_LENGTH_BYTES = 6 * 1024 * 1024;
// Phiếu viết tay dày đặc (bảng, ghi chú đỏ/xanh) đo thực tế mất khoảng 18-25 giây với Claude Sonnet 5.5
export const OCR_TIMEOUT_MS = 60000;
// Giới hạn token đầu ra: 1024 cũ làm văn bản bị cắt cụt mà không có cảnh báo
export const OCR_MAX_TOKENS = 8192;

export const OCR_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];
// Số tệp tối đa đọc cùng lúc cho một ca (mỗi tệp là một yêu cầu riêng, đọc song song tối đa 2)
export const OCR_MAX_FILES = 5;
export const OCR_CLIENT_CONCURRENCY = 2;

export const OCR_PROVIDERS = ["claude", "gemini", "fpt"];

// claude-sonnet-4-20250514 đã bị Anthropic ngừng từ 15/06/2026 (API trả 404)
export const DEFAULT_ANTHROPIC_OCR_MODEL = "claude-sonnet-5-5";
export const DEFAULT_GEMINI_OCR_MODEL = "gemini-2.5-flash";
export const DEFAULT_FPT_OCR_URL = "https://api.fpt.ai/vision/idr/vnm/";

// Prompt chép TOÀN BỘ trang (chữ in + chữ viết tay) và giữ cấu trúc bảng; chữ viết tay ghi nhãn để bác sĩ rà soát.
// Trên phiếu mẫu in sẵn, chỉ chép chữ viết tay sẽ bỏ sót nhãn ô nên không biết số viết tay thuộc mục nào.
export const HANDWRITING_OCR_PROMPT = [
  "Bạn là trợ lý chép lại phiếu/ghi chú y khoa có chữ viết tay (tiếng Việt hoặc tiếng Anh) cho bác sĩ. Hãy thực hiện đúng các quy tắc sau:",
  "1. Chép lại TOÀN BỘ nội dung nhìn thấy, theo thứ tự từ trên xuống dưới, trái sang phải: chữ in (tiêu đề, tên mục, nhãn ô), chữ viết tay, con số, ký hiệu, mũi tên, vòng tròn và ghi chú ngoài lề.",
  "2. Ghi (viết tay) trước phần chữ viết tay để phân biệt với chữ in. Ghi thêm màu mực (đỏ/xanh) nếu thấy rõ.",
  "3. Giữ cấu trúc: mỗi dòng một dòng; bảng chép theo hàng, các ô cách nhau bằng dấu |; ghi rõ ghi chú viết tay nằm cạnh hoặc khoanh quanh ô nào.",
  "4. Chép nguyên văn, đúng từng con số. Chữ hoặc số nào không chắc chắn thì ghi [không rõ], có thể kèm phỏng đoán trong ngoặc, ví dụ [không rõ: có thể là 113]. Tuyệt đối không tự sửa hay bổ sung số liệu không có trong ảnh.",
  "5. Tuyệt đối không tự suy diễn chẩn đoán bệnh, không tự đề xuất hướng xử trí hay kê thêm thuốc.",
  "6. Họ tên riêng, số điện thoại hoặc địa chỉ bệnh nhân thì thay bằng [đã ẩn thông tin định danh].",
  "7. Chỉ trả về phần nội dung đã chép, không thêm lời mở đầu hay bình luận.",
].join("\n");
