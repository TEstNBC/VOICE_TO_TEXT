// Công cụ lay_khung_hsba: trả danh sách mục form Việt Y và khung bản nháp chuẩn lấy thẳng từ code (buildDraftSkeleton),
// không viết tay lại khung. Có ma_ca thì Mục 1 điền sẵn thông tin hành chính của ca (sau khi kiểm quyền).

import * as z from "zod";
import { DRAFT_BLOCK_TITLES } from "../../auto-draft/draft-sync.js";
import { buildDraftSkeleton } from "../../claude-draft/draft-format.js";
import {
  MAX_CLEAN_LEN,
  MAX_INPUT_LEN,
  MAX_LIST_ITEMS,
  MAX_LIST_ITEM_LEN,
} from "../../claude-draft/draft-service.js";
import { textResult } from "../guard.js";
import { NO_REVIEW_NOTE, READ_ONLY } from "./shared.js";

const fmt = (value) => value.toLocaleString("vi-VN");

// Quy tắc định dạng tóm tắt theo docs/02-ky-thuat/dinh-dang-nhap-claude.md; số giới hạn lấy từ hằng của T69
export function formatRules() {
  return [
    "Quy tắc khi gọi ghi_nhap_hsba:",
    "- Giữ nguyên đủ mọi dòng tiêu đề của khung dưới đây; thiếu tiêu đề sẽ bị từ chối.",
    "- Mục 1 do máy chủ tự điền; mọi dòng 'Mã ca khám:' phải đúng mã ca đang ghi.",
    "- Mục 5, Mục 6 và dòng 'YBS kết luận/nhận định' để nguyên cho bác sĩ điền.",
    "- Không ghi chẩn đoán, không kê đơn, không ghi liều hay tần suất thuốc (chỉ ghi tên thuốc đang dùng).",
    "- Gắn nhãn nguồn dạng [Nguồn: ghi chú] / [Nguồn: lời thoại] / [Nguồn: xét nghiệm] cuối dòng.",
    "- Chỗ đọc chưa chắc đưa vào cho_chua_chac; điều cần bác sĩ lưu ý đưa vào canh_bao.",
    `- ban_nhap tối đa ${fmt(MAX_INPUT_LEN)} ký tự, sau khi lọc tối đa ${fmt(MAX_CLEAN_LEN)} ký tự.`,
    `- cho_chua_chac và canh_bao: tối đa ${MAX_LIST_ITEMS} mục, mỗi mục tối đa ${MAX_LIST_ITEM_LEN} ký tự.`,
    "- Dòng không an toàn sẽ bị máy chủ bỏ và báo lại theo mục.",
  ].join("\n");
}

export const layKhungHsba = {
  name: "lay_khung_hsba",
  scope: "hsba:doc",
  caseArg: "optional",
  config: {
    title: "Lấy khung hồ sơ bệnh án",
    description: `Trả danh sách mục của form Việt Y và khung bản nháp chuẩn để điền. ma_ca không bắt buộc. ${NO_REVIEW_NOTE}`,
    inputSchema: z.object({
      ma_ca: z.string().max(32).optional().describe("Mã ca (không bắt buộc) để điền sẵn Mục 1"),
    }),
    annotations: READ_ONLY,
  },
  run({ caseRecord }) {
    const sections = Object.values(DRAFT_BLOCK_TITLES).map((title) => `- ${title}`).join("\n");
    const skeleton = buildDraftSkeleton(caseRecord ?? null);
    const text = `Các mục của form Việt Y:\n${sections}\n\n${formatRules()}\n\nKhung bản nháp chuẩn:\n${skeleton}`;
    return { status: "ok", content: textResult(text) };
  },
};
