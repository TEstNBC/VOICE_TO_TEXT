// Đọc số từ lời nói tiếng Việt: chữ số ("36,5", "128") và số bằng chữ ("ba mươi sáu", "một trăm hai", "một trăm ba lăm").
// Hàm thuần, chỉ dùng cho các đoạn đã có mốc rõ (vị trí đo) — không tự tìm số trong câu.

const DIGITS = { không: 0, một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9 };
// Từ chỉ đứng ở hàng đơn vị sau hàng chục: mốt = 1, tư = 4, lăm = 5
const AFTER_TENS = { mốt: 1, tư: 4, lăm: 5 };
const NUM_WORDS = new Set([...Object.keys(DIGITS), ...Object.keys(AFTER_TENS), "mười", "mươi", "trăm", "rưỡi"]);
const unitAfterTens = (w) => (DIGITS[w] > 0 ? DIGITS[w] : AFTER_TENS[w] ?? null);

// Kiểm tra một token có phải là số (chữ số, cặp huyết áp a/b hoặc từ chỉ số) không
export const isNumberToken = (w) => Boolean(w) && (/^\d+(?:[.,/]\d+)?$/.test(w) || NUM_WORDS.has(w));

// Danh sách đơn vị biết rõ cho phép tách khi viết liền với chữ số; chữ lạ dính liền ("35li", "36h30") giữ nguyên để trả null
const KNOWN_GLUED_UNITS = "mmhg|milimét|milimet|mm|cm|mcg|mg|ml|kg|g|tuổi|ngày|tháng|tuần|năm|viên|lần|phút|giờ|gói|ống|tiếng|giây|phần|h";
const GLUED_UNIT_RE = new RegExp(`(\\d)(${KNOWN_GLUED_UNITS})(?![\\p{L}\\d])`, "gu");

// Tách đơn vị biết rõ viết liền với số ("128/82mmHg", "36,5độ", "36°5", "36°C5", "36°rưỡi", "40%") rồi chia từ.
// stop = kết thúc câu (. ; ! ?), comma = có dấu phẩy sau từ. Cả hai đều là ranh giới vế.
export function tokenize(text) {
  const spaced = String(text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/(\d)(℃|°c|°)(\d+(?![\p{L}\d])|rưỡi(?![\p{L}\d]))/gu, "$1 $2 $3")
    .replace(/(\d)(℃|°c|°|oc|c|%)(?![\p{L}\d])/gu, "$1 $2")
    .replace(/(\d)(độ)(c)(\d+(?![\p{L}\d])|rưỡi(?![\p{L}\d]))/gu, "$1 $2 $3 $4")
    .replace(/(\d)(độ)(c(?![\p{L}\d])|\d+(?![\p{L}\d])|rưỡi(?![\p{L}\d]))/gu, "$1 $2 $3")
    .replace(/(\d)(độ)(?![\p{L}\d])/gu, "$1 $2")
    .replace(GLUED_UNIT_RE, "$1 $2");
  return spaced.split(/\s+/).filter(Boolean).map((raw) => ({
    w: raw.replace(/^[(["']+|[.,;:!?)\]"']+$/g, ""),
    stop: /[.;!?]$/.test(raw),
    comma: /,$/.test(raw),
  }));
}

export const endsClause = (token) => Boolean(token?.stop || token?.comma);

// Đọc một số nguyên bằng chữ (tới 999) từ vị trí i. Trả { value, next } hoặc null nếu không có.
// Sau "trăm", một chữ số đứng liền không có "lẻ"/"linh" hay "mươi" là hàng chục ("một trăm hai" = 120, "một trăm ba lăm" = 135).
export function parseWordInt(tokens, i) {
  const word = (idx) => tokens[idx]?.w;
  const stopAt = (idx) => endsClause(tokens[idx]);
  let k = i;
  let total = 0;

  // 1) Phần hàng trăm ("trăm", "một trăm", "hai trăm"...)
  let hasHundred = false;
  if (word(k) === "trăm") {
    total = 100;
    hasHundred = true;
    k++;
  } else if (DIGITS[word(k)] > 0 && !stopAt(k) && word(k + 1) === "trăm") {
    total = DIGITS[word(k)] * 100;
    hasHundred = true;
    k += 2;
  }

  if (hasHundred) {
    if (stopAt(k - 1) || k >= tokens.length) return { value: total, next: k };
    const w = word(k);
    if (w === "lẻ" || w === "linh") {
      // Sau "lẻ"/"linh" không đọc được chữ số 1..9 thì hủy cả số, không cắt thành 100
      if (!stopAt(k) && DIGITS[word(k + 1)] > 0) return { value: total + DIGITS[word(k + 1)], next: k + 2 };
      return null;
    }
    if (w === "không" && !stopAt(k) && DIGITS[word(k + 1)] > 0) {
      return { value: total + DIGITS[word(k + 1)], next: k + 2 };
    }
    if (w === "mốt") return { value: total + 10, next: k + 1 };
    if (w === "rưỡi") return { value: total + 50, next: k + 1 };
    if (w === "mười" || w === "tư") {
      total += w === "mười" ? 10 : 40;
      k++;
      const u = !stopAt(k - 1) ? unitAfterTens(word(k)) : null;
      if (u !== null) { total += u; k++; }
      return { value: total, next: k };
    }
    if (DIGITS[w] > 0) {
      total += DIGITS[w] * 10;
      k++;
      if (!stopAt(k - 1)) {
        if (word(k) === "mươi") {
          k++;
          const u = !stopAt(k - 1) ? unitAfterTens(word(k)) : null;
          if (u !== null) { total += u; k++; }
        } else {
          const u = unitAfterTens(word(k));
          if (u !== null) {
            if (!stopAt(k) && word(k + 1) === "mươi") return null;
            total += u;
            k++;
          }
        }
      }
      return { value: total, next: k };
    }
    return { value: total, next: k };
  }

  // 2) Số dưới 100 ("mười lăm", "ba mươi sáu", "tám mươi lăm", "tám lăm")
  const w0 = word(k);
  if (w0 === "mười") {
    total = 10;
    k++;
    const u = !stopAt(k - 1) ? unitAfterTens(word(k)) : null;
    if (u !== null) { total += u; k++; }
    return { value: total, next: k };
  }
  if (DIGITS[w0] !== undefined) {
    const d = DIGITS[w0];
    k++;
    if (d > 0 && !stopAt(k - 1)) {
      if (word(k) === "mươi") {
        total = d * 10;
        k++;
        const u = !stopAt(k - 1) ? unitAfterTens(word(k)) : null;
        if (u !== null) { total += u; k++; }
        return { value: total, next: k };
      }
      if (d >= 2) {
        const u = unitAfterTens(word(k));
        if (u !== null) {
          // Hai chữ số rút gọn theo sau là "mươi" (ví dụ "bảy tám mươi") là khoảng số -> hủy cả số
          if (!stopAt(k) && word(k + 1) === "mươi") return null;
          // "ba bốn" (3-4), "ba năm" (3 năm) không đọc rút gọn thành 34, 35
          if (d === 3 && (word(k) === "bốn" || word(k) === "năm")) return { value: d, next: k };
          return { value: d * 10 + u, next: k + 1 };
        }
      }
    }
    return { value: d, next: k };
  }
  return null;
}

// Đọc một số từ vị trí i: "36,5", "128", hoặc số bằng chữ. Trả { value, raw, next } (raw = chuỗi chữ số gốc nếu có)
export function parseNumberAt(tokens, i) {
  const tk = tokens[i];
  if (!tk) return null;
  if (/^\d+(?:[.,]\d+)?$/.test(tk.w)) return { value: Number(tk.w.replace(",", ".")), raw: tk.w, next: i + 1 };
  const r = parseWordInt(tokens, i);
  return r && { ...r, raw: null };
}

// Đọc phần lẻ sau "độ" hoặc phần lẻ rút gọn bằng chữ: "2", "25", "hai", "hai lăm".
// Trả { digits, next }, null hoặc { bad: true } (quá 2 chữ số). "không" không tính để "36 độ không sốt" không thành 36,0x.
export function parseFraction(tokens, i, wordOnly = false) {
  const first = tokens[i]?.w;
  if (!wordOnly && /^\d{1,2}$/.test(first ?? "")) return { digits: first, next: i + 1 };
  if (!wordOnly && /^\d{3,}$/.test(first ?? "")) return { digits: "", bad: true, next: i + 1 };
  let digits = "";
  let k = i;
  while (k < tokens.length && digits.length < 3) {
    const w = tokens[k].w;
    const d = w === "không" ? undefined : DIGITS[w] ?? (digits ? AFTER_TENS[w] : undefined);
    if (d === undefined) break;
    digits += d;
    k++;
    if (endsClause(tokens[k - 1])) break;
  }
  if (!digits) return null;
  return digits.length <= 2 ? { digits, next: k } : { digits: "", bad: true, next: k };
}
