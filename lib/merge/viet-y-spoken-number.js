// Đọc số từ lời nói tiếng Việt: chữ số ("36,5", "128") và số bằng chữ ("ba mươi sáu", "một trăm hai mươi tám").
// Hàm thuần, chỉ dùng cho các đoạn đã có mốc rõ (vị trí đo) — không tự tìm số trong câu.

const DIGITS = { không: 0, một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9 };
// Từ chỉ đứng sau "mươi"/"mười": mốt = 1, tư = 4, lăm = 5
const AFTER_TENS = { mốt: 1, tư: 4, lăm: 5 };

// Tách câu thành từ. stop = kết thúc câu (. ; ! ?), comma = có dấu phẩy sau từ.
// Cả hai đều là ranh giới: số không được đọc tiếp sang từ sau đó
export function tokenize(text) {
  return String(text ?? "").normalize("NFC").toLowerCase().split(/\s+/).filter(Boolean).map((raw) => ({
    w: raw.replace(/^[(["']+|[.,;:!?)\]"']+$/g, "").replace(/°c?$/, ""),
    stop: /[.;!?]$/.test(raw),
    comma: /,$/.test(raw),
  }));
}

export const endsClause = (token) => Boolean(token?.stop || token?.comma);

// Đọc một số nguyên bằng chữ (tới 999) từ vị trí i. Trả { value, next } hoặc null nếu không có
export function parseWordInt(tokens, i) {
  let total = 0, pending = null, prev = "", k = i;
  for (; k < tokens.length; k++) {
    const w = tokens[k].w;
    if (DIGITS[w] !== undefined && pending === null) pending = DIGITS[w];
    else if (AFTER_TENS[w] !== undefined && pending === null && (prev === "mươi" || prev === "mười")) pending = AFTER_TENS[w];
    else if (w === "trăm" && total === 0) { total += (pending ?? 1) * 100; pending = null; }
    else if (w === "mười" && pending === null) total += 10;
    else if (w === "mươi" && pending !== null) { total += pending * 10; pending = null; }
    else if ((w === "lẻ" || w === "linh") && pending === null && prev === "trăm") { /* "một trăm lẻ năm" */ }
    else break;
    prev = w;
    if (endsClause(tokens[k])) { k++; break; }
  }
  if (k === i) return null;
  return { value: total + (pending ?? 0), next: k };
}

// Đọc một số từ vị trí i: "36,5", "128", hoặc số bằng chữ. Trả { value, raw, next } (raw = chuỗi chữ số gốc nếu có)
export function parseNumberAt(tokens, i) {
  const tk = tokens[i];
  if (!tk) return null;
  if (/^\d+(?:[.,]\d+)?$/.test(tk.w)) return { value: Number(tk.w.replace(",", ".")), raw: tk.w, next: i + 1 };
  const r = parseWordInt(tokens, i);
  return r && { ...r, raw: null };
}

// Đọc phần lẻ sau "độ": "2", "25", "hai", "hai lăm". Trả { digits: "25", next }, null (không có phần lẻ) hoặc { bad: true } (quá 2 chữ số).
// Từ "không" không tính là chữ số lẻ để "36 độ không sốt" không thành 36,0x
export function parseFraction(tokens, i) {
  const first = tokens[i]?.w;
  if (/^\d{1,2}$/.test(first ?? "")) return { digits: first, next: i + 1 };
  let digits = "", k = i;
  while (k < tokens.length && digits.length < 3) {
    const w = tokens[k].w;
    const d = w === "không" ? undefined : DIGITS[w] ?? (digits ? AFTER_TENS[w] : undefined);
    if (d === undefined) break;
    digits += d;
    k++;
    if (endsClause(tokens[k - 1])) break;
  }
  if (!digits) return null;
  return digits.length <= 2 ? { digits, next: k } : { digits: "", bad: true, next: k }; // quá 2 chữ số: không đoán
}
