// Khoảng số hợp lệ cho từng loại số đo. Đây là chặn gõ nhầm (ví dụ 365 thay vì 36,5), KHÔNG phải ngưỡng bệnh.

// [nhỏ nhất, lớn nhất, loại trừ giá trị nhỏ nhất?]
export const MEASURE_RANGES = {
  sys: [50, 300],
  dia: [20, 200],
  hr: [20, 250],
  pr: [20, 250],
  spo2: [50, 100],
  temp: [25, 45],
  pi: [0, 30, true], // lớn hơn 0 tới 30
};

// Tâm thu, tâm trương, nhịp tim, PR chỉ nhận số nguyên; SpO2, nhiệt độ, PI vẫn nhận số lẻ
const INTEGER_KINDS = new Set(["sys", "dia", "hr", "pr"]);

// Số hiện ra màn hình và nháp luôn dùng dấu phẩy thập phân
export const formatMeasure = (value) => (Number.isFinite(value) ? String(value).replace(".", ",") : "");

// Đọc chuỗi bác sĩ gõ (nhận dấu phẩy hoặc dấu chấm với loại số lẻ). Trả { status: "empty" | "ok" | "error", value }
export function parseMeasureInput(kind, raw) {
  const text = String(raw ?? "").trim();
  if (!text) return { status: "empty", value: null };
  const pattern = INTEGER_KINDS.has(kind) ? /^\d+$/ : /^\d+(?:[.,]\d{1,2})?$/;
  if (!pattern.test(text)) return { status: "error", value: null };
  const value = Number(text.replace(",", "."));
  const [min, max, excludeMin] = MEASURE_RANGES[kind];
  if (value > max || value < min || (excludeMin && value === min)) return { status: "error", value: null };
  return { status: "ok", value };
}

// Huyết áp của một tay chỉ hợp lệ khi tâm thu lớn hơn tâm trương
export const isBpPair = (sys, dia) => Number.isFinite(sys) && Number.isFinite(dia) && sys > dia;
