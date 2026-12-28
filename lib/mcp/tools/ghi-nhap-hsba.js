// Công cụ ghi_nhap_hsba: lưu (hoặc ghi đè) bản nháp HSBA chờ bác sĩ duyệt qua saveClaudeDraft của T69.
// Chỉ ghi bản nháp; không duyệt, không xoá, không đổi trạng thái ca. Dòng bị bỏ chỉ báo theo mục + số dòng.

import * as z from "zod";
import {
  MAX_INPUT_LEN,
  MAX_LIST_ITEMS,
  MAX_LIST_ITEM_LEN,
  saveClaudeDraft,
} from "../../claude-draft/draft-service.js";
import { textResult } from "../guard.js";
import { NO_REVIEW_NOTE } from "./shared.js";

// Đường dẫn mở tab "Nháp từ Claude" của ca trên trang làm việc của bác sĩ
export function draftLink(caseId) {
  return `/?ca=${encodeURIComponent(caseId)}&tab=claude`;
}

const stringList = z.array(z.string().max(MAX_LIST_ITEM_LEN)).max(MAX_LIST_ITEMS).default([]);

export const ghiNhapHsba = {
  name: "ghi_nhap_hsba",
  scope: "hsba:ghi-nhap",
  caseArg: "required",
  config: {
    title: "Ghi bản nháp hồ sơ bệnh án",
    description: `Lưu bản nháp HSBA theo khung lay_khung_hsba để bác sĩ duyệt; gọi lại sẽ ghi đè bản nháp cũ của ca. ${NO_REVIEW_NOTE}`,
    inputSchema: z.object({
      ma_ca: z.string().max(32).describe("Mã ca, dạng CA-001"),
      ban_nhap: z.string().max(MAX_INPUT_LEN).describe("Toàn văn bản nháp theo khung chuẩn"),
      cho_chua_chac: stringList.describe("Các chỗ đọc chưa chắc"),
      canh_bao: stringList.describe("Các điều cần bác sĩ lưu ý"),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  async run({ user, caseId, args }, deps) {
    const saved = await saveClaudeDraft({
      user,
      caseId,
      banNhap: args?.ban_nhap,
      choChuaChac: args?.cho_chua_chac ?? [],
      canhBao: args?.canh_bao ?? [],
      store: deps.draftStore,
    });
    // 400 của T69 là câu cố định (tên mục thiếu lấy từ khung code), không lặp lại nội dung bản nháp
    if (saved.status === 400) return { status: "invalid", content: textResult(String(saved.body?.error ?? "")) };
    if (saved.status !== 200) return { status: "error", content: [] };

    const removed = Array.isArray(saved.body.removed) ? saved.body.removed : [];
    const lines = [`Đã lưu bản nháp, chờ bác sĩ duyệt. Mở: ${draftLink(caseId)}`];
    if (removed.length > 0) {
      lines.push("Các dòng bị bỏ vì không an toàn (không lặp lại nội dung):");
      for (const entry of removed) lines.push(`- ${entry.section}: ${entry.count} dòng`);
    }
    return { status: "ok", content: textResult(lines.join("\n")) };
  },
};
