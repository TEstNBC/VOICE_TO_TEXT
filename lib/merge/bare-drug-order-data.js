// Bảng dữ liệu (tên thuốc và hàm nhận tên thuốc, đuôi nhóm thuốc, động từ và regex hằng) cho bộ lọc câu dùng thuốc không ghi liều.
// Tách khỏi bare-drug-order.js để giữ tệp ngắn gọn, không import tệp nào khác (tránh vòng import).

// Danh sách tên thuốc và biệt dược thường gặp (chữ thường, không dấu; không giới hạn độ dài 6 chữ)
export const COMMON_DRUG_NAMES = new Set(
  (
    "insulin metformin amlodipin amlodipine paracetamol acetaminophen aspirin losartan " +
    "bisoprolol atorvastatin omeprazol omeprazole prednisolon prednisolone " +
    "methylprednisolon methylprednisolone dexamethason dexamethasone amoxicillin " +
    "gliclazid gliclazide glimepirid glimepiride glibenclamid glibenclamide " +
    "pioglitazon pioglitazone acarbose ibuprofen diclofenac meloxicam celecoxib " +
    "naproxen tramadol clopidogrel warfarin rivaroxaban apixaban heparin enoxaparin " +
    "candesartan furosemid furosemide spironolacton spironolactone hydrochlorothiazid " +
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

export function isRecognizedDrugName(word) {
  if (!word) return false;
  if (COMMON_DRUG_NAMES.has(word)) return true;
  if (word.length < 6) return false;
  return DRUG_SUFFIXES.some((suffix) => word.endsWith(suffix));
}

// Động từ dùng thuốc 1 từ và 2 từ; POST_DRUG_VERBS dùng cho thứ tự "<thuốc> ... tiêm/uống/dùng"
export const SINGLE_WORD_VERBS = new Set([
  "uong", "tiem", "dung", "truyen", "ngam", "xit", "boi", "nho", "them",
]);
export const TWO_WORD_VERBS = new Set(["bat dau", "doi sang", "chuyen sang"]);
export const POST_DRUG_VERBS = new Set(["tiem", "uong", "dung"]);

// Cụm ngữ cảnh xét nghiệm/dị ứng/chỉ số: nếu xuất hiện ở phần chen thì không coi là lệnh dùng thuốc
export const NON_ORDER_INTERVENING_PATTERN = /\b(?:xet nghiem|di ung|chi so|he so|nong do)\b/;

// Tách mệnh đề kèm giữ dấu phân cách để nhận diện liệt kê nhiều thuốc nối bằng "," hoặc "và"
export const CLAUSE_SPLIT_WITH_SEP = /([.!?;,\n]+|\b(?:va|nhung|con|ma)\b)/;
export const LIST_SEPARATOR_PATTERN = /^,+$|^va$/;

// Cụm tự khai/tiền sử bổ sung cho đường không có dữ liệu nguồn (A5)
export const EXTRA_SELF_REPORT_PATTERN =
  /\b(?:dang\s+tiem|dang\s+dung|co\s+uong|da\s+uong|van\s+uong)\b/;
