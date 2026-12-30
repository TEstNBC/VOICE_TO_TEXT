// Bộ câu hỏi MẪU (dữ liệu giả) cho trang "Hỏi bệnh" P1.
// Chỉ hỏi và ghi lại điều bệnh nhân khai: không chẩn đoán, không kê đơn, không gợi ý thuốc.
// kind: "chon_mot" | "chon_nhieu" | "noi_tu_do" | "so"
// keywords: từ nói ngắn, chữ thường, không dấu, khớp NGUYÊN câu nói (xem matchSpokenOption).
// showIf: { questionId, anyOf: [optionId] } chỉ hiện khi câu trước đã chọn một trong các đáp án đó.

export const SAMPLE_QUESTIONS = [
  {
    id: "ly-do-kham",
    group: "Lý do đến khám",
    text: "Hôm nay bạn đến khám vì lý do gì?",
    kind: "noi_tu_do",
    required: true,
  },
  {
    id: "trieu-chung",
    group: "Triệu chứng",
    text: "Bạn đang có những triệu chứng nào?",
    kind: "chon_nhieu",
    required: true,
    options: [
      { id: "dau-dau", label: "Đau đầu" },
      { id: "sot", label: "Sốt" },
      { id: "ho", label: "Ho" },
      { id: "kho-tho", label: "Khó thở" },
      { id: "khac", label: "Khác" },
    ],
  },
  {
    id: "so-ngay",
    group: "Triệu chứng",
    text: "Các triệu chứng này đã kéo dài mấy ngày rồi?",
    kind: "so",
    required: true,
  },
  {
    id: "di-ung-thuoc",
    group: "Dị ứng",
    text: "Bạn có bị dị ứng thuốc không?",
    kind: "chon_mot",
    required: true,
    options: [
      { id: "co", label: "Có", keywords: ["co", "co a", "dung", "vang co"] },
      { id: "khong", label: "Không", keywords: ["khong", "khong a", "khong co", "chua"] },
    ],
  },
  {
    id: "di-ung-thuoc-gi",
    group: "Dị ứng",
    text: "Bạn dị ứng với thuốc gì?",
    kind: "noi_tu_do",
    required: true,
    showIf: { questionId: "di-ung-thuoc", anyOf: ["co"] },
  },
  {
    id: "thuoc-dang-dung",
    group: "Thuốc đang dùng",
    text: "Hiện bạn đang dùng thuốc gì?",
    kind: "noi_tu_do",
    required: true,
  },
  {
    id: "hut-thuoc",
    group: "Thói quen",
    text: "Bạn có hút thuốc lá không?",
    kind: "chon_mot",
    required: true,
    options: [
      { id: "khong", label: "Không", keywords: ["khong", "khong hut", "khong a"] },
      { id: "co", label: "Có", keywords: ["co", "co hut", "dang hut"] },
      { id: "da-bo", label: "Đã bỏ", keywords: ["da bo", "bo roi", "da bo roi"] },
    ],
  },
  {
    id: "dieu-khac",
    group: "Điều khác",
    text: "Bạn còn điều gì khác muốn nói với bác sĩ không?",
    kind: "noi_tu_do",
    required: false,
  },
];
