// Dựng khối nội dung MCP từ nguồn tạm đã giải mã: ảnh -> khối image (base64), PDF -> khối resource application/pdf.
// Không bao giờ đưa tên tệp (kho tạm không lưu tên tệp); uri chỉ gồm mã ca, loại nguồn và số thứ tự.

// Trần dữ liệu gốc một lần trả ảnh/phiếu: 8 MB (quyết định 26/12/2026)
export const MCP_MAX_RESULT_BYTES = 8 * 1024 * 1024;
export const MCP_MAX_FILES = 5;

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PDF_MIME = "application/pdf";

export const KIND_LABELS = {
  ghi_chu: "ảnh ghi chú viết tay",
  phieu_xn: "phiếu xét nghiệm",
  loi_thoai: "lời thoại",
};

// Câu nhắn khi thiếu nguồn: là kết quả bình thường, không phải lỗi hệ thống
export function missingSourceText(caseId, kind) {
  return `Ca ${caseId} chưa có ${KIND_LABELS[kind] ?? "nguồn này"} trong kho tạm (hoặc đã quá 72 giờ).`;
}

function toBase64(bytes) {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
}

// Một nguồn -> một khối MCP; MIME lạ trả null (bỏ qua, không đoán)
function toBlock(source, caseId, kind) {
  if (!(source?.bytes instanceof Uint8Array) || source.bytes.byteLength === 0) return null;
  if (IMAGE_MIMES.has(source.mime)) {
    return { type: "image", data: toBase64(source.bytes), mimeType: source.mime };
  }
  if (source.mime === PDF_MIME) {
    return {
      type: "resource",
      resource: { uri: `hsba://${caseId}/${kind}/${source.seq}`, mimeType: PDF_MIME, blob: toBase64(source.bytes) },
    };
  }
  return null;
}

// Gom tối đa 5 tệp theo thứ tự seq, dừng khi tổng dữ liệu gốc vượt 8 MB; trả { blocks, skipped }
export function buildFileBlocks(sources, { caseId, kind, maxBytes = MCP_MAX_RESULT_BYTES } = {}) {
  const all = [...(Array.isArray(sources) ? sources : [])].sort((a, b) => (a?.seq ?? 0) - (b?.seq ?? 0));
  const ordered = all.slice(0, MCP_MAX_FILES);
  const blocks = [];
  let usedBytes = 0;
  // Tệp vượt quá 5 tệp cũng tính vào "Còn N tệp chưa gửi"
  let skipped = all.length - ordered.length;
  let overLimit = false;
  for (const source of ordered) {
    const size = source?.bytes?.byteLength ?? 0;
    // Một tệp đã vượt 8 MB thì các tệp sau cũng dừng, giữ đúng thứ tự seq
    if (overLimit || usedBytes + size > maxBytes) {
      overLimit = true;
      skipped += 1;
      continue;
    }
    const block = toBlock(source, caseId, kind);
    if (!block) continue;
    blocks.push(block);
    usedBytes += size;
  }
  return { blocks, skipped };
}

// Dựng câu mô tả đi kèm ảnh/phiếu (chỉ số lượng và hạn xoá, không có tên tệp)
export function describeFiles({ caseId, kind, sentCount, skipped, expiresAt }) {
  const parts = [`Ca ${caseId}: gửi ${sentCount} ${KIND_LABELS[kind]}.`];
  if (expiresAt) parts.push(`Hạn xoá khỏi kho tạm: ${expiresAt}.`);
  if (skipped > 0) parts.push(`Còn ${skipped} tệp chưa gửi do vượt giới hạn 5 tệp hoặc 8 MB mỗi lần.`);
  parts.push("Đây là nguồn đã được bác sĩ che thông tin; chỉ dùng để lập bản nháp chờ bác sĩ duyệt.");
  return parts.join(" ");
}

// Thoát dấu < > (kể cả dạng fullwidth/small) để lời thoại không giả được thẻ chỉ dẫn.
// Không chuẩn hoá NFKC như escapeAngles của lib/agents vì NFKC biến "10⁹/L" thành "109/L".
export function escapeTranscriptAngles(text) {
  return String(text ?? "")
    .replace(/[<\uFF1C\uFE64]/g, "&lt;")
    .replace(/[>\uFF1E\uFE65]/g, "&gt;");
}
