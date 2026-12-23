// Các mẫu regex nhận diện liều thuốc (chạy trên văn bản đã bỏ dấu tiếng Việt, chữ thường).

// Mẫu liều kê đơn thuốc mới; "cho" chỉ tính khi kèm uống/tiêm/dùng/truyền hoặc tên thuốc + liều
export const DOSAGE_RX_PATTERN =
  /(?:\b(?:ke|dung|uong|tiem|truyen|nho|boi|toa)\b[^.\n]{0,40}?\b\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml)\s*(?:[/x×]\s*\d*\s*(?:ngay|lan)|moi\s*ngay)|\bngay\s+(?:uong|tiem)\s+\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml)\b|\b(?:ke|dung|uong|tiem|truyen|nho|boi|toa)\b[^.\n]{0,40}?\b\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|ug|iu|ui|giot)\b|\b(?:ke|toa|truyen)\b[^.\n]{0,40}?\b\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml)\b|\b(?:ke|dung|uong|tiem|truyen|nho|boi|toa)\b[^.\n]{0,60}?(?:moi\s*\d+\s*gio|\d+\s*lan\s*(?:\/\s*|moi\s*)?ngay|ngay\s*\d+\s*lan)|\bcho\s+(?:(?:benh\s*nhan|bn)\s+)?(?:uong|tiem|dung|truyen)\b[^.\n]{0,40}?\b\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml)\b|\bcho\s+(?:(?:benh\s*nhan|bn)\s+)?(?:[a-z][a-z0-9-]{2,}\s+){1,2}\d+(?:[.,]\d+)?\s*(?:mg|mcg|ug|iu|ui|giot)\b|\bcho\s+(?:(?:benh\s*nhan|bn)\s+)?(?!(?:them|vao|khoang|tam|hon|duoi|muoi|duong|nuoc|an|thuc|com|chao|sua|bot|rau|thit|ca)\b)[a-z][a-z0-9-]{3,}\s+\d+(?:[.,]\d+)?\s*g\b)/g;

// Con số: số thường hoặc chữ "một...mười", "nửa"; có thể là khoảng "2-3", "hai-ba", "1 đến 2", phân số "1/2"
const WORD_NUMBER = String.raw`(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua)(?![a-z])`;
const NUMBER = String.raw`(?:\d+(?:[.,]\d+)?|` + WORD_NUMBER + ")";
const AMOUNT = String.raw`(?:` + NUMBER + String.raw`(?:\s*(?:[-–/]|den(?![a-z]))\s*` + NUMBER + ")?)";
// "2 gói trà", "2 gói cà phê" là đồ uống, không phải liều thuốc
const PILL_UNITS = "lan\\s*\\/\\s*ngay|vien|goi(?!\\s+(?:tra|ca\\s*phe)(?![a-z]))|ong|v|mg(?!\\s*\\/\\s*d?l)|giot";
const ALL_UNITS = "lan\\s*\\/\\s*ngay|vien|ong|goi|v|ml|mg|g|mcg|ug|iu|ui|giot";
// Tối đa 4 từ chen giữa động từ và số ("uống thuốc hạ sốt paracetamol 2 viên"); "nhỏ hơn 5 mg" không phải liều
const GAP = String.raw`(?:(?!(?:hon|nhat)\b)[a-z][a-z0-9-]*\s+){0,4}`;

// Liều không kèm động từ "kê/cho". "ml" chỉ tính với tiêm/truyền để không chặn lời khuyên uống nước.
export const BARE_VERB_DOSE_PATTERN = new RegExp(
  String.raw`\b(?:(?:uong|ngam|tiem|truyen|nho|boi)\s+` + GAP + AMOUNT + String.raw`\s*(?:` + PILL_UNITS +
    String.raw`)|(?:tiem|truyen)\s+` + GAP + AMOUNT + String.raw`\s*ml)(?![a-z])`,
  "g",
);

const DOSAGE_QTY_PATTERN = new RegExp(
  String.raw`(?<![a-z0-9./-])` + AMOUNT + String.raw`\s*(?:` + ALL_UNITS + String.raw`)(?![a-z])`,
  "g",
);

// Chuẩn hoá để "2viên", "2 viên", "2v", "2 - 3 viên" so khớp được với nhau
function normalizeQuantities(text) {
  return text
    .replace(/(?<=[a-z])[-./](?=\d)/g, " ")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/(\d) ?den ?(?=\d)/g, "$1-")
    .replace(/(\d) ?([-–/]) ?(?=\d)/g, (m, digit, mark) => digit + (mark === "/" ? "/" : "-"))
    .replace(/(\d) (?=(?:lan|vien|ong|goi|v|ml|mg|g|mcg|ug|iu|ui|giot)(?![a-z]))/g, "$1")
    .replace(/(\d)v(?![a-z])/g, "$1vien");
}

// Lời tự khai chỉ được miễn khi mệnh đề có ĐÚNG MỘT cụm liều và từ tự khai đứng TRƯỚC cụm đó.
// "1 viên 2 lần/ngày" tính là một cụm: "lần/ngày" chỉ được đếm khi mệnh đề không có số lượng thuốc.
export function isSingleSelfReportedDose(clause, selfReportPattern) {
  const norm = normalizeQuantities(clause);
  const all = [...norm.matchAll(DOSAGE_QTY_PATTERN)];
  const amounts = all.filter((match) => !match[0].includes("lan"));
  const doses = amounts.length ? amounts : all;
  const selfReport = norm.match(selfReportPattern);
  if (doses.length !== 1 || !selfReport || selfReport.index >= doses[0].index) return false;
  // Sau cụm tự khai mà còn động từ dùng thuốc thứ hai ("đang uống X sẽ uống 10 mg") thì không phải tự khai
  const verbs = norm.slice(selfReport.index).match(/\b(?:uong|dung|tiem|ngam|truyen|nho|boi)\b/g) || [];
  return verbs.length <= 1;
}

// Kiểm tra các số liều thuốc (ví dụ "1 vien") có thật sự nằm trong dữ liệu nguồn đầu vào hay không
export function dosageQuantitiesPresentInInput(matchText, rawInputNorm) {
  if (!rawInputNorm) return false;
  const normInput = normalizeQuantities(rawInputNorm);
  const quantities = normalizeQuantities(matchText).match(DOSAGE_QTY_PATTERN);
  if (!quantities) return false;
  // So khớp trọn số và trọn đơn vị: "2 vien" không có trong "12 vien", "1/2 vien"; "5 g" không có trong "5 giot"
  return quantities.every((qty) =>
    new RegExp(`(?<![a-z0-9./-])` + qty.replace(/[./]/g, "\\$&") + "(?![a-z])").test(normInput),
  );
}

// Bản sao đúng hàm của main: mẫu liều cũ chỉ được miễn khi CẢ hàm này và hàm mới đều thấy số trong nguồn
const LEGACY_QTY_PATTERN = /\b\d+(?:[.,]\d+)?\s*(?:vien|ong|goi|ml|mg|g|mcg|ug|iu|ui|giot)\b/g;
export function legacyDosagePresentInInput(matchText, rawInputNorm) {
  if (!rawInputNorm) return false;
  const normInput = rawInputNorm.replace(/(\d),(\d)/g, "$1.$2");
  const quantities = matchText.replace(/(\d),(\d)/g, "$1.$2").match(LEGACY_QTY_PATTERN);
  if (!quantities || quantities.length === 0) return false;
  return quantities.every((qty) => normInput.includes(qty));
}
