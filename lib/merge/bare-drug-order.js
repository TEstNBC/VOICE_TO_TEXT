// Bộ lọc phát hiện câu dùng thuốc không ghi liều (ví dụ "tiêm insulin", "uống metformin").
// Chạy trên văn bản đã bỏ dấu tiếng Việt, chữ thường; không import pii-and-rx-guard.js để tránh vòng import.

import {
  HISTORY_CONTEXT_PATTERN,
  NEGATION_CONTEXT_PATTERN,
  NEW_ORDER_PATTERN,
  SELF_REPORT_PATTERN,
} from "./pii-guard-patterns.js";

// Danh sách tên thuốc và biệt dược thường gặp (chữ thường, không dấu; không giới hạn độ dài 6 chữ)
export const COMMON_DRUG_NAMES = new Set(
  (
    "insulin metformin amlodipin amlodipine paracetamol acetaminophen aspirin losartan " +
    "bisoprolol atorvastatin omeprazol omeprazole prednisolon prednisolone " +
    "methylprednisolon methylprednisolone dexamethason dexamethasone amoxicillin " +
    "gliclazid gliclazide glimepirid glimepiride glibenclamid glibenclamide " +
    "pioglitazon pioglitazone acarbose ibuprofen diclofenac meloxicam celecoxib " +
    "naproxen tramadol clopidogrel warfarin rivaroxaban apixaban heparin enoxaparin " +
    "furosemid furosemide spironolacton spironolactone hydrochlorothiazid " +
    "hydrochlorothiazide indapamid indapamide digoxin amiodaron amiodarone " +
    "nitroglycerin isosorbid isosorbide trimetazidin trimetazidine fenofibrat " +
    "fenofibrate ezetimib ezetimibe salbutamol budesonid budesonide montelukast " +
    "theophyllin theophylline cetirizin cetirizine loratadin loratadine fexofenadin " +
    "fexofenadine desloratadin desloratadine cefuroxim cefuroxime cefixim cefixime " +
    "ceftriaxon ceftriaxone cefazolin cephalexin cefalexin metronidazol metronidazole " +
    "doxycyclin doxycycline augmentin famotidin famotidine domperidon domperidone " +
    "loperamid loperamide diosmectit diosmectite sucralfat sucralfate allopurinol " +
    "colchicin colchicine febuxostat levothyroxin levothyroxine methimazol methimazole " +
    "carbamazepin carbamazepine gabapentin pregabalin diazepam amitriptylin " +
    "amitriptyline sertralin sertraline " +
    // Tên biệt dược thường gặp (gồm cả từ dưới 6 chữ như tiffy)
    "panadol efferalgan hapacol decolgen tiffy glucophage diamicron januvia concor " +
    "coversyl lipitor crestor nexium voltaren plavix lantus mixtard ventolin medrol"
  ).split(" "),
);

// Đuôi nhận diện nhóm thuốc (chỉ áp cho từ dài tối thiểu 6 chữ)
export const DRUG_SUFFIXES = [
  "pril", "sartan", "statin", "olol",
  "dipin", "dipine", "prazol", "prazole",
  "cillin", "mycin", "floxacin", "gliptin", "gliflozin",
];

// Động từ dùng thuốc 1 từ và 2 từ; POST_DRUG_VERBS dùng cho thứ tự "<thuốc> ... tiêm/uống/dùng"
const SINGLE_WORD_VERBS = new Set([
  "uong", "tiem", "dung", "truyen", "ngam", "xit", "boi", "nho", "them",
]);
const TWO_WORD_VERBS = new Set(["bat dau", "doi sang", "chuyen sang"]);
const POST_DRUG_VERBS = new Set(["tiem", "uong", "dung"]);

// Cụm ngữ cảnh xét nghiệm/dị ứng/chỉ số: nếu xuất hiện ở phần chen thì không coi là lệnh dùng thuốc
const NON_ORDER_INTERVENING_PATTERN = /\b(?:xet nghiem|di ung|chi so|he so|nong do)\b/;

// Tách mệnh đề kèm giữ dấu phân cách để nhận diện liệt kê nhiều thuốc nối bằng "," hoặc "và"
const CLAUSE_SPLIT_WITH_SEP = /([.!?;,\n]+|\b(?:va|nhung|con|ma)\b)/;
const LIST_SEPARATOR_PATTERN = /^,+$|^va$/;

// Cụm tự khai/tiền sử bổ sung cho đường không có dữ liệu nguồn (A5)
const EXTRA_SELF_REPORT_PATTERN =
  /\b(?:dang\s+tiem|dang\s+dung|co\s+uong|da\s+uong|van\s+uong)\b/;

export function isRecognizedDrugName(word) {
  if (!word) return false;
  if (COMMON_DRUG_NAMES.has(word)) return true;
  if (word.length < 6) return false;
  return DRUG_SUFFIXES.some((suffix) => word.endsWith(suffix));
}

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
export function hasUnauthorisedBareDrugOrder(normContent, rawInputNorm = "", doctorNoteNorm = "") {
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
    const hasNewOrder = NEW_ORDER_PATTERN.test(clause);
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
