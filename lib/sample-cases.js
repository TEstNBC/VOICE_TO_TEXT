// Dữ liệu ca khám giả dùng trong giai đoạn 1 (15/12/2026–14/1/2027), chỉ dùng mã ca và không chứa tên bệnh nhân.
// Việc sau sẽ thay nguồn dữ liệu này bằng bảng ca khám trong PostgreSQL.
export const SAMPLE_CASES = [
  {
    id: "CA-001",
    doctorId: "user_bacsi1_demo",
    recordCode: "HS-2026-0101",
    room: "Phòng 01",
    visitType: "Khám mới",
    visitTime: "08:30",
    age: 42,
    gender: "Nam",
    department: "Nội tổng quát",
    summary: "Ho khan 3 ngày, không sốt, ăn ngủ bình thường.",
    sampleSources: {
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
  },
  {
    id: "CA-002",
    doctorId: "user_bacsi1_demo",
    recordCode: "HS-2026-0102",
    room: "Phòng 02",
    visitType: "Khám mới",
    visitTime: "09:05",
    age: 35,
    gender: "Nữ",
    department: "Tai mũi họng",
    summary: "Đau rát họng nhẹ khi nuốt, nghẹt mũi buổi sáng.",
    sampleSources: {
      speech:
        "Người bệnh mô tả đau rát họng nhẹ khi nuốt khoảng 2 ngày, kèm nghẹt mũi vào buổi sáng, không khàn tiếng.",
      handwriting:
        "Rát họng nhẹ, nghẹt mũi sáng. Uống nước ấm thấy dễ chịu hơn.",
      doctorNote:
        "Ghi nhận triệu chứng vùng mũi họng mức độ nhẹ, chưa ghi nhận sốt khi hỏi bệnh.",
      labs: [
        {
          name: "CRP định lượng",
          value: "8,4",
          unit: "mg/L",
          reference: "<5,0",
          flag: "high",
        },
        {
          name: "Hồng cầu (RBC)",
          value: "3,7",
          unit: "T/L",
          reference: "3,8–5,0",
          flag: "low",
        },
        {
          name: "Tiểu cầu (PLT)",
          value: "245",
          unit: "G/L",
          reference: "150–400",
          flag: "normal",
        },
      ],
    },
  },
  {
    id: "CA-003",
    doctorId: "user_bacsi1_demo",
    recordCode: "HS-2026-0103",
    room: "Phòng 03",
    visitType: "Tái khám",
    visitTime: "09:40",
    age: 58,
    gender: "Nam",
    department: "Tim mạch",
    summary: "Tái khám định kỳ huyết áp, không đau ngực hay khó thở.",
    sampleSources: {
      speech:
        "Người bệnh đến tái khám định kỳ, cho biết đo huyết áp tại nhà dao động quanh mức 135/85 mmHg, không đau ngực, không chóng mặt.",
      handwriting:
        "HA tại nhà: sáng 135/85 mmHg, chiều 130/80 mmHg. Ngủ đủ giấc.",
      doctorNote:
        "Cần đối chiếu trị số huyết áp đo tại phòng khám và các chỉ số mỡ máu trong phiếu xét nghiệm.",
      labs: [
        {
          name: "Cholesterol toàn phần",
          value: "5,9",
          unit: "mmol/L",
          reference: "<5,2",
          flag: "high",
        },
        {
          name: "HDL-Cholesterol",
          value: "0,95",
          unit: "mmol/L",
          reference: ">1,0",
          flag: "low",
        },
        {
          name: "Creatinin máu",
          value: "84",
          unit: "µmol/L",
          reference: "62–106",
          flag: "normal",
        },
      ],
    },
  },
  {
    id: "CA-004",
    doctorId: "user_bacsi2_demo",
    recordCode: "HS-2026-0104",
    room: "Phòng 04",
    visitType: "Khám mới",
    visitTime: "10:15",
    age: 29,
    gender: "Nữ",
    department: "Tiêu hóa",
    summary: "Đầy bụng sau ăn, ợ chua nhẹ vài ngày gần đây.",
    sampleSources: {
      speech:
        "Người bệnh cho biết hay đầy bụng sau bữa trưa và ợ chua nhẹ khoảng 4 ngày gần đây, giờ ăn uống chưa đều do bận việc.",
      handwriting:
        "Đầy bụng sau ăn, ợ chua nhẹ 4 ngày. Không buồn nôn, không sụt cân.",
      doctorNote:
        "Ghi nhận thói quen ăn uống chưa đều theo lời kể; cần đối chiếu thêm kết quả xét nghiệm máu.",
      labs: [
        {
          name: "Men gan ALT",
          value: "48",
          unit: "U/L",
          reference: "<35",
          flag: "high",
        },
        {
          name: "Ferritin",
          value: "12",
          unit: "ng/mL",
          reference: "15–150",
          flag: "low",
        },
        {
          name: "Men gan AST",
          value: "26",
          unit: "U/L",
          reference: "<35",
          flag: "normal",
        },
      ],
    },
  },
  {
    id: "CA-005",
    doctorId: "user_bacsi2_demo",
    recordCode: "HS-2026-0105",
    room: "Phòng 05",
    visitType: "Tái khám",
    visitTime: "10:45",
    age: 64,
    gender: "Nam",
    department: "Cơ xương khớp",
    summary: "Đau mỏi khớp gối khi lên cầu thang, không sưng nóng.",
    sampleSources: {
      speech:
        "Người bệnh mô tả mỏi hai khớp gối khi đi bộ lâu hoặc lên cầu thang, nghỉ ngơi thì giảm, không sưng đỏ tại khớp.",
      handwriting:
        "Mỏi gối khi lên cầu thang. Không sưng nóng, đi lại trong nhà bình thường.",
      doctorNote:
        "Ghi nhận tình trạng đau mỏi khi vận động cầu thang; đối chiếu chỉ số xét nghiệm kèm theo.",
      labs: [
        {
          name: "Acid Uric",
          value: "465",
          unit: "µmol/L",
          reference: "200–420",
          flag: "high",
        },
        {
          name: "Vitamin D (25-OH)",
          value: "42",
          unit: "nmol/L",
          reference: "50–125",
          flag: "low",
        },
        {
          name: "Canxi toàn phần",
          value: "2,32",
          unit: "mmol/L",
          reference: "2,15–2,55",
          flag: "normal",
        },
      ],
    },
  },
];
