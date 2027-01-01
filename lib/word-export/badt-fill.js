// T131: hàm thuần bơm dữ liệu bản nháp đã duyệt vào word/document.xml của form BADT mới.
// Điền số đo 4.1 + B.V.1 trước (để thể trọng/chiều cao sẵn sàng), sau đó điền hành chính/bệnh sử và khối xác nhận cuối trang.

import { appendBeforeFinalSectPr } from "./ooxml-edit.js";
import { closingBlock } from "./viet-y-appendix.js";
import { fillBadtHistory } from "./badt-history.js";
import { fillBadtVitals } from "./badt-vitals.js";

// Điền toàn bộ form BADT mới từ kết quả prepareWordTemplateData; ô chữ ký bác sĩ giữ nguyên để trống
export function fillBadtTemplateXml(templateXml, data) {
  let xml = fillBadtVitals(templateXml, data);
  xml = fillBadtHistory(xml, data);
  return appendBeforeFinalSectPr(xml, closingBlock(data));
}
