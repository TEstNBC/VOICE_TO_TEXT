// Trạng thái "Số đo" của một ca: chỉ nằm trong bộ nhớ trang (không lưu database, không lưu trình duyệt, không log).
// Mỗi số là { value, source, at }; source = "nhap_tay" | "may_do" | "ghi_am". Chưa nhập thì null.

import { VIET_Y_PI_MERIDIANS } from "../merge/viet-y-extractor.js";

export const MEASURE_SOURCES = { nhap_tay: "gõ tay", may_do: "máy đo", ghi_am: "nghe từ mic" };

const bpSide = () => ({ sys: null, dia: null, hr: null });
const piSide = () => ({ pi: null, pr: null });

export function createEmptyMeasures() {
  return {
    bp: { left: bpSide(), right: bpSide() },
    spo2: null,
    thermals: { forehead: null, palm: null, sole: null },
    pi: Object.fromEntries(VIET_Y_PI_MERIDIANS.map((m) => [m.key, { left: piSide(), right: piSide(), wave: null }])),
  };
}

export const makeMeasure = (value, source = "nhap_tay", at = new Date().toISOString()) => ({ value, source, at });

export const getMeasure = (measures, path) => path.reduce((node, key) => node?.[key], measures ?? null) ?? null;

// Đặt (hoặc xoá khi entry = null) một số theo đường dẫn, ví dụ ["bp","left","sys"]; trả bản mới, không sửa bản cũ
export function setMeasure(measures, path, entry) {
  const base = measures ?? createEmptyMeasures();
  const put = (node, rest) => {
    if (rest.length === 0) return entry;
    const [head, ...tail] = rest;
    return { ...node, [head]: put(node?.[head], tail) };
  };
  return put(base, path);
}

// Có số nào trong nháp không (dùng để biết nháp có nguồn hay chưa)
export function hasAnyMeasure(measures) {
  const walk = (node) => (node && typeof node === "object" ? ("value" in node ? node.value !== null && node.value !== "" : Object.values(node).some(walk)) : typeof node === "string" && node !== "");
  return walk(measures);
}
