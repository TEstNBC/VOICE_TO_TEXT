// T114: đọc nguồn kho tạm của chính bác sĩ cho FPT: lời thoại (chữ) + ảnh ghi chú/phiếu xét nghiệm.
// FPT chỉ nhận ảnh: PDF và MIME lạ bị bỏ qua (ghi cảnh báo, không gửi đi). Giới hạn số ảnh và dung lượng.

import { FPT_LLM_IMAGE_MIME_TYPES } from "../ocr/providers/fpt-llm.js";
import { readTempSources } from "../temp-sources/temp-service.js";

export const FPT_DRAFT_MAX_TRANSCRIPT_CHARS = 60_000;
export const FPT_DRAFT_MAX_IMAGES = 6;
export const FPT_DRAFT_MAX_IMAGE_BYTES = 12 * 1024 * 1024;

const UTF8 = new TextDecoder("utf-8", { fatal: false });
const FILE_KINDS = [
  { kind: "ghi_chu", label: "ghi chú viết tay", title: "ảnh ghi chú" },
  { kind: "phieu_xn", label: "phiếu xét nghiệm", title: "phiếu xét nghiệm" },
];

// Trả { status:200, transcript, images:[{mime,bytes,label}], warnings } hoặc lỗi của readTempSources
export async function collectFptSources({ user, caseId, store }) {
  const warnings = [];
  const loiThoai = await readTempSources({ user, caseId, kind: "loi_thoai", store });
  if (loiThoai.status !== 200) return loiThoai;
  const first = loiThoai.body.sources[0];
  const fullTranscript = first?.bytes instanceof Uint8Array ? UTF8.decode(first.bytes).trim() : "";
  // Lời thoại quá dài làm lời nhắc phình: cắt theo trần và báo để bác sĩ biết
  const transcript = fullTranscript.slice(0, FPT_DRAFT_MAX_TRANSCRIPT_CHARS);
  if (fullTranscript.length > transcript.length) {
    warnings.push(`Lời thoại quá dài, chỉ gửi ${FPT_DRAFT_MAX_TRANSCRIPT_CHARS.toLocaleString("vi-VN")} ký tự đầu cho FPT.`);
  }

  const images = [];
  let usedBytes = 0;
  for (const { kind, label, title } of FILE_KINDS) {
    const result = await readTempSources({ user, caseId, kind, store });
    if (result.status !== 200) return result;
    const files = [...result.body.sources].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
    let pdfCount = 0;
    let overCount = 0;
    for (const file of files) {
      const size = file.bytes?.byteLength ?? 0;
      if (!(file.bytes instanceof Uint8Array) || size === 0) continue;
      if (!FPT_LLM_IMAGE_MIME_TYPES.includes(file.mime)) {
        pdfCount += 1;
        continue;
      }
      if (images.length >= FPT_DRAFT_MAX_IMAGES || usedBytes + size > FPT_DRAFT_MAX_IMAGE_BYTES) {
        overCount += 1;
        continue;
      }
      usedBytes += size;
      images.push({ mime: file.mime, bytes: file.bytes, label });
    }
    if (pdfCount > 0) {
      warnings.push(`FPT chưa đọc được PDF: đã bỏ qua ${pdfCount} tệp ${title} dạng PDF, cần chụp ảnh nếu muốn dùng.`);
    }
    if (overCount > 0) {
      warnings.push(`Đã bỏ qua ${overCount} ảnh ${title} vì vượt giới hạn ${FPT_DRAFT_MAX_IMAGES} ảnh hoặc 12 MB.`);
    }
  }
  return { status: 200, transcript, images, warnings };
}
