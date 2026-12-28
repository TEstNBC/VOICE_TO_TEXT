// Mẫu chặn THÊM cho bản nháp Claude (T88 thu gọn). Chỉ được biến dòng "giữ" thành "bỏ":
// draft-line-filter.js chạy y nguyên mọi luật cũ trước, rồi mới gọi isClaudeExtraBlocked ở bước cuối.
// KHÔNG đưa các mẫu này vào lib/merge/pii-guard-patterns.js (bộ chung của AI gộp/A5 cần giữ tiền sử).
// Hàm nhận văn bản đã bỏ dấu, chữ thường (normalizeNoAccent).

import { DISEASE_NAMES } from "./claude-rx-patterns.js";
import { isRecognizedDrugName } from "../merge/bare-drug-order.js";
import { isClaudeMoreBlocked } from "./claude-extra-block-more.js";

const DISEASE = `(?:${DISEASE_NAMES})\\b`;
const NUMBER_WORD = "(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua)";
// Số kết thúc trọn vẹn (không lùi "12" thành "1" để lách điều kiện phía sau)
const NUM = `(?:\\d+(?:[.,]\\d+)?(?!\\d|[.,]\\d)|\\b${NUMBER_WORD}\\b)`;
const TIME_WORD = "(?:nam|thang|tuan|ngay|gio|tieng|hom|phut)\\b";

// 1) Nhãn kết luận/chẩn đoán/xử trí (cả viết tắt KL, K.L, CĐ, C.Đ, TD, T/d, Δ) + nội dung ngay sau
const LABEL_RE =
  /(?<![a-z0-9])(?:k\.?l|ket\s*luan|c\.?d|chan\s*doan|t[./]?d|xu\s*tri|δ)(?![a-z0-9])\s*[:.=-]?\s*[a-z]/;

// 2) Cụm suy đoán + tên bệnh: "phù hợp viêm phổi", "có lẽ viêm phổi", "hướng đến viêm phổi", "nghi ngờ lao"
const SPECULATIVE_RE = new RegExp(
  `\\b(?:phu\\s*hop|co\\s*le|huong\\s*(?:den|toi)|nghi|chan\\s*doan)\\s+` +
    `(?:(?:voi|la|bi|mac|ngo|nhieu|den|toi|chan\\s*doan)\\s+){0,3}${DISEASE}`,
);

// 3) "nay/hiện nay/giờ/đợt này/lần này/hôm nay + bị/mắc/chẩn đoán + bệnh", kể cả trong dòng Tiền sử.
// "5 năm nay bị ..." là mốc thời gian tiền sử nên không tính (main đang giữ, mẫu này không đụng tới)
const NOW_DISEASE_RE = new RegExp(
  `(?:\\b(?:hien(?:\\s*(?:nay|tai))?|gio|dot\\s*nay|lan\\s*nay|hom\\s*nay)|(?<!\\b(?:nam|thang|tuan|ngay)\\s)\\bnay)\\s+` +
    `(?:(?:da|van|lai|duoc|cung|dang)\\s+){0,2}(?:bi|mac|chan\\s*doan)\\s+(?:(?:lai|la|them)\\s+){0,2}${DISEASE}`,
);

// 4) Chỉnh thuốc: động từ + tối đa 2 từ đệm + tên thuốc ("tăng amlodipin", "giảm liều amlodipin", "chuyển sang losartan")
const ADJUST_VERBS = new Set(["tang", "giam", "doi", "ngung", "chuyen", "them"]);
const ADJUST_FILLERS = new Set(["lieu", "sang", "thuoc", "len", "xuong", "qua", "bot", "dung"]);

function hasDrugAdjust(normText) {
  const words = normText.match(/[a-z]+/g);
  if (!words) return false;
  for (let i = 0; i < words.length; i += 1) {
    let j;
    if (ADJUST_VERBS.has(words[i])) j = i + 1;
    else if (words[i] === "dung" && words[i + 1] === "han") j = i + 2;
    else continue;
    for (let skip = 0; skip < 2 && ADJUST_FILLERS.has(words[j]); skip += 1) j += 1;
    if (isRecognizedDrugName(words[j])) return true;
  }
  return false;
}

// 5) Liều dạng khác ngay sau tên thuốc (≤ 4 từ): "x 2 lần", "3 lần (trong ngày)", "1 v"/"1v", "x 2";
// hoặc số trần ngay sau tên thuốc ("Amoxicillin 500"). Không tính "2 lần hôm nay", "2 năm nay", "120/80", "38,5 độ"
const DOSE_FORM =
  `(?:(?:x\\s*)?${NUM}\\s*lan\\b(?!\\s*(?:nay|hom\\s*nay))|x\\s*\\d+(?!\\d)|\\d+\\s*v\\b)`;
const BARE_NUMBER = `\\d+(?:[.,]\\d+)?(?!\\d|[.,]\\d)(?!\\s*(?:\\/|%|°|mmhg|lan\\b|do\\b|tuoi\\b|${TIME_WORD}))`;
const DOSE_AFTER_DRUG_RE = new RegExp(`^\\s*(?:(?:\\S+\\s+){0,4}?${DOSE_FORM}|${BARE_NUMBER})`);
// Dấu câu giữa tên thuốc và liều coi như dấu cách; dấu chấm giữa hai chữ số (5.6) giữ nguyên
const DOSE_PUNCT_RE = /[:()=*[\]";|_<>~\-–—]|\.(?!\d)|(?<!\d)\./g;
// Giới hạn đoạn soát sau mỗi tên thuốc để thời gian tuyến tính với dòng rất dài
const WINDOW = 80;

function hasDrugWithOtherDose(normText) {
  const text = normText.replace(DOSE_PUNCT_RE, " ");
  for (const match of text.matchAll(/[a-z]+/g)) {
    if (!isRecognizedDrugName(match[0])) continue;
    const end = match.index + match[0].length;
    if (DOSE_AFTER_DRUG_RE.test(text.slice(end, end + WINDOW))) return true;
  }
  return false;
}

// Mẫu T88 gốc (giữ nguyên): dùng ở bước chặn thêm đầu tiên để kết quả không đổi so với trước T103
export function isClaudeExtraBlockedT88(normText) {
  if (!normText) return false;
  return (
    LABEL_RE.test(normText) ||
    SPECULATIVE_RE.test(normText) ||
    NOW_DISEASE_RE.test(normText) ||
    hasDrugAdjust(normText) ||
    hasDrugWithOtherDose(normText)
  );
}

// Dòng (hoặc bản ghép 2 dòng) khớp mẫu chặn thêm thì phải bỏ: mẫu T88 hoặc mẫu T103 (tệp con)
export function isClaudeExtraBlocked(normText) {
  return isClaudeExtraBlockedT88(normText) || isClaudeMoreBlocked(normText);
}
