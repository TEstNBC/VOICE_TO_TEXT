// Phần dùng chung của các công cụ đọc: mô tả chung, annotations và hàm đọc ảnh/phiếu từ kho tạm.

import * as z from "zod";
import { readTempSources } from "../../temp-sources/temp-service.js";
import { buildFileBlocks, describeFiles, missingSourceText } from "../content-blocks.js";
import { textResult } from "../guard.js";

export const NO_REVIEW_NOTE = "Không duyệt, không xoá hồ sơ.";
export const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const CASE_INPUT = z.object({
  ma_ca: z.string().max(32).describe("Mã ca của bác sĩ, dạng CA-001"),
});

// Đọc các tệp (ảnh/PDF) của một loại nguồn và dựng khối MCP; thiếu nguồn trả câu nhắn (status missing)
export async function readFileSources({ user, caseId, kind, store }) {
  const result = await readTempSources({ user, caseId, kind, store });
  if (result.status !== 200) return { status: "error", content: [] };
  const sources = result.body.sources;
  if (sources.length === 0) return { status: "missing", content: textResult(missingSourceText(caseId, kind)) };

  const { blocks, skipped } = buildFileBlocks(sources, { caseId, kind });
  const expiresAt = sources.map((row) => row.expiresAt).sort()[0] ?? "";
  const summary = describeFiles({ caseId, kind, sentCount: blocks.length, skipped, expiresAt });
  return { status: "ok", content: [...textResult(summary), ...blocks] };
}
