// Công cụ lay_anh_ghi_chu: trả tối đa 5 ảnh ghi chú viết tay (đã che thông tin) của một ca trong kho tạm.

import { CASE_INPUT, NO_REVIEW_NOTE, READ_ONLY, readFileSources } from "./shared.js";

export const layAnhGhiChu = {
  name: "lay_anh_ghi_chu",
  scope: "hsba:doc",
  caseArg: "required",
  config: {
    title: "Lấy ảnh ghi chú viết tay",
    description: `Trả tối đa 5 ảnh (hoặc PDF) ghi chú viết tay đã lưu tạm của một ca. ${NO_REVIEW_NOTE}`,
    inputSchema: CASE_INPUT,
    annotations: READ_ONLY,
  },
  run({ user, caseId }, deps) {
    return readFileSources({ user, caseId, kind: "ghi_chu", store: deps.tempStore });
  },
};
