// Bộ lọc phát hiện câu dùng thuốc không ghi liều (ví dụ "tiêm insulin", "uống metformin").
// Chạy trên văn bản đã bỏ dấu tiếng Việt, chữ thường; không import pii-and-rx-guard.js để tránh vòng import.

import {
  HISTORY_CONTEXT_PATTERN,
  NEGATION_CONTEXT_PATTERN,
  SELF_REPORT_PATTERN,
} from "./pii-guard-patterns.js";
import { hasNewOrderIntent } from "./new-order-intent.js";

import {
  COMMON_DRUG_NAMES,
  DRUG_SUFFIXES,
  isRecognizedDrugName,
  SINGLE_WORD_VERBS,
  TWO_WORD_VERBS,
  POST_DRUG_VERBS,
  NON_ORDER_INTERVENING_PATTERN,
  CLAUSE_SPLIT_WITH_SEP,
  LIST_SEPARATOR_PATTERN,
  EXTRA_SELF_REPORT_PATTERN,
} from "./bare-drug-order-data.js";

// Giữ nguyên export cũ cho các tệp đang import từ bare-drug-order.js
export { COMMON_DRUG_NAMES, DRUG_SUFFIXES, isRecognizedDrugName };

// Bỏ chữ "e" cuối ở cả hai bên để coi biến thể chính tả Anh/Việt như cùng một thuốc (amlodipine <-> amlodipin)
function stripTrailingE(word) {
  return word.endsWith("e") ? word.slice(0, -1) : word;
}

function extractSourceWordSet(rawInputNorm, doctorNoteNorm) {
  const set = new Set();
  for (const text of [rawInputNorm, doctorNoteNorm]) {
    if (!text) continue;
    const tokens = text.match(/[a-z0-9]+/g);
    if (!tokens) continue;
    for (const token of tokens) {
      set.add(stripTrailingE(token));
    }
  }
  return set;
}

// Tìm mọi tên thuốc gắn với động từ dùng thuốc trong 1 mệnh đề (tuyến tính O(n), không backtracking)
function findDrugOrdersInClause(words, carryFromPrevList) {
  const matched = [];
  if (carryFromPrevList && isRecognizedDrugName(words[0])) {
    matched.push(words[0]);
  }

  for (let i = 0; i < words.length; i += 1) {
    // T118: "ăn uống được" là tình trạng ăn uống, không phải lệnh dùng thuốc ("uống amlodipin")
    if (words[i] === "uong" && words[i - 1] === "an" && words[i + 1] === "duoc") continue;
    let vEnd = -1;
    if (SINGLE_WORD_VERBS.has(words[i])) {
      vEnd = i + 1;
    } else if (i + 1 < words.length && TWO_WORD_VERBS.has(`${words[i]} ${words[i + 1]}`)) {
      vEnd = i + 2;
    }

    // Thứ tự chuẩn: động từ + tối đa 4 từ chen bất kỳ + tên thuốc
    if (vEnd !== -1) {
      const limit = Math.min(words.length - 1, vEnd + 4);
      for (let j = vEnd; j <= limit; j += 1) {
        if (!isRecognizedDrugName(words[j])) continue;
        const between = words.slice(vEnd, j).join(" ");
        if (between && NON_ORDER_INTERVENING_PATTERN.test(between)) continue;
        matched.push(words[j]);
      }
    }

    // Thứ tự đảo: tên thuốc đứng trước "tiem / uong / dung" (tối đa 1 từ chen giữa)
    if (isRecognizedDrugName(words[i])) {
      const before = words.slice(Math.max(0, i - 2), i).join(" ");
      if (before && NON_ORDER_INTERVENING_PATTERN.test(before)) continue;
      const hasPostVerb =
        (i + 1 < words.length && POST_DRUG_VERBS.has(words[i + 1])) ||
        (i + 2 < words.length && POST_DRUG_VERBS.has(words[i + 2]));
      if (hasPostVerb) matched.push(words[i]);
    }
  }

  return matched;
}

// Kiểm tra văn bản đã bỏ dấu có chứa câu dùng thuốc không ghi liều trái phép hay không
export function hasUnauthorisedBareDrugOrder(normContent, rawInputNorm = "", doctorNoteNorm = "", newOrderIntent = hasNewOrderIntent) {
  if (typeof normContent !== "string" || !normContent) return false;
  const hasSource = Boolean(rawInputNorm || doctorNoteNorm);
  let sourceWords = null;
  const parts = normContent.split(CLAUSE_SPLIT_WITH_SEP);
  let carryFromPrevList = false;
  let prevWasExemptHistory = false;

  for (let idx = 0; idx < parts.length; idx += 2) {
    const clause = parts[idx];
    const sepAfter = idx + 1 < parts.length ? parts[idx + 1].trim() : "";
    const isListSepAfter = LIST_SEPARATOR_PATTERN.test(sepAfter);

    if (!clause.trim()) {
      if (!isListSepAfter) {
        carryFromPrevList = false;
        prevWasExemptHistory = false;
      }
      continue;
    }

    // Mệnh đề phủ định ("không uống aspirin") được miễn và ngắt chuỗi liệt kê
    if (NEGATION_CONTEXT_PATTERN.test(clause)) {
      carryFromPrevList = false;
      prevWasExemptHistory = false;
      continue;
    }

    const words = clause.match(/[a-z0-9]+/g);
    if (!words || words.length === 0) {
      carryFromPrevList = false;
      prevWasExemptHistory = false;
      continue;
    }

    // Đường không có dữ liệu nguồn (A5): miễn khi là tiền sử/tự khai và không có ý kê thêm
    const hasNewOrder = newOrderIntent(clause, normContent);
    const isExemptHistoryWithoutSource =
      !hasSource &&
      !hasNewOrder &&
      (HISTORY_CONTEXT_PATTERN.test(clause) ||
        SELF_REPORT_PATTERN.test(clause) ||
        EXTRA_SELF_REPORT_PATTERN.test(clause));

    const matchedDrugs = findDrugOrdersInClause(words, carryFromPrevList);
    // Chỉ nối miễn trừ cho phần liệt kê ("đang uống A, B"); có động từ riêng ("..., bắt đầu B") thì là ý mới
    const effectiveHistoryExempt = isExemptHistoryWithoutSource ||
      (carryFromPrevList && prevWasExemptHistory && !hasSource && !hasNewOrder && isRecognizedDrugName(words[0]));

    for (const drugName of matchedDrugs) {
      if (hasSource) {
        if (!sourceWords) {
          sourceWords = extractSourceWordSet(rawInputNorm, doctorNoteNorm);
        }
        if (sourceWords.has(stripTrailingE(drugName))) continue;
      }
      if (effectiveHistoryExempt) continue;
      return true;
    }

    if (isListSepAfter && matchedDrugs.length > 0) {
      carryFromPrevList = true;
      prevWasExemptHistory = effectiveHistoryExempt;
    } else {
      carryFromPrevList = false;
      prevWasExemptHistory = false;
    }
  }
  return false;
}
