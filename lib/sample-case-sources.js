// Dữ liệu nguồn giả lập (ghi âm, viết tay, ghi chú bác sĩ, xét nghiệm) cho 5 ca khám giai đoạn 1.
// Tách khỏi lib/sample-cases.js để giữ mỗi tệp dưới 170 dòng; tuyệt đối không chứa tên bệnh nhân thật hay SĐT.

export const SAMPLE_CASE_SOURCES = {
  "CA-001": {
    speech:
      "Người bệnh cho biết ho khan khoảng 3 ngày nay, ho nhiều hơn vào buổi tối, không sốt, không khó thở, ăn ngủ bình thường.",
    handwriting:
      "Ho khan 3 ngày. Nhiệt độ đo tại nhà 36,7°C. Không ghi nhận đau ngực.",
    doctorNote:
      "Tổng trạng tỉnh táo, tiếp xúc tốt. Ghi nhận triệu chứng ho khan theo lời kể, đối chiếu thêm các chỉ số xét nghiệm.",
    labs: [
      {
        name: "Bạch cầu (WBC)",
        value: "11,2",
        unit: "G/L",
        reference: "4,0–10,0",
        flag: "high",
      },
      {
        name: "Hemoglobin (HGB)",
        value: "126",
        unit: "g/L",
        reference: "130–170",
        flag: "low",
      },
      {
        name: "Glucose lúc đói",
        value: "5,3",
        unit: "mmol/L",
        reference: "3,9–6,4",
        flag: "normal",
      },
    ],
  },
  "CA-002": {
    speech:
      "Người bệnh tái khám cho biết dạo này hay bốc hỏa về chiều tối, ợ hơi trào ngược dạ dày sau bữa ăn, ngủ chưa sâu giấc.",
    handwriting: [
      "Năm sinh: 1983, Cao: 1m63, Nặng: 69 kg.",
      "Áp huyết T: 112/74, P: 108/69 mmHg; Nhịp tim T: 93, P: 88; SpO2: 98%.",
      "pH nước tiểu: 6,0; pH nước bọt: 7,0. Glucose huyết: 7,2 mmol/l (sau ăn 2 giờ).",
      "Nhiệt trán: 36,3°C (thiếu nhiệt), lòng bàn tay: 36,7°C (dư nhiệt), lòng bàn chân: 36,3°C.",
      "PI Phổi T: 2,2 | P: 5,8; Đại tràng T: 3,2 | P: 6,5; Can tỳ T: 6,9 | P: 7,7.",
      "Mạch: phù hoạt sác [đoản?].",
      "Ưu tiên cắt nguy cơ: Bốc hỏa, trào ngược dạ dày.",
    ].join("\n"),
    doctorNote:
      "Ghi nhận các thông số Bộ tứ chuẩn KCB Việt Y và mạch lý viết tay; đối chiếu thêm chỉ số xét nghiệm kèm theo.",
    labs: [
      { name: "CRP định lượng", value: "8,4", unit: "mg/L", reference: "<5,0", flag: "high" },
      { name: "Hồng cầu (RBC)", value: "3,7", unit: "T/L", reference: "3,8–5,0", flag: "low" },
      { name: "Tiểu cầu (PLT)", value: "245", unit: "G/L", reference: "150–400", flag: "normal" },
    ],
  },
  "CA-003": {
    speech:
      "Người bệnh đến tái khám định kỳ, cho biết đo huyết áp tại nhà dao động quanh mức 135/85 mmHg, không đau ngực, không chóng mặt.",
    handwriting:
      "HA tại nhà: sáng 135/85 mmHg, chiều 130/80 mmHg. Ngủ đủ giấc.",
    doctorNote:
      "Cần đối chiếu trị số huyết áp đo tại phòng khám và các chỉ số mỡ máu trong phiếu xét nghiệm.",
    labs: [
      { name: "Cholesterol toàn phần", value: "5,9", unit: "mmol/L", reference: "<5,2", flag: "high" },
      { name: "HDL-Cholesterol", value: "0,95", unit: "mmol/L", reference: ">1,0", flag: "low" },
      { name: "Creatinin máu", value: "84", unit: "µmol/L", reference: "62–106", flag: "normal" },
    ],
  },
  "CA-004": {
    speech:
      "Người bệnh cho biết hay đầy bụng sau bữa trưa và ợ chua nhẹ khoảng 4 ngày gần đây, giờ ăn uống chưa đều do bận việc.",
    handwriting:
      "Đầy bụng sau ăn, ợ chua nhẹ 4 ngày. Không buồn nôn, không sụt cân.",
    doctorNote:
      "Ghi nhận thói quen ăn uống chưa đều theo lời kể; cần đối chiếu thêm kết quả xét nghiệm máu.",
    labs: [
      { name: "Men gan ALT", value: "48", unit: "U/L", reference: "<35", flag: "high" },
      { name: "Ferritin", value: "12", unit: "ng/mL", reference: "15–150", flag: "low" },
      { name: "Men gan AST", value: "26", unit: "U/L", reference: "<35", flag: "normal" },
    ],
  },
  "CA-005": {
    speech:
      "Người bệnh mô tả mỏi hai khớp gối khi đi bộ lâu hoặc lên cầu thang, nghỉ ngơi thì giảm, không sưng đỏ tại khớp.",
    handwriting:
      "Mỏi gối khi lên cầu thang. Không sưng nóng, đi lại trong nhà bình thường.",
    doctorNote:
      "Ghi nhận tình trạng đau mỏi khi vận động cầu thang; đối chiếu chỉ số xét nghiệm kèm theo.",
    labs: [
      { name: "Acid Uric", value: "465", unit: "µmol/L", reference: "200–420", flag: "high" },
      { name: "Vitamin D (25-OH)", value: "42", unit: "nmol/L", reference: "50–125", flag: "low" },
      { name: "Canxi toàn phần", value: "2,32", unit: "mmol/L", reference: "2,15–2,55", flag: "normal" },
    ],
  },
};
