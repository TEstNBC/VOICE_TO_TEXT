// Công cụ lay_phieu_xet_nghiem: trả ảnh hoặc PDF phiếu xét nghiệm (đã che thông tin) của một ca trong kho tạm.

import { CASE_INPUT, NO_REVIEW_NOTE, READ_ONLY, readFileSources } from "./shared.js";

export const layPhieuXetNghiem = {
  name: "lay_phieu_xet_nghiem",
  scope: "hsba:doc",
  caseArg: "required",
  config: {
    title: "Lấy phiếu xét nghiệm",
    description: `Trả ảnh hoặc PDF phiếu xét nghiệm đã lưu tạm của một ca. ${NO_REVIEW_NOTE}`,
    inputSchema: CASE_INPUT,
    annotations: READ_ONLY,
  },
  run({ user, caseId }, deps) {
    return readFileSources({ user, caseId, kind: "phieu_xn", store: deps.tempStore });
  },
};
