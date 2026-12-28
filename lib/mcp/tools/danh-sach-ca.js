// Công cụ danh_sach_ca: liệt kê mã ca của chính bác sĩ (listCasesForUser) và nguồn đã lưu tạm của từng ca.

import * as z from "zod";
import { listCasesForUser } from "../../cases.js";
import { listTempSources } from "../../temp-sources/temp-service.js";
import { summarizeTempSources } from "../../temp-sources/source-summary.js";
import { textResult } from "../guard.js";
import { NO_REVIEW_NOTE, READ_ONLY } from "./shared.js";

// Một dòng mô tả cho mỗi ca: chỉ mã ca, loại nguồn có/chưa và hạn xoá (không tên bệnh nhân, không tên tệp)
function describeCase(caseId, summary) {
  if (!summary) return `- ${caseId}: chưa đọc được kho tạm.`;
  if (!summary.hasAny) return `- ${caseId}: chưa có nguồn trong kho tạm.`;
  const yesNo = (flag) => (flag ? "có" : "chưa");
  return (
    `- ${caseId}: ảnh ghi chú ${summary.handwritingCount > 0 ? summary.handwritingCount : "chưa"}` +
    ` · phiếu XN ${yesNo(summary.labCount > 0)} · lời thoại ${yesNo(summary.hasTranscript)}` +
    ` · hạn xoá ${summary.earliestExpiresAt}` +
    (summary.isIncomplete ? " · bộ tệp chưa đủ, nhắc bác sĩ lưu lại" : "")
  );
}

export const danhSachCa = {
  name: "danh_sach_ca",
  scope: "hsba:doc",
  caseArg: "none",
  config: {
    title: "Danh sách ca của bác sĩ",
    description: `Liệt kê mã ca của bác sĩ đang kết nối và nguồn đã lưu tạm (ảnh ghi chú, phiếu XN, lời thoại), kèm hạn xoá. ${NO_REVIEW_NOTE}`,
    inputSchema: z.object({}),
    annotations: READ_ONLY,
  },
  async run({ user }, deps) {
    const listed = listCasesForUser(user);
    if (listed.status !== 200) return { status: "error", content: [] };
    const lines = [];
    for (const item of listed.body.cases) {
      const result = await listTempSources({ user, caseId: item.id, store: deps.tempStore });
      lines.push(describeCase(item.id, result.status === 200 ? summarizeTempSources(result.body.sources) : null));
    }
    if (lines.length === 0) return { status: "ok", content: textResult("Bác sĩ chưa có ca nào.") };
    return { status: "ok", content: textResult(`Các ca của bác sĩ:\n${lines.join("\n")}`) };
  },
};
