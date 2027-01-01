// Từ vựng y khoa gợi ý cho Soniox (context.terms) để giảm nhận sai khi ghi âm khám bệnh.
// Muốn thêm từ: viết vào đúng nhóm, không trùng (kể cả khác hoa thường), mỗi từ dưới 60 ký tự.
// KHÔNG ghi tên người, tên thuốc kèm liều, hay nội dung từ tài liệu bệnh nhân.

export const MEDICAL_TERMS = [
  // Số đo
  "áp huyết", "huyết áp", "tâm thu", "tâm trương", "nhịp tim", "SpO2", "pH nước tiểu",
  "pH nước bọt", "glucose huyết", "đường huyết", "mmol/l", "mg/dl", "nhiệt lưu chuẩn",
  "thoái nhiệt", "bốc hỏa", "lòng bàn tay", "lòng bàn chân", "thể trọng",

  // Kinh và vị trí đo PI
  "lưu lượng thẩm thấu máu", "PI", "PR", "phổi", "tâm bào", "đại tràng", "cơ tim",
  "can tỳ", "dạ dày", "thận", "mật", "ngón trỏ", "ngón áp út",

  // Mạch lý
  "lục bộ", "tam chẩn", "tả thốn", "tả quan", "tả xích", "hữu thốn", "hữu quan",
  "hữu xích", "phù án", "trung án", "trầm án", "phù sác", "phù đoản", "trầm",

  // Lưỡi
  "chất lưỡi", "rêu lưỡi", "rêu dày", "rêu mỏng", "nhợt nhạt", "bệu", "nhuận",
  "nhầy nhớt", "vết răng rìa lưỡi",

  // Triệu chứng
  "khô khát", "tiểu tiện", "đại tiện", "tiểu đêm", "tiểu gắt", "tiểu són", "táo bón",
  "tiêu chảy", "đầy bụng", "ợ hơi", "ợ chua", "trào ngược dạ dày", "buồn nôn",
  "tức ngực", "khó thở", "hụt hơi", "tim đập dồn dập", "đau thượng vị",
  "đau mỏi vai gáy", "đau thắt lưng", "tê tay chân", "ra mồ hôi trộm", "mất ngủ",
  "chóng mặt", "ù tai", "nám sạm", "rong kinh", "hành kinh", "trầm buồn",

  // Bệnh và tiền sử
  "tăng huyết áp", "tiểu đường", "đái tháo đường", "đạm niệu", "rối loạn chuyển hóa",
  "mỡ máu", "cholesterol", "gan nhiễm mỡ", "viêm gan", "xơ gan", "suy thận",
  "viêm khớp", "tai biến mạch máu não", "u nang", "u xơ tử cung", "polyp", "ung thư",

  // Xét nghiệm và hình ảnh
  "xét nghiệm máu", "bạch cầu", "hồng cầu", "men gan", "eGFR", "LDL-C",
  "siêu âm Doppler", "nội soi", "sinh thiết", "X-quang", "MRI", "CT", "PET-CT",
  "giấy xuất viện",

  // Cách gọi của phòng khám
  "Việt Y", "bảng stick", "y sĩ", "cắt nguy cơ", "cao thuốc", "thuốc thang",
  "châm cứu", "day ấn huyệt", "ngâm chân",
];
