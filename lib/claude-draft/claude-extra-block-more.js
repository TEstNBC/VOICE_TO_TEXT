// Mẫu chặn THÊM (T103) cho bản nháp Claude: kê/chỉnh thuốc kiểu mới, liều dạng chữ/viết tắt, nhãn chẩn đoán.
// Chỉ làm nhiều dòng bị bỏ hơn, không nới luật nào. Nhận văn bản đã bỏ dấu, chữ thường (normalizeNoAccent).
// Mẫu hẹp: cần cả động từ/nhãn lẫn tên thuốc/bệnh nhận diện được để tránh chặn nhầm "Đang dùng amlodipin".

import { DISEASE_NAMES } from "./claude-rx-patterns.js";
import { isRecognizedDrugName } from "../merge/bare-drug-order.js";

const DISEASE = `(?:${DISEASE_NAMES})\\b`;
const NW = "(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua)";
// Biệt dược bổ sung (chỉ dùng cho mẫu T103, không đổi danh sách chung)
const EXTRA_DRUGS = new Set(
  "smecta berberin oresol lopera motilium gaviscon phosphalugel bisolvon acemuc eugica tatanol".split(" "),
);
const isDrug = (w) => Boolean(w) && (isRecognizedDrugName(w) || EXTRA_DRUGS.has(w));

// 1) Động từ kê/chỉnh thuốc (1 từ hoặc 2 từ) + tối đa 2 từ đệm + tên thuốc
const ONE_VERBS = new Set(["ke", "cho", "nang", "ha", "bo", "thay"]);
const TWO_VERBS = new Set(["duy tri", "tiep tuc", "khoi dong", "khoi dau", "bat dau"]);
const FILLERS = new Set(["lieu", "thuoc", "them", "bot", "don", "doi", "dung", "uong", "sang"]);

function hasOrderVerbDrug(words) {
  for (let i = 0; i < words.length; i += 1) {
    let j = -1;
    if (ONE_VERBS.has(words[i])) j = i + 1;
    else if (TWO_VERBS.has(`${words[i]} ${words[i + 1]}`)) j = i + 2;
    if (j < 0) continue;
    // "bo"/"ha"/"cho" hay trùng từ thường: chỉ đệm "lieu"/"thuoc" cho các từ này
    const strict = words[i] === "bo" || words[i] === "ha" || words[i] === "cho";
    for (let skip = 0; skip < 2 && FILLERS.has(words[j]); skip += 1) {
      if (strict && skip === 0 && !["lieu", "thuoc", "them", "don"].includes(words[j])) break;
      j += 1;
    }
    if (isDrug(words[j])) return true;
  }
  return false;
}

// 2) "Amlodipin tăng lên/giảm liều", "Amlodipin tăng." (sau tên thuốc)
const DRUG_THEN_ADJUST = /^\s*(?:(?:da|duoc|se)\s+)?(?:tang|giam|nang|ha)(?:\s+(?:len|xuong|lieu|them|bot)\b|\s*(?:$|[.,;|[(]|\d))/;
// 3) Liều chữ ("năm trăm"), khi cần (PRN), đơn vị gói/chai/giọt... ngay sau tên thuốc
const WORD_DOSE = new RegExp(`^\\s*[:(-]?\\s*${NW}\\s+(?:tram(?!\\s*cam)|nghin|ngan)\\b`);
const PRN_AFTER = /^(?:[ ,]+[a-z]+){0,3}\s+khi\s+(?:sot|dau|ho|met|kho|huyet|can|buon|ngua|dau\s*dau)\b/;
const UNIT_AFTER = new RegExp(`^[\\s:(=-]{0,3}(?:[a-z]+\\s+){0,2}?(?:\\d+(?:[.,]\\d+)?|${NW})\\s*(?:goi|chai|giot|tuyp|nhat|ong|vien|ml|mg|mcg|g)\\b`);
const TIMES_AFTER = /^\s*[×✕✖]\s*\d/;

function hasDrugFollowedByDose(text) {
  for (const m of text.matchAll(/[a-z]+/g)) {
    if (!isDrug(m[0])) continue;
    const rest = text.slice(m.index + m[0].length, m.index + m[0].length + 80);
    if (DRUG_THEN_ADJUST.test(rest) || WORD_DOSE.test(rest) || PRN_AFTER.test(rest)) return true;
    if (UNIT_AFTER.test(rest) || TIMES_AFTER.test(rest)) return true;
  }
  return false;
}

// 4) Liều/tần suất viết tắt hoặc kiểu nói: q8h, bid, cách 8 giờ, xịt 2 nhát, hàm lượng 500, viên 500
const FREQ_RE = new RegExp(
  `(?<![a-z0-9])(?:q\\d{1,2}h|qd|bid|tid|qid|prn|qhs)(?![a-z0-9])|\\bcach\\s+(?:\\d+|${NW})\\s*(?:gio|tieng)\\b|` +
    `\\bham\\s*luong\\s*(?:la\\s*)?\\d|\\b(?:xit|phun|hit)\\s*(?:\\d+|${NW})\\s*(?:nhat|lan)\\b`,
);
const NOT_PILL_PREV = new Set(["nhap", "nam", "ra", "chuyen", "benh", "vao", "tai", "lien", "tuyen"]);

// "viên 500": chỉ tính khi đứng đầu dòng/sau dấu câu, hoặc dòng có tên thuốc (tránh "nhập viện 3 lần")
function hasPillCount(text, hasDrug) {
  for (const m of text.matchAll(/(?<![a-z])vien\s+\d/g)) {
    const before = text.slice(0, m.index).trimEnd();
    const prev = before.match(/[a-z]+$/)?.[0];
    if (prev && NOT_PILL_PREV.has(prev)) continue;
    if (!prev || hasDrug) return true;
  }
  return false;
}

// 5) Nhãn/cụm chẩn đoán: Đánh giá:, Nhận định:, Kết quả: <bệnh>, CĐSB/CĐXĐ, Tdõi, Không loại trừ, Bệnh cảnh
const DX_RE = new RegExp(
  `(?<![a-z0-9])(?:danh\\s*gia|nhan\\s*dinh)\\s*:\\s*[a-z]|` +
    `\\bket\\s*qua\\s*[:=-]\\s*(?:[a-z]+\\s+){0,2}${DISEASE}|` +
    `(?<![a-z0-9])(?:cdsb|cdxd|cdpb|tdoi|t\\.doi)(?![a-z0-9])|` +
    `\\b(?:khong|chua)\\s+(?:the\\s+)?loai\\s*tru\\b|\\bbenh\\s*canh\\b`,
);
// Mũi tên + bệnh hoặc thuốc ("=> viêm phổi", "→ amoxicillin"); không chặn "→ 120/80"
const ARROW = "(?:=>|->|→|⇒|➜|➔)\\s*(?:(?:nghi|co\\s*the|khong)\\s+)?";
const ARROW_DISEASE_RE = new RegExp(`${ARROW}${DISEASE}`);
function hasArrowDrug(text) {
  for (const m of text.matchAll(new RegExp(`${ARROW}([a-z]+)`, "g"))) if (isDrug(m[1])) return true;
  return false;
}
// "Kháng sinh amoxicillin" ở đầu dòng (nhãn nhóm thuốc + tên thuốc)
const CLASS_LABEL_RE = /^(?:khang\s*sinh|ha\s*sot|giam\s*dau)\s*[:-]?\s*([a-z]+)/;
function hasClassDrug(text) {
  const m = text.match(CLASS_LABEL_RE);
  return Boolean(m) && isDrug(m[1]);
}

export function isClaudeMoreBlocked(normText) {
  if (!normText) return false;
  const words = normText.match(/[a-z]+/g) ?? [];
  const hasDrug = words.some(isDrug);
  return (
    (hasDrug && (hasOrderVerbDrug(words) || hasDrugFollowedByDose(normText))) ||
    FREQ_RE.test(normText) ||
    hasPillCount(normText, hasDrug) ||
    DX_RE.test(normText) ||
    ARROW_DISEASE_RE.test(normText) ||
    hasArrowDrug(normText) ||
    hasClassDrug(normText)
  );
}
