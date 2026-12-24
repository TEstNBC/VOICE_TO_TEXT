// Bản đồ ô số đo của tờ mẫu: paraId trong mẫu Word -> hàng và cột trong nháp.
// paraId chép từ TEMP_CELLS / PI_CELLS (lib/word-export/viet-y-tables-fill.js); test so từng ô để phát hiện lệch.

import { PI_MERIDIANS, TEMP_ZONES } from "../word-export/constants.js";

// Mỗi vùng nhiệt trong mẫu có 2 paraId: ô số đo (ở đây) và ô "YBS Nhận xét" (tự điền từ ghi chú, sửa qua cả ô 4d)
const TEMP_VALUE_CELLS = { head: "33254030", palm: "13118918", sole: "3970DBBA" };

export const PI_FIELDS = ["piLeft", "piRight", "prLeft", "prRight", "wave"];
const PI_FIELD_LABELS = ["PI (T)", "PI (P)", "PR (T)", "PR (P)", "Sóng / biên độ"];
const PI_VALUE_CELLS = {
  phoi: ["3CE86C37", "3B8C3BEB", "0DE37A38", "6AD473A2", "7364FE04"],
  tambao: ["7E5B1B41", "083179A3", "6D1420C7", "383A65D5", "336179D1"],
  daitrang: ["2A9EBC21", "26A4125C", "7F611B20", "4B5A944F", "6CF873F0"],
  cotim: ["7BD51230", "3827B9FE", "6717172B", "7BE0BAEA", "776F8B3B"],
  canty: ["1A5F5283", "55ED39AA", "08CA12F1", "4B455568", "3DEA56EA"],
  daday: ["6B36C480", "2F1D5059", "12A024E6", "24B458BC", "35BCDB38"],
  than: ["16F7D453", "3C992502", "5A2D81AF", "1ED50D1D", "6E64D2A5"],
  mat: ["6C16784D", "35121DC1", "130C51A7", "5AA533A8", "0EBB9285"],
};

const tempCells = TEMP_ZONES.map(({ key, label }) => [
  TEMP_VALUE_CELLS[key],
  { blockKey: "sec4d", rowKey: key, field: "temp", label: `Nhiệt lưu · ${label} (°C)` },
]);
const piCells = PI_MERIDIANS.flatMap(({ key, label }) =>
  PI_FIELDS.map((field, i) => [PI_VALUE_CELLS[key][i], { blockKey: "sec4e", rowKey: key, field, label: `${label} · ${PI_FIELD_LABELS[i]}` }]),
);

export const MEASURE_CELLS = Object.fromEntries([...tempCells, ...piCells]);
