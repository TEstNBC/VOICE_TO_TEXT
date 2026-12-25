// Dòng đầu "MÃ CA: CA-001" ở mỗi ô kết quả: bằng chứng kết quả thuộc ca nào, chặn việc ghi kết quả ca A vào ca B
// khi bác sĩ đổi ca trong lúc Claude đang đọc.

// Chấp nhận in đậm/tiêu đề Markdown quanh mã; chỉ khớp phần mã, chữ đứng sau trên cùng dòng được giữ lại
const CASE_CODE_RE = /^[ \t*#>]*MÃ CA[ \t*]*:[ \t*]*([A-Za-z0-9_-]+)[*.,;]*[ \t]*\n?/imu;
const HEAD_LINES = 5;

// Trả { ok, text đã gỡ mã ca, hasCaseCode }; mã khác ca đang mở thì báo lỗi, không được ghi
export function takeCaseCode(raw, caseId) {
  const source = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n") : "";
  const lines = source.trimStart().split("\n");
  // Chỉ tìm ở vài dòng đầu (có thể có lời dẫn hoặc dấu mở khối mã phía trước)
  const head = lines.slice(0, HEAD_LINES).join("\n").normalize("NFC");
  const match = head.match(CASE_CODE_RE);
  if (!match) return { ok: true, text: source, hasCaseCode: false };
  if (match[1].toUpperCase() !== String(caseId ?? "").toUpperCase()) {
    return { ok: false, error: `Kết quả này của ca ${match[1]}, không phải ca đang mở (${caseId}). Chưa ghi gì vào hồ sơ.` };
  }
  const restOfHead = head.slice(0, match.index) + head.slice(match.index + match[0].length);
  return { ok: true, text: [restOfHead, ...lines.slice(HEAD_LINES)].join("\n"), hasCaseCode: true };
}
