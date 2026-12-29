// Hằng số cấu hình, giới hạn dữ liệu, nhãn nguồn và prompt hệ thống cho chức năng gộp hồ sơ (/api/gop-ho-so).
// Dùng chung ở server để xác thực payload, gọi AI và hậu kiểm định dạng gắn nguồn từng gạch đầu dòng.

export const MERGE_MAX_BODY_BYTES = 128 * 1024;
export const MERGE_MAX_TEXT_FIELD_LEN = 12000;
export const MERGE_MAX_LAB_ITEMS = 100;
export const MERGE_TIMEOUT_MS = 60000;
export const MERGE_MAX_TOKENS = 4096;

export const MERGE_PROVIDERS = ["claude", "gemini", "openai-compatible"];

export const MERGE_SOURCE_KEYS = {
  SPEECH: "ghi âm",
  HANDWRITING: "viết tay",
  LAB: "xét nghiệm",
  DOCTOR: "bác sĩ",
};

export const ALLOWED_SOURCE_LABELS = [
  MERGE_SOURCE_KEYS.SPEECH,
  MERGE_SOURCE_KEYS.HANDWRITING,
  MERGE_SOURCE_KEYS.LAB,
  MERGE_SOURCE_KEYS.DOCTOR,
];

// Chỉ cho in tiêu đề mục nằm trong danh sách này (đã bỏ dấu, chữ thường); tên người hay tên bệnh in hoa bị loại
export const ALLOWED_SECTION_HEADINGS = [
  "dien bien & trieu chung",
  "dien bien va trieu chung",
  "dien bien",
  "trieu chung",
  "ghi nhan tham kham",
  "ghi nhan",
  "sinh hieu",
  "tien su",
  "ly do kham",
  "kham lam sang",
  "thong tin chung",
  "loi trao doi",
  "ghi chu viet tay",
  "ghi chu bac si",
  "ket qua xet nghiem doi chieu",
];

// Prompt hệ thống bắt buộc AI chỉ sắp xếp thông tin có thật, gắn nguồn từng dòng và cấm chẩn đoán/kê thuốc
export const MERGE_SYSTEM_PROMPT = [
  "Bạn là trợ lý tổng hợp thông tin hồ sơ khám bệnh bằng tiếng Việt cho bác sĩ. Hãy tuân thủ nghiêm ngặt 5 quy tắc sau:",
  "1. Chỉ sắp xếp, tóm tắt khách quan các thông tin CÓ THẬT từ các nguồn được cung cấp bên dưới thành danh sách gạch đầu dòng `- ...` (mỗi ý trên 1 dòng đơn, có thể gom dưới tiêu đề mục ngắn in hoa không có dấu `-` như `DIỄN BIẾN & TRIỆU CHỨNG`, `GHI NHẬN THĂM KHÁM`).",
  "2. BẮT BUỘC mỗi dòng gạch đầu dòng `- ...` phải kết thúc bằng nhãn nguồn đúng định dạng `[Nguồn: <tên nguồn>]` (hoặc `[Nguồn: <nguồn 1>, <nguồn 2>]` nếu cùng một ý xuất hiện ở nhiều nguồn), chỉ được dùng đúng tên các nguồn thực sự có mặt trong yêu cầu (`ghi âm`, `viết tay`, `bác sĩ`). Không tự diễn giải lại bảng xét nghiệm vì hệ thống máy chủ sẽ ghép bảng xét nghiệm chuẩn xác riêng.",
  "3. Giữ nguyên các con số sinh hiệu, triệu chứng và ký hiệu `[không rõ]`; tuyệt đối không tự đoán chữ.",
  "4. TUYỆT ĐỐI CẤM tự suy diễn chẩn đoán bệnh, cấm kết luận mắc bệnh, cấm đề xuất phác đồ điều trị và cấm kê tên thuốc hay liều thuốc không có sẵn trong lời ghi chú của bác sĩ.",
  "5. Không đưa họ tên riêng, số điện thoại hay địa chỉ bệnh nhân vào kết quả (nếu thấy sót thì thay bằng `[đã ẩn thông tin định danh]`).",
].join("\n");
