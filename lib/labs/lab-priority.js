// Hàm thuần tính % mức độ lệch, nhận diện chỉ số sát biên và phân nhóm/sắp xếp kết quả xét nghiệm cho UI bác sĩ.
// Xuất analyzeLabItem, partitionAndSortLabItems và splitLabSystemAndName; luôn tự tính lại cờ qua classifyLabValue.

import { LAB_BORDERLINE_BAND_RATIO } from "./constants.js";
import { parseLabNumber } from "./number-parser.js";
import { classifyLabValue, normalizeUnit, parseReferenceRange } from "./reference-range.js";

const EPS = 1e-12;

// Chuyển mức lệch thô sang cặp giá trị hữu hạn; chặn Infinity/NaN khi khoảng rất nhỏ hoặc số quá lớn
function toFiniteDeviation(raw) {
  return Number.isFinite(raw)
    ? { rawDeviation: raw, deviationPercent: Math.round(raw) }
    : { rawDeviation: null, deviationPercent: null };
}

// Tách tên chỉ số dạng "Hệ thống · Mục kiểm tra" thành nhãn nhóm phụ và tên chỉ số chính
export function splitLabSystemAndName(name) {
  if (typeof name !== "string") return { systemLabel: "", metricName: "" };
  const trimmed = name.trim();
  const sepIndex = trimmed.indexOf(" · ");
  if (sepIndex > 0) {
    const systemLabel = trimmed.slice(0, sepIndex).trim();
    const metricName = trimmed.slice(sepIndex + 3).trim();
    if (systemLabel && metricName) return { systemLabel, metricName };
  }
  return { systemLabel: "", metricName: trimmed };
}

// Tính chi tiết phân tích một dòng xét nghiệm kèm rawDeviation nội bộ để so thứ tự chính xác khi trùng số làm tròn
function computeLabAnalysis(item) {
  const safeItem = item && typeof item === "object" ? item : {};
  // Luôn tự tính lại cờ chuẩn để không tin cờ ngoài luồng gắn nhầm "normal" cho chỉ số ngoài ngưỡng
  const flag = classifyLabValue(safeItem);

  let deviationPercent = null, rawDeviation = null, isBorderline = false, borderlineSide = null, borderlineScore = null;

  const num = parseLabNumber(safeItem.value);
  const range = parseReferenceRange(safeItem.reference);
  const valUnit = normalizeUnit(safeItem.unit);
  const refUnit = normalizeUnit(safeItem.referenceUnit) || normalizeUnit(range?.unit);
  const unitMatched = !(refUnit && !valUnit) && !(valUnit && refUnit && valUnit !== refUnit);

  if (num !== null && range && unitMatched) {
    const { min, max } = range;
    if (min !== null && max !== null) {
      const span = max - min;
      if (span > 0) {
        if (flag === "high" && num > max) {
          ({ rawDeviation, deviationPercent } = toFiniteDeviation(((num - max) / span) * 100));
        } else if (flag === "low" && num < min) {
          ({ rawDeviation, deviationPercent } = toFiniteDeviation(((min - num) / span) * 100));
        } else if (flag === "normal" && num >= min && num <= max) {
          const margin = Math.min(num - min, max - num);
          const ratio = margin / span;
          if (ratio <= LAB_BORDERLINE_BAND_RATIO + EPS) {
            isBorderline = true;
            borderlineSide = max - num <= num - min ? "high" : "low";
            borderlineScore = Number(Math.max(0, 1 - ratio / LAB_BORDERLINE_BAND_RATIO).toFixed(4));
          }
        }
      } else if (span === 0) {
        if (flag === "normal" && num === min) {
          isBorderline = true;
          borderlineSide = "high";
          borderlineScore = 1;
        } else if ((flag === "high" || flag === "low") && Math.abs(min) > 0) {
          ({ rawDeviation, deviationPercent } = toFiniteDeviation((Math.abs(num - min) / Math.abs(min)) * 100));
        }
      }
    } else if (min !== null || max !== null) {
      const bound = max !== null ? max : min;
      const absBound = Math.abs(bound);
      if (absBound > 0) {
        const isOut = (flag === "high" && max !== null && num > bound) || (flag === "low" && min !== null && num < bound);
        if (isOut) {
          ({ rawDeviation, deviationPercent } = toFiniteDeviation((Math.abs(num - bound) / absBound) * 100));
        } else if (flag === "normal" && (max !== null ? num <= bound : num >= bound)) {
          const ratio = Math.abs(bound - num) / absBound;
          if (ratio <= LAB_BORDERLINE_BAND_RATIO + EPS) {
            isBorderline = true;
            borderlineSide = max !== null ? "high" : "low";
            borderlineScore = Number(Math.max(0, 1 - ratio / LAB_BORDERLINE_BAND_RATIO).toFixed(4));
          }
        }
      } else if (flag === "normal" && num === bound) {
        isBorderline = true;
        borderlineSide = max !== null ? "high" : "low";
        borderlineScore = 1;
      }
    }
  }

  return {
    analysis: { item, flag, deviationPercent, isBorderline, borderlineSide, borderlineScore },
    rawDeviation,
  };
}

// Phân tích một chỉ số xét nghiệm: cờ mức độ, % lệch ngoài ngưỡng và thông tin sát biên
export function analyzeLabItem(item) {
  return computeLabAnalysis(item).analysis;
}

// Phân nhóm chỉ số ưu tiên (lệch ngưỡng -> sát biên -> không so được) và nhóm bình thường ổn định (mặc định ẩn)
export function partitionAndSortLabItems(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const abnormal = [], borderline = [], unknown = [], normal = [];
  let highCount = 0, lowCount = 0;

  safeItems.forEach((item, index) => {
    const computed = computeLabAnalysis(item);
    const entry = { ...computed, index };
    const { flag, isBorderline } = computed.analysis;

    if (flag === "high" || flag === "low") {
      if (flag === "high") highCount += 1;
      else lowCount += 1;
      abnormal.push(entry);
    } else if (flag === "normal" && isBorderline) {
      borderline.push(entry);
    } else if (flag === "unknown") {
      unknown.push(entry);
    } else {
      normal.push(entry);
    }
  });

  // Sắp xếp nhóm bất thường theo mức lệch giảm dần; mục không tính được % đẩy xuống cuối nhóm, bằng nhau giữ thứ tự gốc
  abnormal.sort((a, b) => {
    const aHas = Number.isFinite(a.rawDeviation);
    const bHas = Number.isFinite(b.rawDeviation);
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    if (aHas && bHas && b.rawDeviation !== a.rawDeviation) return b.rawDeviation - a.rawDeviation;
    return a.index - b.index;
  });

  // Sắp xếp nhóm sát biên theo độ sát cận giảm dần; bằng nhau giữ thứ tự gốc
  borderline.sort((a, b) => {
    const diff = (b.analysis.borderlineScore ?? 0) - (a.analysis.borderlineScore ?? 0);
    return diff !== 0 ? diff : a.index - b.index;
  });

  const priorityItems = [...abnormal, ...borderline, ...unknown].map((entry) => entry.analysis);
  const normalItems = normal.map((entry) => entry.analysis);

  return {
    priorityItems,
    normalItems,
    counts: {
      total: safeItems.length,
      abnormalCount: abnormal.length,
      highCount,
      lowCount,
      borderlineCount: borderline.length,
      normalHiddenCount: normalItems.length,
      totalNormalCount: borderline.length + normalItems.length,
      unknownCount: unknown.length,
    },
  };
}
