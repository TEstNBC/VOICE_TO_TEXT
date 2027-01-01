// Bơm bản nháp vào word/document.xml của mẫu gốc Việt Y.
// Hỗ trợ hai chế độ: "draft" (mặc định, giữ khung xanh BẢN NHÁP để tờ xem trước gắn vùng bấm sửa)
// và "final" (T126, file Word tải về điền chữ thật đúng chỗ trong form).

import { insertAfterPara, insertBeforePara, appendBeforeFinalSectPr, keepTableWithHeading, trimEmptyParasBeforeSectPr, unfloatTableOfPara } from "./ooxml-edit.js";
import { draftBox, para, run } from "./ooxml-xml.js";
import { closingBlock, section3LabBlock } from "./viet-y-appendix.js";
import { fillVietYInlineSections, renderFinalLines } from "./viet-y-inline-fill.js";
import { fillVietYInlineVitals } from "./viet-y-inline-vitals.js";
import { fillPersonalTable, fillPiTable, fillPulseTable, fillTemperatureTable } from "./viet-y-tables-fill.js";

// Điểm neo cho chế độ "draft": [bucket của parsedDraft, tiêu đề khung, paraId, "after" | "before"]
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

// Tham chiếu nhiệt lưu (4d): đứng ngay dưới bảng nhiệt, trước đoạn (e) của mẫu; không ghi vào ô số đo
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
export function fillVietYTemplateXml(templateXml, data, { mode = "draft" } = {}) {
  const final = mode === "final";
  const { parsedDraft } = data;
  let xml = fillPersonalTable(templateXml, data, { final });
  xml = fillTemperatureTable(xml, parsedDraft.tempRows, { final });
  // Bảng nhiệt là bảng nổi: nó bám vào đoạn đứng sau nên cần đưa về trong dòng khi chèn tham chiếu phía dưới
  const reference = final
    ? renderFinalLines(xml, TEMP_REFERENCE_ANCHOR, parsedDraft.tempReferenceLines)
    : boxFor(parsedDraft, "tempReferenceLines", "MỤC 4d · THAM CHIẾU NHIỆT LƯU");
  if (reference) xml = insertBeforePara(unfloatTableOfPara(xml, TEMP_TABLE_CELL), TEMP_REFERENCE_ANCHOR, reference);
  // Bảng PI trong mẫu là bảng nổi neo vào đoạn (f) nên chen giữa câu (f): đưa về trong dòng, ngay dưới tiêu đề (e)
  xml = unfloatTableOfPara(fillPiTable(xml, parsedDraft.piRows, { final }), PI_TABLE_CELL);
  // Không để bảng bị cắt đôi giữa hai trang (tiêu đề cột ở trang trước, số đo ở trang sau)
  xml = keepTableWithHeading(xml, PI_HEADING, PI_TABLE_CELL);
  xml = fillPulseTable(xml, parsedDraft.sec5, { final });

  if (final) {
    xml = fillVietYInlineVitals(fillVietYInlineSections(xml, parsedDraft), parsedDraft);
    const sec3 = renderFinalLines(xml, SEC3_ANCHOR, parsedDraft.sec3Notes) + section3LabBlock(data);
    xml = insertAfterPara(xml, SEC3_ANCHOR, sec3);
  } else {
    // Chèn từ dưới lên không cần thiết vì neo tìm theo paraId; mỗi lần chèn không làm đổi neo khác
    for (const [bucket, title, paraId, where] of BOX_ANCHORS) {
      const fragment = boxFor(parsedDraft, bucket, title);
      xml = where === "before" ? insertBeforePara(xml, paraId, fragment) : insertAfterPara(xml, paraId, fragment);
    }
    const sec3 = boxFor(parsedDraft, "sec3Notes", "MỤC 3 · GHI CHÚ XÉT NGHIỆM / THẺ MÁY") + section3LabBlock(data);
    xml = insertAfterPara(xml, SEC3_ANCHOR, sec3);
  }

  const warning = para(run(GUIDANCE_WARNING, { bold: true, size: 26, color: "B91C1C", highlight: true }), { before: 240, after: 0, keepNext: true });
  xml = insertBeforePara(xml, GUIDANCE_ANCHOR, warning);
  // Mẫu kết thúc bằng hàng chục đoạn rỗng: chúng tràn sang trang mới và thành trang trắng trước trang xác nhận
  return appendBeforeFinalSectPr(trimEmptyParasBeforeSectPr(xml), closingBlock(data));
}
