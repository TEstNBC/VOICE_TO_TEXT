// Dữ liệu văn bản khung mẫu chuẩn Mục 7/ -> 12/ và Dinh dưỡng "Cá Đồng" của Phòng khám Việt Y.
// Tuyệt đối không chứa PII, không viết hoa từ chỉ mức dưới ngưỡng và ghi rõ để bác sĩ tự giữ/xóa khi rà soát.

export const GUIDANCE_HEADNOTE =
  "[Khung phác đồ mẫu Phòng khám Việt Y — BS điều trị giữ hoặc xóa từng toa theo chỉ định cá thể hóa]";

export const SEC7_METHODS = [
  "7/1 Trích huyết: [BS điền vị trí / xóa nếu không áp dụng]",
  "7/2 Day ấn huyệt diện & toàn thân: [BS điền / xóa nếu không áp dụng]",
  "7/3 Châm & cứu: [BS điền / xóa nếu không áp dụng]",
  "7/4 Thông mạch máu cắt cơn đau nhức & thở nạp qua da: [BS điền / xóa nếu không áp dụng]",
  "7/5 Phục hồi chức năng vận động / laser nội TM: [BS điền / xóa nếu không áp dụng]",
  "7/6 Khác: [BS điền]",
];

export const SEC8_PRESCRIPTIONS = [
  {
    name: "Toa A — Dùng buổi sáng",
    lines: [
      "Thành phần & liều dùng: [BS điều chỉnh theo thể trạng hoặc xóa toa nếu không dùng]",
      "Cách dùng mẫu: Sắc hoặc pha ấm uống sau ăn sáng 30 phút (không uống khi bụng quá đói).",
    ],
  },
  {
    name: "Toa B — Dùng buổi trưa",
    lines: [
      "Thành phần & liều dùng: [BS điều chỉnh theo thể trạng hoặc xóa toa nếu không dùng]",
      "Cách dùng mẫu: Sắc hoặc pha ấm uống sau ăn trưa 30 phút.",
    ],
  },
  {
    name: "Toa C — Dùng buổi chiều (chưng cất 2 giai đoạn)",
    lines: [
      "Thành phần & liều dùng: [BS điều chỉnh theo thể trạng hoặc xóa toa nếu không dùng]",
      "Quy trình chưng cất 2 giai đoạn: Giai đoạn 1 đun sôi hãm lửa nhỏ giữ tinh chất bay hơi; Giai đoạn 2 gạn nước sắc kỹ phần bã rồi hòa chung, chia uống ấm buổi chiều.",
    ],
  },
  {
    name: "Toa C1 — Viên Ph-St hỗ trợ dạ dày",
    lines: [
      "Chỉ định & liều mẫu: [BS xác nhận số viên/lần trước hoặc sau ăn theo tình trạng dạ dày]",
    ],
  },
  {
    name: "Toa E3 — Thải độc gan Bách Thảo",
    lines: [
      "Chỉ định & liều mẫu: [BS xác nhận dùng buổi tối 21h00 hoặc xóa nếu không áp dụng]",
    ],
  },
];

export const SEC9_SCHEDULE_ROWS = [
  ["Buổi sáng (sau ăn sáng 30 phút)", "Toa A — Sắc/pha ấm dùng buổi sáng [BS xác nhận]"],
  ["Buổi trưa (sau ăn trưa 30 phút)", "Toa B — Sắc/pha ấm dùng buổi trưa [BS xác nhận]"],
  ["Buổi chiều (theo dặn dò BS)", "Toa C — Chưng cất 2 giai đoạn uống ấm [BS xác nhận]"],
  ["Buổi tối (20h00)", "Toa D1 — Uống hỗ trợ điều dưỡng buổi tối [BS xác nhận]"],
  ["Buổi tối (21h00)", "Toa E3 — Thải độc gan Bách Thảo [BS xác nhận]"],
  ["Trước khi đi ngủ", "Toa D2 — Ngâm chân thảo dược ấm [BS xác nhận]"],
];

export const SEC10_SUPPORT = [
  {
    subtitle: "10/1 Nước thuốc uống dần trong ngày & khung mẫu Toa F1",
    lines: [
      "Khung mẫu Toa F1: [BS điều chỉnh thành phần hoặc xóa nếu không áp dụng]",
      "Cách uống: Pha ấm giữ nhiệt, uống từng ngụm nhỏ rải đều trong ngày; tránh uống nước đá lạnh.",
    ],
  },
  {
    subtitle: "10/2 Dinh dưỡng kiềm hóa máu",
    lines: [
      "Ưu tiên rau xanh nấu chín, nước canh ấm, nhai kỹ để hỗ trợ hấp thu và cân bằng pH nội môi.",
      "Hạn chế thực phẩm nhiều dầu mỡ chiên rán, đồ uống có gas, thức ăn quá chua cay hoặc lạnh sống.",
    ],
  },
  {
    subtitle: "10/3 Tập luyện phục hồi lưu thông khí huyết",
    lines: [
      "Buổi chiều: tập bước lên xuống 01 bậc thang nhịp vừa phải (có thể bó bắp chân gọn nhẹ nếu bác sĩ hướng dẫn), kết hợp bài tập ép đầu gối luân phiên vào bụng giúp đẩy khí trệ.",
      "Buổi tối trước ngủ: ngâm chân nước ấm nhiệt độ dưới 60°C với Toa D2 hoặc túi gừng tươi cắt lát giã dập khoảng 15–20 phút rồi lau khô giữ ấm bàn chân.",
    ],
  },
];

export const SEC11_AFTER_RX = [
  "1. Kiểm tra kỹ tên từng toa thuốc, hướng dẫn sắc/chưng cất và giờ uống trước khi rời phòng khám.",
  "2. Bảo quản dược thảo nơi khô ráo, thoáng mát, đậy kín sau mỗi lần lấy thuốc, tránh ẩm mốc.",
  "3. Tuân thủ đúng lịch trình uống thuốc trong ngày; không tự ý tăng liều hoặc gộp các cữ thuốc lại với nhau.",
  "4. Trong quá trình dùng thuốc nếu có dấu hiệu bất thường (đau bụng, tiêu chảy, mẩn ngứa, chóng mặt, huyết áp thấp khác thường...) tạm ngưng và báo ngay cho bác sĩ phụ trách.",
  "5. Không tự ý dùng kèm thuốc ngoài toa hoặc thực phẩm bổ sung khi chưa trao đổi với bác sĩ điều trị.",
  "6. Ghi chép ngắn hằng ngày về giấc ngủ, tiêu hóa, nhịp tim và mức độ thuyên giảm triệu chứng để đối chiếu khi tái khám.",
];

export const SEC12_FOLLOWUP = [
  "1. Mốc còn 03 ngày thuốc: thực hiện xét nghiệm / kiểm tra lại các chỉ số cần thiết theo chỉ định hẹn của bác sĩ [BS điền].",
  "2. Trước khi hết đợt thuốc 02 ngày: tự đo và gửi lại bộ chỉ số huyết áp 2 tay (Trái/Phải) cùng 3 chỉ số nhiệt độ (trán, lòng bàn tay phải, lòng bàn chân) để bác sĩ đánh giá đáp ứng.",
  "3. Kết thúc 01 đợt thuốc: đặt lịch tái khám đúng hẹn [BS điền ngày] để bác sĩ điều chỉnh phác đồ tiếp theo.",
  "Thông tin liên hệ: Phòng chẩn trị YHCT Việt-Y — Số 61 đường Phạm Thị Tánh, Phường Chánh Hưng, TP. Hồ Chí Minh · Website: phongkhamviety.com.",
];

export const CA_DONG_NUTRITION = [
  "1. Ưu tiên dùng cháo hoặc cơm gạo còn cám (gạo xát dối) nấu chín mềm, giúp giữ sinh lực tỳ vị và dễ tiêu hóa.",
  "2. Bữa chính nên có canh cá đồng nấu cùng rau lá xanh sạch, nêm thêm vài lát gừng tươi để giữ ấm trung tiêu.",
  "3. Tránh sử dụng các loại trái cây có nguy cơ tồn dư hóa chất bảo quản hoặc chất kích thích tăng trưởng.",
  "4. Kiêng sữa bò (sữa tươi/sữa đặc) và đường công nghiệp tinh luyện trong suốt quá trình điều trị và phục hồi.",
  "5. Lựa chọn trái cây sạch theo mùa với lượng vừa phải để hỗ trợ tiêu hóa (ưu tiên dùng ban ngày, tránh ăn lạnh buổi tối).",
];
