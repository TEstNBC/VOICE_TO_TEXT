// Nghiệp vụ điều phối phân quyền bác sĩ, kiểm tra quyền ca khám qua canViewCase và tạo Buffer .docx trên RAM.
// Không ghi tệp xuống ổ cứng, không lưu ca khám vào DB và không ghi log nội dung khám.

import { getCaseForUser } from "../cases.js";
import { checkOcrDoctorAuth } from "../ocr/ocr-service.js";
// T131: file Word tải về dùng form BADT mới (màn hình xem trước vẫn dùng form cũ qua docx-builder.js)
import { buildBadtDocxBuffer } from "./badt-docx-builder.js";
import {
  buildSafeExportFilename,
  prepareWordTemplateData,
} from "./template-schema.js";

// Kiểm tra quyền bác sĩ theo ca khám, xác nhận trạng thái đã ký và tạo file Word (.docx) trên RAM
export async function exportApprovedCaseDocx({
  user,
  body,
  getCaseFn = getCaseForUser,
} = {}) {
  const authError = checkOcrDoctorAuth(user, "xuất hồ sơ Word");
  if (authError) {
    return authError;
  }

  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  if (!caseId) {
    return { status: 400, body: { error: "Mã ca khám không hợp lệ." } };
  }

  // Kiểm quyền xem ca khám bắt buộc qua hàm dùng chung getCaseForUser -> canViewCase
  const caseCheck = getCaseFn(user, caseId);
  if (caseCheck.status !== 200) {
    return { status: caseCheck.status, body: caseCheck.body };
  }

  const caseRecord = caseCheck.body.case;
  const prepared = prepareWordTemplateData({
    caseRecord,
    doctorUser: user,
    payload: body,
  });

  if (!prepared.ok) {
    return { status: prepared.status, body: { error: prepared.error } };
  }

  try {
    const buffer = await buildBadtDocxBuffer(prepared.data);
    return {
      status: 200,
      buffer,
      filename: buildSafeExportFilename(caseRecord.id),
    };
  } catch {
    return {
      status: 500,
      body: { error: "Không thể tạo file Word lúc này. Vui lòng thử lại." },
    };
  }
}
