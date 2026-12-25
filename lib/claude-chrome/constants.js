// Hằng số dùng chung cho Khu vực cho Claude (tạo câu lệnh, đọc kết quả và nhãn giao diện).
// Giữ tên khu vực, tên nút và nhãn 3 ô ở một nguồn duy nhất để câu lệnh luôn khớp 100% với giao diện.

export const CLAUDE_CHROME_PANEL_TITLE = "Khu vực cho Claude";

export const CLAUDE_CHROME_FAKE_DATA_WARNING =
  "Chỉ dùng dữ liệu giả. Không đưa thông tin bệnh nhân thật vào khu vực này.";

export const CLAUDE_CHROME_FIELD_LABELS = {
  handwriting: "Kết quả chữ viết tay",
  lab: "Kết quả xét nghiệm (JSON)",
  symptom: "Kết quả triệu chứng (JSON)",
};

export const CLAUDE_CHROME_APPLY_BUTTON_TEXT = "Dùng kết quả";

export const CLAUDE_CHROME_APPLY_ARIA_LABELS = {
  handwriting: "Dùng kết quả chữ viết tay",
  lab: "Dùng kết quả xét nghiệm",
  symptom: "Dùng kết quả triệu chứng",
};

export const CLAUDE_CHROME_MAX_RAW_LENGTH = 60_000;
