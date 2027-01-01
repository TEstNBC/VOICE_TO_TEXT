// Đọc số từ lời nói tiếng Việt: chữ số ("36,5", "128") và số bằng chữ ("ba mươi sáu", "một trăm hai mươi tám").
// Hàm thuần, chỉ dùng cho các đoạn đã có mốc rõ (vị trí đo) — không tự tìm số trong câu.

const DIGITS = { không: 0, một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9 };
// Từ chỉ đứng sau "mươi"/"mười": mốt = 1, tư = 4, lăm = 5
const AFTER_TENS = { mốt: 1, tư: 4, lăm: 5 };

// Tách câu thành từ; stop = từ đó kết thúc câu (có . ; ! ?) thì không đọc tiếp qua nó
export function tokenize(text) {
  return String(text ?? "").normalize("NFC").toLowerCase().split(/\s+/).filter(Boolean).map((raw) => ({
    w: raw.replace(/^[(["']+|[.,;:!?)\]"']+$/g, ""),
    stop: /[.;!?]$/.test(raw),
  }));
}

// Đọc một số nguyên bằng chữ (tới 999) từ vị trí i. Trả { value, next } hoặc null nếu không có
export function parseWordInt(tokens, i) {
  let total = 0, pending = null, used = 0, prev = "", lastStop = false;
  for (let k = i; k < tokens.length && !lastStop; k++) {
    const w = tokens[k].w;
    const d = DIGITS[w];
    if (d !== undefined && pending === null) pending = d;
    else if (AFTER_TENS[w] !== undefined && pending === null && (prev === "mươi" || prev === "mười")) pending = AFTER_TENS[w];
    else if (w === "trăm" && total === 0) total += (pending ?? 1) * 100, pending = null;
    else if (w === "mười" && pending === null) total += 10;
    else if (w === "mươi" && pending !== null) total += pending * 10, pending = null;
    else if ((w === "lẻ" || w === "linh") && pending === null && prev === "trăm") { /* "một trăm lẻ năm" */ }
    else break;
    used++;
    prev = w;
    lastStop = tokens[k].stop;
    if (k + 1 >= tokens.length || lastStop) { i = k + 1; break; }
    i = k + 1;
  }
  if (used === 0) return null;
  if (pending !== null) total += pending;
  return { value: total, next: i, raw: null };
}

// Đọc một số từ vị trí i: "36,5", "128", hoặc số bằng chữ. Trả { value, raw, next } (raw = chuỗi chữ số gốc nếu có)
export function parseNumberAt(tokens, i) {
  const tk = tokens[i];
  if (!tk) return null;
  if (/^\d+(?:[.,]\d+)?$/.test(tk.w)) return { value: Number(tk.w.replace(",", ".")), raw: tk.w, next: i + 1 };
  const r = parseWordInt(tokens, i);
  return r && { ...r, raw: null };
}
