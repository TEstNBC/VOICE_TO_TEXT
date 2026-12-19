// Dựng tài liệu Word (.docx) hoàn chỉnh theo mẫu Bệnh án Phòng khám Việt Y hoàn toàn trên RAM.
// Trả về Buffer ZIP OOXML (50 4B 03 04) qua Packer.toBuffer, tuyệt đối không ghi file tạm ra ổ cứng.

import { Document, Packer } from "docx";
import { buildSection4BoTuChuan } from "./section-4-bo-tu-chuan.js";
import { buildSections1To3 } from "./sections-1-to-3.js";
import {
  buildAppendicesAAndB,
  buildSections5To6,
  buildSignatureBox,
} from "./sections-5-to-6-and-appendices.js";
import { buildStandardGuidanceSections } from "./standard-guidance-7-to-12.js";

// Ghép đầy đủ các đề mục 1/ -> 12/, khung ký duyệt bác sĩ và Phụ lục A & B rồi đóng gói .docx trên RAM
export async function buildMedicalRecordDocxBuffer(templateData) {
  const children = [
    ...buildSections1To3(templateData),
    ...buildSection4BoTuChuan(templateData),
    ...buildSections5To6(templateData),
    ...buildStandardGuidanceSections(),
    ...buildSignatureBox(templateData),
    ...buildAppendicesAAndB(templateData),
  ];

  const doc = new Document({
    sections: [{ children }],
  });

  return await Packer.toBuffer(doc);
}
