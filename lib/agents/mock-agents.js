// Các hàm agent giả lập (mock) cho A1..A5 đúng theo hợp đồng trong contracts.js.
// Chỉ dùng mã ca giả (mặc định CA-001), không có tên người, không gọi model thật.

const DEFAULT_CASE_REF = "CA-001";

// Kiểm tra tín hiệu hủy trước khi trả kết quả giả lập
function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason ?? new Error("Tác vụ đã bị hủy.");
  }
}

function getSafeCaseRef(input) {
  return typeof input?.caseRef === "string" && input.caseRef.trim()
    ? input.caseRef.trim()
    : DEFAULT_CASE_REF;
}

// A1: Làm sạch lời khám -> trả về danh sách các ý chính
export async function mockA1(input, { signal } = {}) {
  throwIfAborted(signal);
  const caseRef = getSafeCaseRef(input);
  return {
    points: [
      `[Nguồn: ghi âm] Mã ca ${caseRef}: ghi nhận triệu chứng giả lập ho nhẹ 3 ngày.`,
      `[Nguồn: ghi âm] Mã ca ${caseRef}: sinh hiệu giả lập ổn định, không sốt.`,
    ],
  };
}

// A2: Đọc phiếu xét nghiệm -> trả về danh sách chỉ số giả lập
export async function mockA2(input, { signal } = {}) {
  throwIfAborted(signal);
  return {
    labItems: [
      { name: "Glucose máu đói", value: "5.2", unit: "mmol/L", reference: "3.9 - 6.1" },
      { name: "HbA1c", value: "5.6", unit: "%", reference: "4.0 - 5.6" },
    ],
  };
}

// A3: Đọc chữ viết tay -> trả về văn bản đọc được và số chỗ chưa chắc
export async function mockA3(input, { signal } = {}) {
  throwIfAborted(signal);
  const caseRef = getSafeCaseRef(input);
  return {
    handwritingText: `[Nguồn: chữ viết tay] Mã ca ${caseRef}: ghi chú khám giả lập, theo dõi huyết áp tại nhà [?].`,
    uncertainCount: 1,
  };
}

// A4: Gộp bản nháp từ kết quả của A1, A2 và A3
export async function mockA4(input, { signal } = {}) {
  throwIfAborted(signal);
  const caseRef = getSafeCaseRef(input);
  const points = Array.isArray(input?.points) ? input.points : [];
  const labItems = Array.isArray(input?.labItems) ? input.labItems : [];
  const handwritingText = typeof input?.handwritingText === "string" ? input.handwritingText : "";

  const labLines = labItems.length
    ? labItems.map((item) => `- ${item.name}: ${item.value}`).join("\n")
    : "- Chưa có dữ liệu xét nghiệm.";

  const sections = [
    `BẢN NHÁP GIẢ LẬP - MÃ CA: ${caseRef}`,
    "1. Tóm tắt lời khám:",
    points.length ? points.map((p) => `- ${p}`).join("\n") : "- Chưa có dữ liệu lời khám.",
    "2. Chỉ số xét nghiệm:",
    labLines,
    "3. Ghi chú chữ viết tay:",
    handwritingText || "- Chưa có dữ liệu chữ viết tay.",
  ];

  // Giới hạn độ dài khớp với TEXT_MAX trong contracts.js
  return { draft: sections.join("\n").slice(0, 12000) };
}

// A5: Soát an toàn (PII, chẩn đoán/kê đơn) -> trả về trạng thái đạt mặc định
export async function mockA5(input, { signal } = {}) {
  throwIfAborted(signal);
  return {
    passed: true,
    issueCodes: [],
  };
}

// Tập hàm giả mặc định cho chuỗi A1..A5
export const MOCK_AGENTS = {
  A1: mockA1,
  A2: mockA2,
  A3: mockA3,
  A4: mockA4,
  A5: mockA5,
};
