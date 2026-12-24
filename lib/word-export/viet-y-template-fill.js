// Bơm bản nháp đã duyệt vào word/document.xml của mẫu gốc Việt Y: khung xanh BẢN NHÁP ở từng Mục, 4 bảng,
// Top 10 xét nghiệm, khung xác nhận bác sĩ và Phụ lục A/B. Chữ Mục 7/ → 12/ của mẫu giữ nguyên, chỉ thêm 1 dòng cảnh báo.

import { insertAfterPara, insertBeforePara, appendBeforeFinalSectPr, keepTableWithHeading, trimEmptyParasBeforeSectPr, unfloatTableOfPara } from "./ooxml-edit.js";
import { draftBox, para, run } from "./ooxml-xml.js";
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
// Một ô bất kỳ của bảng nhiệt, dùng để tìm đúng bảng
const TEMP_TABLE_CELL = "33254030";

// Tiêu đề (e) và một ô bất kỳ của bảng PI
const PI_HEADING = "5FABB27B";
const PI_TABLE_CELL = "3CE86C37";

// Cảnh báo đặt ngay trên tiêu đề Mục 7/ (mục 7–12 là phác đồ mẫu, chưa chọn theo người bệnh)
const GUIDANCE_ANCHOR = "60BBFA76";
export const GUIDANCE_WARNING = "Mẫu chung, bác sĩ phải chọn và gạch bỏ phần không áp dụng";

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
  // Bảng nhiệt là bảng nổi: nó bám vào đoạn đứng sau nên sẽ chen giữa tiêu đề và nội dung khung tham chiếu
  const reference = boxFor(parsedDraft, "tempReferenceLines", "MỤC 4d · THAM CHIẾU NHIỆT LƯU");
  if (reference) xml = insertBeforePara(unfloatTableOfPara(xml, TEMP_TABLE_CELL), TEMP_REFERENCE_ANCHOR, reference);
  // Bảng PI trong mẫu là bảng nổi neo vào đoạn (f) nên chen giữa câu (f): đưa về trong dòng, ngay dưới tiêu đề (e)
  xml = unfloatTableOfPara(fillPiTable(xml, parsedDraft.piRows), PI_TABLE_CELL);
  // Không để bảng bị cắt đôi giữa hai trang (tiêu đề cột ở trang trước, số đo ở trang sau)
  xml = keepTableWithHeading(xml, PI_HEADING, PI_TABLE_CELL);
  xml = fillPulseTable(xml, parsedDraft.sec5);

  // Chèn từ dưới lên không cần thiết vì neo tìm theo paraId; mỗi lần chèn không làm đổi neo khác
  for (const [bucket, title, paraId, where] of BOX_ANCHORS) {
    const fragment = boxFor(parsedDraft, bucket, title);
    xml = where === "before" ? insertBeforePara(xml, paraId, fragment) : insertAfterPara(xml, paraId, fragment);
  }

  const sec3 = boxFor(parsedDraft, "sec3Notes", "MỤC 3 · GHI CHÚ XÉT NGHIỆM / THẺ MÁY") + section3LabBlock(data);
  xml = insertAfterPara(xml, SEC3_ANCHOR, sec3);
  const warning = para(run(GUIDANCE_WARNING, { bold: true, size: 26, color: "B91C1C", highlight: true }), { before: 240, after: 0, keepNext: true });
  xml = insertBeforePara(xml, GUIDANCE_ANCHOR, warning);
  // Mẫu kết thúc bằng hàng chục đoạn rỗng: chúng tràn sang trang mới và thành trang trắng trước trang xác nhận
  return appendBeforeFinalSectPr(trimEmptyParasBeforeSectPr(xml), closingBlock(data));
}
