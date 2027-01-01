// Tạo file Bệnh án Việt Y (.docx) bằng cách bơm dữ liệu vào chính mẫu Word gốc assets/templates/viet-y-benh-an-mau.docx.
// Mẫu được đọc một lần vào RAM (cache); kết quả là Buffer ZIP OOXML (50 4B 03 04), tuyệt đối không ghi file ra đĩa.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { readZipEntries, writeZipBuffer } from "./ooxml-zip.js";
import { fillVietYTemplateXml } from "./viet-y-template-fill.js";

// Đường dẫn tương đối của mẫu (dùng cho test/next.config). PHẢI trùng chuỗi viết thẳng trong readTemplateFile bên dưới
export const TEMPLATE_RELATIVE_PATH = "assets/templates/viet-y-benh-an-mau.docx";

// Đọc tệp mẫu Word gốc (dùng chung cho xuất Word và xem trước). Đường dẫn PHẢI viết thẳng bằng chuỗi cố định:
// nếu ghép process.cwd() với một biến, Turbopack không biết tệp nào được đọc nên theo dõi cả thư mục dự án và in cảnh báo.
// Viết thẳng thì Turbopack chỉ đưa đúng tệp này vào danh sách tệp của route (next.config.mjs khai báo thêm cho chắc).
export function readTemplateFile() {
  return readFile(path.join(process.cwd(), "assets", "templates", "viet-y-benh-an-mau.docx"));
}
const DOCUMENT_ENTRY = "word/document.xml";

let templateEntriesPromise = null;

// Đọc và giải nén mẫu gốc một lần; dữ liệu mẫu chỉ chứa khung trống, không có thông tin bệnh nhân
function loadTemplateEntries() {
  if (!templateEntriesPromise) {
    templateEntriesPromise = readTemplateFile()
      .then(readZipEntries)
      .catch((error) => {
        templateEntriesPromise = null;
        throw error;
      });
  }
  return templateEntriesPromise;
}

// Điền mẫu gốc ở chế độ "final" (chữ thật đúng form, không khung BẢN NHÁP); giữ nguyên thành phần tĩnh của mẫu
export async function buildMedicalRecordDocxBuffer(templateData) {
  const entries = await loadTemplateEntries();
  const output = entries.map((entry) => {
    if (entry.name !== DOCUMENT_ENTRY) return entry;
    const filled = fillVietYTemplateXml(entry.data.toString("utf8"), templateData, { mode: "final" });
    return { name: entry.name, data: Buffer.from(filled, "utf8") };
  });
  return writeZipBuffer(output);
}
