// Bơm bản nháp đã duyệt vào word/document.xml của mẫu gốc Việt Y: khung xanh BẢN NHÁP ở từng Mục, 4 bảng,
// Top 10 xét nghiệm, khung xác nhận bác sĩ và Phụ lục A/B. Mục 7/ → 12/ của mẫu giữ nguyên 100%.

import { insertAfterPara, insertBeforePara, appendBeforeFinalSectPr } from "./ooxml-edit.js";
import { draftBox } from "./ooxml-xml.js";
import { closingBlock, section3LabBlock } from "./viet-y-appendix.js";
import { fillPersonalTable, fillPiTable, fillPulseTable, fillTemperatureTable } from "./viet-y-tables-fill.js";

// Điểm neo: [bucket của parsedDraft, tiêu đề khung, paraId, "after" | "before"]
const BOX_ANCHORS = [
  ["sec1", "MỤC 1 · THÔNG TIN CÁ NHÂN", "22E16BA2", "before"],
  ["sec2a", "MỤC 2a · NGUYÊN NHÂN ĐẾN KHÁM", "3CEAE458", "after"],
  ["sec2b", "MỤC 2b · ĐỀ NGHỊ CỦA BỆNH NHÂN", "1A46CA2E", "after"],
  ["sec2c", "MỤC 2c · BẢNG STICK", "28C701C2", "after"],
  ["sec4a", "MỤC 4a · ÁP HUYẾT", "0BEB4B30", "after"],
  ["sec4b", "MỤC 4b · pH NƯỚC TIỂU / NƯỚC BỌT", "5CB035E5", "after"],
  ["sec4c", "MỤC 4c · GLUCOSE HUYẾT", "6F107AA4", "after"],
  ["sec4fg", "MỤC 4f–4g · TÓM LƯỢC, TIỀN SỬ, ƯU TIÊN CẮT NGUY CƠ", "55F5A587", "after"],
  ["sec5", "MỤC 5 · MẠCH LÝ", "5C40B923", "before"],
  ["sec6", "MỤC 6 · ĐỊNH HƯỚNG ĐIỀU TRỊ (0)", "3A0B5B57", "after"],
];

// Tham chiếu nhiệt lưu (4d): khung riêng ngay dưới bảng nhiệt, trước đoạn (e) của mẫu; không ghi vào ô số đo
const TEMP_REFERENCE_ANCHOR = "5FABB27B";

// Mục 3: ghi chú xét nghiệm + Top 10 chỉ số lệch mạnh nhất, đặt sau đoạn hướng dẫn giao bản sao kết quả
const SEC3_ANCHOR = "74EA97E4";

function boxFor(parsedDraft, bucket, title) {
  const lines = parsedDraft[bucket] ?? [];
  return lines.length > 0 ? draftBox(title, lines) : "";
}

// Trả về chuỗi XML word/document.xml mới đã điền dữ liệu từ templateData (đã làm sạch, che PII)
export function fillVietYTemplateXml(templateXml, data) {
  const { parsedDraft } = data;
  let xml = fillPersonalTable(templateXml, data);
  xml = fillTemperatureTable(xml, parsedDraft.tempRows);
  xml = insertBeforePara(xml, TEMP_REFERENCE_ANCHOR, boxFor(parsedDraft, "tempReferenceLines", "MỤC 4d · THAM CHIẾU NHIỆT LƯU"));
  xml = fillPiTable(xml, parsedDraft.piRows);
  xml = fillPulseTable(xml, parsedDraft.sec5);

  // Chèn từ dưới lên không cần thiết vì neo tìm theo paraId; mỗi lần chèn không làm đổi neo khác
  for (const [bucket, title, paraId, where] of BOX_ANCHORS) {
    const fragment = boxFor(parsedDraft, bucket, title);
    xml = where === "before" ? insertBeforePara(xml, paraId, fragment) : insertAfterPara(xml, paraId, fragment);
  }

  const sec3 = boxFor(parsedDraft, "sec3Notes", "MỤC 3 · GHI CHÚ XÉT NGHIỆM / THẺ MÁY") + section3LabBlock(data);
  xml = insertAfterPara(xml, SEC3_ANCHOR, sec3);
  return appendBeforeFinalSectPr(xml, closingBlock(data));
}
