// Tính cờ cao/thấp cho chỉ số xét nghiệm bằng hàm thuần, dùng chung cho server và phần tự ghép ở trình duyệt.

import { classifyLabValue } from "./reference-range.js";

// Gắn cờ mức độ bằng hàm thuần classifyLabValue; bỏ qua hoàn toàn mọi cờ có sẵn từ nguồn ngoài
export function attachComputedLabFlags(rawItems) {
  if (!Array.isArray(rawItems)) return [];

  return rawItems
    .filter((item) => item && typeof item === "object" && !Array.isArray(item))
    .map((item) => {
      const name = typeof item.name === "string" ? item.name.trim() : "";
      const value =
        typeof item.value === "string"
          ? item.value.trim()
          : typeof item.value === "number" && Number.isFinite(item.value)
            ? String(item.value)
            : "";
      const unit = typeof item.unit === "string" ? item.unit.trim() : "";
      const reference = typeof item.reference === "string" ? item.reference.trim() : "";

      return { name, value, unit, reference, flag: classifyLabValue({ value, unit, reference }) };
    });
}
