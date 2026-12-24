// Test T47 phần B: cách ghi thật của bước đọc chữ viết tay, trường ngày khác và tiêu đề lịch hẹn. Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { extractExamDate } from "../lib/merge/viet-y-exam-date.js";

const X = "24/12/2026";
const D = `Ngày khám: ${X}`;

const ACCEPTED = [
  `Ngày khám: (viết tay) ${X}`,
  `Ngày khám - (viết tay) ${X}`,
  `**Ngày khám:** (viết tay) ${X}`,
  `Ngày khám | (viết tay) ${X}`,
  `Ngày khám: (viết tay) ngày 24 tháng 12 năm 2026`,
  D + " (mực xanh)",
  D + " (viết tay)",
  `Ngày khám (viết tay): ${X}`,
  D + "\nNgày khám trước: 01/12/2026",
  "Ngày khám trước: 01/12/2026\n" + D,
  D + "\nNgày khám lại: 31/12/2026",
  D + "\nHẹn ngày khám: 31/12/2026",
  D + ", ngày khám trước: 01/12/2026",
  D + " lúc 8h",
  D + " - 08:30",
  D + " (08:30)",
  D + " (Thứ Năm)",
  `Ngày khám: 08:30, ${X}`,
  `Ngày khám: 08:30 - ${X}`,
  "1. " + D,
  "1/ " + D,
  "# " + D,
  "Phiếu tái khám\n" + D,
  "Đau vai cũ\n" + D,
  D + ", hẹn tái khám 31/12/2026",
  `Ngày khám: 2026-12-24`,
  D + " 08:30",
];

const BLANK = [
  "Hẹn khám lại\n" + D,
  "Lịch khám lại:\n" + D,
  "Hẹn lần sau\n" + D,
  "Hẹn tái khám (mang theo phiếu)\n" + D,
  "Lịch hẹn: 31/12/2026\n" + D,
  "Hồ sơ cũ\n" + D,
  D + ", đây là lần khám trước",
  D + ", bệnh nhân báo sai",
  D + ". Đây là lịch hẹn",
  D + " (viết tay) (sai)",
  `Ngày khám trước: ${X}`,
  `Ngày khám trước: (viết tay) ${X}`,
  `Ngày khám lại: ${X}`,
  `Hẹn ngày khám: ${X}`,
  D + " (sai)",
  D + " - 25/12/2026",
  D + "\nNgày khám: 25/12/2026",
  D + "\nNgày khám: 25/12/2026 (sai)",
  `Ngày khám lần sau: ${X}`,
  `Ngày khám: (viết tay) 24/12/202?`,
  "Ngày khám: 08:30",
];

describe("T47 — ngày khám: cách ghi thường gặp", () => {
  for (const text of ACCEPTED) test(`nhận: ${JSON.stringify(text)}`, () => assert.equal(extractExamDate([text]), X));
  for (const text of BLANK) test(`để trống: ${JSON.stringify(text)}`, () => assert.equal(extractExamDate([text]), ""));
});
