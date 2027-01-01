// Lắp ráp bản nháp hồ sơ theo cấu trúc chuẩn Bệnh án Phòng khám Việt Y (Mục 1/ -> 6/ và Phụ lục A).
// Bảo toàn 100% các dòng gạch đầu dòng đã hậu kiểm [Nguồn: ...] và tuyệt đối không tự chẩn đoán hay kê toa thuốc.

import { applyMeasuresToData } from "../measures/apply-measures.js";
import { MERGE_SOURCE_KEYS } from "./constants.js";
import { buildSection1Lines, buildSection3Lines, buildSection4Lines } from "./viet-y-draft-sections.js";
import { extractVietYClinicalData } from "./viet-y-extractor.js";

// Tách nguyên văn các dòng gạch đầu dòng đã hậu kiểm thành nhóm chung, nhóm bác sĩ và nhóm xét nghiệm
function splitValidatedBullets(bulletDraft) {
  const generalBullets = [];
  const doctorBullets = [];
  const labBullets = [];
  for (const rawLine of String(bulletDraft ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("- ")) continue;
    const match = line.match(/\[Nguồn:\s*([^\]]+)\]\s*$/i);
    if (!match) continue;
    const sources = match[1].split(/[,;]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (sources.includes(MERGE_SOURCE_KEYS.LAB)) labBullets.push(line);
    else if (sources.length === 1 && sources[0] === MERGE_SOURCE_KEYS.DOCTOR) doctorBullets.push(line);
    else generalBullets.push(line);
  }
  return { generalBullets, doctorBullets, labBullets };
}

// Lắp ráp toàn bộ bản nháp chuẩn Việt Y từ các nguồn văn bản đã che PII, dòng bullet hợp lệ và chỉ số xét nghiệm
export function composeVietYDraft({ caseRecord, speechText = "", handwritingText = "", doctorNote = "", bulletDraft = "", computedLabs = [], measures = null } = {}) {
  // Số bác sĩ nhập (khối Số đo) thay đúng ô tương ứng; không truyền measures thì kết quả như cũ
  const data = applyMeasuresToData(extractVietYClinicalData({ speechText, handwritingText, doctorNote }), measures);
  const { generalBullets, doctorBullets, labBullets } = splitValidatedBullets(bulletDraft);

  const sec2Lines = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "(a) Nguyên nhân đến khám & diễn biến",
    ...(generalBullets.length > 0 ? generalBullets : ["  [chưa có ý tóm tắt từ ghi âm/viết tay]"]),
    ...(!data.maskedSpeech.trim() ? ["  Ghi âm hội thoại: [chờ ghi âm]"] : []),
    `(b) Đề nghị / Quý BN quan tâm\n  ${data.bnConcern || "[BS điền]"}`,
    "(c) Bảng Stick tiếp nhận (1)–(56)\n  [BS đánh dấu trên mẫu Word / chưa có dữ liệu Stick]",
  ];
  const sec5Lines = [
    "5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)",
    `  Định danh mạch viết tay: ${data.pulseSummary || "[chưa có trong nguồn]"}`,
    "  Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]",
  ];
  const sec6Lines = [
    "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ (MỤC 6 -> 12)",
    `  (0) Ưu tiên cắt nguy cơ${data.riskPriority.source ? ` [Nguồn: ${data.riskPriority.source}]` : ""}: ${data.riskPriority.text || "[BS điền]"}`,
    "  (1)–(10) Định hướng & chỉ định điều trị: [BS điền khi duyệt & xuất Word]",
    "  Mục 7/–12/ Phác đồ & hướng dẫn chuẩn Phòng khám Việt Y: [ghép khung chuẩn khi xuất Word]",
  ];
  const appendixALines = [
    "PHỤ LỤC A — CHỖ CHỮ VIẾT TAY CHƯA CHẮC (BS XEM LẠI)",
    ...(data.uncertainItems.length > 0
      ? data.uncertainItems.map((item, idx) => `  ${idx + 1}. ${item.contextLabel}: ${item.marker}`)
      : ["  Không ghi nhận chữ viết tay chưa chắc cần đối chiếu."]),
  ];

  return [
    buildSection1Lines(caseRecord, data.biometrics, data.examDate).join("\n"),
    sec2Lines.join("\n"),
    buildSection3Lines(computedLabs, labBullets).join("\n"),
    buildSection4Lines(data, doctorBullets).join("\n"),
    sec5Lines.join("\n"),
    sec6Lines.join("\n"),
    appendixALines.join("\n"),
  ].join("\n\n");
}