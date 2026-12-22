// Script để người dùng tự chạy thử agent A4 với Claude thật trên dữ liệu giả CA-001.
// Cách chạy: node --env-file=.env scripts/thu-a4-that.mjs
// Không in khóa API và không in nội dung phản hồi lỗi từ nhà cung cấp.

import { createA4Claude } from "../lib/agents/agent-a4-claude.js";

// Dữ liệu giả hoàn toàn (không chứa thông tin bệnh nhân thật)
const SAMPLE_INPUT = {
  caseRef: "CA-001",
  points: [
    "Ho khan 3 ngày nay, tăng về đêm.",
    "Không sốt, không khó thở khi nghỉ.",
    "Tiền sử dị ứng thời tiết, chưa tự dùng thuốc gì.",
  ],
  labItems: [
    { name: "Bạch cầu (WBC)", value: "7.2 G/L" },
    { name: "CRP", value: "3.1 mg/L" },
  ],
  handwritingText: "Họng đỏ nhẹ, phổi trong, theo dõi thêm 2 ngày.",
};

async function main() {
  const runA4 = createA4Claude({ env: process.env });
  const startedAt = Date.now();

  try {
    const { draft } = await runA4(SAMPLE_INPUT, {});
    const elapsedMs = Date.now() - startedAt;

    console.log("=== BẢN NHÁP A4 (CA-001) ===");
    console.log(draft);
    console.log("============================");
    console.log(`Độ dài: ${draft.length} ký tự | Thời gian: ${elapsedMs} ms`);
  } catch (err) {
    if (err?.code === "NO_API_KEY") {
      console.error(
        "Thiếu khóa ANTHROPIC_API_KEY trong tệp .env. Hãy bổ sung khóa rồi chạy lại: node --env-file=.env scripts/thu-a4-that.mjs"
      );
      process.exitCode = 1;
      return;
    }

    if (typeof err?.status === "number") {
      console.error(
        `Gọi Claude thất bại (mã HTTP ${err.status}). Kiểm tra lại khóa, tên model hoặc hạn mức API.`
      );
      process.exitCode = 1;
      return;
    }

    console.error("Gọi agent A4 thất bại do lỗi mạng, quá thời gian hoặc phản hồi không hợp lệ.");
    process.exitCode = 1;
  }
}

main();
