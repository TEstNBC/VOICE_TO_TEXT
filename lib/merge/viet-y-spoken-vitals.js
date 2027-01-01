// Lấy ĐỀ XUẤT nhiệt độ (trán, lòng bàn tay, lòng bàn chân) và huyết áp hai tay từ lời bác sĩ nói.
// Chỉ nhận số khi câu nói rõ vị trí đo; nói lại thì lấy số sau và báo đã đổi.
// Kết quả chỉ là đề xuất: bác sĩ bấm xác nhận mới vào bệnh án (phần giao diện làm ở T127).

import { endsClause, parseFraction, parseNumberAt, tokenize } from "./viet-y-spoken-number.js";

// Số đứng ngay trước các từ này là tuổi/ngày/liều thuốc... chứ không phải số đo
const NOT_A_MEASURE = new Set(["tuổi", "ngày", "tháng", "tuần", "năm", "mg", "g", "ml", "viên", "lần", "phút", "giờ", "kg", "cm", "mcg", "gói", "ống"]);
const FILLER = new Set(["", "trái", "phải", "t", "p", "tay", "chân", "là", "khoảng", "đo", "được", "ở", "nhiệt", ":", "="]);
const fmt = (n) => String(n).replace(".", ",");

const THERMAL_ANCHORS = [
  { key: "forehead", words: ["trán"] },
  { key: "palm", words: ["lòng", "bàn", "tay"] },
  { key: "palm", words: ["bàn", "tay"] },
  { key: "sole", words: ["lòng", "bàn", "chân"] },
  { key: "sole", words: ["bàn", "chân"] },
];

const startsWith = (tokens, i, words) => words.every((w, k) => tokens[i + k]?.w === w);
// Bỏ các từ đệm giữa vị trí đo và con số; dừng nếu hết câu
function skipFiller(tokens, i) {
  while (i < tokens.length && FILLER.has(tokens[i].w) && !endsClause(tokens[i - 1])) i++;
  return i;
}

// Sau phần lẻ của nhiệt độ chỉ được là hết câu, đơn vị hoặc mốc đo kế tiếp; nếu không thì số lẻ có thể là từ khác ("36 độ hai bàn chân lạnh")
const AFTER_FRACTION_OK = new Set(["c", "và", "còn", "trán", "lòng", "huyết", "ha"]);

// Nhiệt độ: "36,5", "36 độ 2", "ba mươi sáu độ hai lăm", "ba mươi sáu độ rưỡi"; ngoài 34–42 °C hoặc đi kèm đơn vị khác thì bỏ
function readTemperature(tokens, i) {
  const n = parseNumberAt(tokens, i);
  if (!n) return null;
  let value = n.value, next = n.next;
  // Dấu phẩy hoặc dấu câu sau số là ranh giới: không đọc phần lẻ, không xét đơn vị của vế sau
  let boundary = endsClause(tokens[next - 1]);
  if (!boundary && !(n.raw && /[.,]/.test(n.raw))) {
    let j = next;
    if (["độ", "phẩy", "chấm"].includes(tokens[j]?.w)) j++;
    if (tokens[j]?.w === "rưỡi") { value += 0.5; next = j + 1; boundary = endsClause(tokens[j]); }
    else if (j > next && !endsClause(tokens[j - 1])) {
      const f = parseFraction(tokens, j);
      if (f?.bad) return null;
      if (f) {
        if (!endsClause(tokens[f.next - 1]) && tokens[f.next] && !AFTER_FRACTION_OK.has(tokens[f.next].w)) return null;
        value = Number(`${value}.${f.digits}`);
        next = f.next;
        boundary = endsClause(tokens[next - 1]);
      } else {
        next = j;
        boundary = endsClause(tokens[j - 1]);
      }
    }
  }
  if ((!boundary && NOT_A_MEASURE.has(tokens[next]?.w)) || value < 34 || value > 42) return null;
  return { value: Math.round(value * 100) / 100 };
}

// Huyết áp: "128 trên 82", "128/82", "một trăm hai mươi tám trên tám mươi hai"
function readBloodPressure(tokens, i) {
  const slash = tokens[i]?.w.match(/^(\d{2,3})\/(\d{2,3})$/);
  let sys, dia, next;
  if (slash) [sys, dia, next] = [Number(slash[1]), Number(slash[2]), i + 1];
  else {
    const a = parseNumberAt(tokens, i);
    if (!a || endsClause(tokens[a.next - 1]) || !["trên", "/"].includes(tokens[a.next]?.w)) return null;
    const b = parseNumberAt(tokens, a.next + 1);
    if (!b) return null;
    [sys, dia, next] = [a.value, b.value, b.next];
  }
  if ((!endsClause(tokens[next - 1]) && NOT_A_MEASURE.has(tokens[next]?.w)) || sys < 70 || sys > 260 || dia < 30 || dia > 150 || sys <= dia) return null;
  return { sys, dia, display: `${sys}/${dia}` };
}

// Tìm mốc huyết áp có nhãn tay: "huyết áp tay trái ..." hoặc "tay trái huyết áp ..."
// recentBp = true khi câu vừa có "huyết áp" ngay trước: cho phép nói tiếp "tay trái 128/82" không lặp lại từ huyết áp
function bpAnchor(tokens, i, recentBp) {
  const isBp = (k) => (tokens[k]?.w === "huyết" && tokens[k + 1]?.w === "áp") ? 2 : tokens[k]?.w === "ha" ? 1 : 0;
  const sideOf = (w) => (w === "trái" || w === "t" ? "left" : w === "phải" || w === "p" ? "right" : "");
  let len = isBp(i);
  if (len) {
    let k = i + len;
    while (["tay", "ở", "đo", "bên"].includes(tokens[k]?.w)) k++;
    const side = sideOf(tokens[k]?.w);
    return side ? { key: side === "left" ? "bpLeft" : "bpRight", next: k + 1 } : null;
  }
  if (tokens[i]?.w === "tay" && sideOf(tokens[i + 1]?.w) && (len = isBp(i + 2))) {
    return { key: sideOf(tokens[i + 1].w) === "left" ? "bpLeft" : "bpRight", next: i + 2 + len };
  }
  if (recentBp && tokens[i]?.w === "tay" && sideOf(tokens[i + 1]?.w)) return { key: sideOf(tokens[i + 1].w) === "left" ? "bpLeft" : "bpRight", next: i + 2 };
  return null;
}

// Đọc lời nói đã qua maskResidualPii; trả đề xuất cho từng chỉ số (null nếu chưa nghe được)
export function extractSpokenVitals(speechText) {
  const tokens = tokenize(speechText);
  const result = { forehead: null, palm: null, sole: null, bpLeft: null, bpRight: null };
  const keep = (key, found) => {
    if (!found) return;
    const prev = result[key];
    result[key] = { ...found, changed: Boolean(prev && prev.display !== found.display), previous: prev && prev.display !== found.display ? prev.display : "" };
  };
  let lastBpAt = -99;
  for (let i = 0; i < tokens.length; i++) {
    const bp = bpAnchor(tokens, i, i - lastBpAt <= 12);
    if (bp) {
      lastBpAt = i;
      keep(bp.key, readBloodPressure(tokens, skipFiller(tokens, bp.next)));
      i = bp.next - 1; // nhảy qua mốc để "tay trái" không thành mốc lần hai
      continue;
    }
    const th = THERMAL_ANCHORS.find((a) => startsWith(tokens, i, a.words));
    if (!th) continue;
    const last = i + th.words.length - 1;
    const r = endsClause(tokens[last]) ? null : readTemperature(tokens, skipFiller(tokens, last + 1));
    if (r) keep(th.key, { ...r, display: fmt(r.value) });
    i = last; // nhảy qua hết các từ của mốc để "bàn tay" trong "lòng bàn tay" không khớp lần hai
  }
  return result;
}
