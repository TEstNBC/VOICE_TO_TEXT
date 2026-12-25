// Dòng đầu "MÃ CA: CA-001" ở mỗi ô kết quả: bằng chứng kết quả thuộc ca nào, chặn việc ghi kết quả ca A vào ca B
// khi bác sĩ đổi ca trong lúc Claude đang đọc.

const CASE_LINE_RE = /^(\s*(?:```[^\n`]*\n\s*)?)MÃ CA[ \t]*:[ \t]*([A-Za-z0-9_-]+)[^\n]*(?:\n|$)/iu;

// Trả { ok, text đã gỡ dòng mã ca, hasCaseCode }; mã khác ca đang mở thì báo lỗi, không được ghi
export function takeCaseCode(raw, caseId) {
  const source = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n") : "";
  const text = source.slice(0, 300).normalize("NFC") + source.slice(300);
  const match = text.match(CASE_LINE_RE);
  if (!match) return { ok: true, text: source, hasCaseCode: false };
  if (match[2].toUpperCase() !== String(caseId ?? "").toUpperCase()) {
    return { ok: false, error: `Kết quả này của ca ${match[2]}, không phải ca đang mở (${caseId}). Chưa ghi gì vào hồ sơ.` };
  }
  return { ok: true, text: match[1] + text.slice(match[0].length), hasCaseCode: true };
}
