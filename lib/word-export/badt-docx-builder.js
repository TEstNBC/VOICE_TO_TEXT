// T131: tạo file Word tải về theo form BADT mới assets/templates/viet-y-badt-chuan.docx (Bệnh án ngoại trú YHCT).
// Làm y như docx-builder.js: mẫu đọc một lần vào RAM (cache), kết quả là Buffer ZIP, tuyệt đối không ghi file ra đĩa.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fillBadtTemplateXml } from "./badt-fill.js";
import { readZipEntries, writeZipBuffer } from "./ooxml-zip.js";

// Đường dẫn tương đối của form mới (dùng cho test/next.config). PHẢI trùng chuỗi viết thẳng trong readBadtTemplateFile
export const BADT_TEMPLATE_RELATIVE_PATH = "assets/templates/viet-y-badt-chuan.docx";

// Đường dẫn PHẢI viết thẳng bằng chuỗi cố định để Turbopack chỉ đưa đúng tệp này vào route (xem docx-builder.js)
export function readBadtTemplateFile() {
  return readFile(path.join(process.cwd(), "assets", "templates", "viet-y-badt-chuan.docx"));
}

const DOCUMENT_ENTRY = "word/document.xml";
let templateEntriesPromise = null;

// Đọc và giải nén form một lần; form chỉ chứa khung trống, không có thông tin bệnh nhân
function loadTemplateEntries() {
  if (!templateEntriesPromise) {
    templateEntriesPromise = readBadtTemplateFile()
      .then(readZipEntries)
      .catch((error) => {
        templateEntriesPromise = null;
        throw error;
      });
  }
  return templateEntriesPromise;
}

// Điền form BADT bằng dữ liệu đã chuẩn hóa (kết quả prepareWordTemplateData); chỉ thay word/document.xml
export async function buildBadtDocxBuffer(data) {
  const entries = await loadTemplateEntries();
  const output = entries.map((entry) => {
    if (entry.name !== DOCUMENT_ENTRY) return entry;
    const filled = fillBadtTemplateXml(entry.data.toString("utf8"), data);
    return { name: entry.name, data: Buffer.from(filled, "utf8") };
  });
  return writeZipBuffer(output);
}
