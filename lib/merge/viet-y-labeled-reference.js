// Nhận số có nhãn "(tham chiếu)" NGAY SAU (trên văn bản đã che PII) để liệt kê cho bác sĩ so sánh.
// Không xóa số khỏi văn bản đo: chỉ tạo bản đổi chữ số và bản bỏ cả dòng để viet-y-measured-merge.js đối chiếu.
import { HALF_CUT_RE, isCleanGap, resolveKind, TAIL_UNIT_RE, VALUE_RE } from "./viet-y-labeled-reference-value.js";

// Ngoặc chỉ được gồm đúng cụm "tham chiếu" (xét sau khi bỏ dấu); "(BT)", "(viết tay)"... không tính
const LABEL_WORDS_RE = /^(?:(?:(?:so|gia tri|chi so) )?tham chieu|ref|reference)$/;
const PAREN_RE = /\(([^()\n]{0,40})\)/g;
const WINDOW = 80;

// Từ khóa chỉ số; kind rỗng là chất khác (không phải 4a–4d)
const KIND_KEYWORDS = [
  ["bp", "Áp\\s*huyết|Huyết\\s*áp|HA(?![\\p{L}])"],
  ["hr", "Nhịp\\s*tim|Nhịp\\s*mạch|Mạch|HR(?![\\p{L}])"],
  ["spo2", "SpO[2₂]"],
  ["phUrine", "pH\\s*nước\\s*tiểu|nước\\s*tiểu\\s*pH"],
  ["phSaliva", "pH\\s*nước\\s*bọt|nước\\s*bọt\\s*pH"],
  ["glucose", "Glucose|Đường\\s*huyết"],
  ["forehead", "Trán|Đầu(?=\\s*[:=|])"],
  ["palm", "(?:Lòng\\s*)?bàn\\s*tay|Tay(?=\\s*[:=])"],
  ["sole", "(?:Lòng\\s*)?bàn\\s*chân|Chân(?=\\s*[:=])"],
  ["", "Cholesterol|Triglycerid|TG(?![\\p{L}])|HbA1c|LDL|HDL|Ur[eê]|Creatinin|Acid\\s*uric|Kali|Natri|Canxi"],
];
const KEYWORD_RE = new RegExp(`(?<![\\p{L}])(?:${KIND_KEYWORDS.map(([, p]) => `(${p})`).join("|")})`, "giu");
const SIDE_RE = /(?<![\p{L}\p{N}])(?:(trái|phải)(?![\p{L}])|([TP])(?=\s*\)?\s*[:=])|(?<=(?:tay|chân)\s*)([TP])(?![\p{L}]))/giu;
// Cụm số điện thoại viết rời: không liệt kê mảnh cuối
const PHONE_HEAD_RE = /(?<![\p{L}\d.,])0\d{2,3}(?:[ .-]\d{2,4})*[ .-]$/u;

const stripAccent = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();

const countRuns = (s) => s.match(/\d+/g)?.length ?? 0;
// Đổi chữ số cuối (chẵn +1, lẻ −1): giữ nguyên độ dài và hình dạng số
const flipLast = (run) => run.slice(0, -1) + (Number(run.at(-1)) ^ 1);

// Xử lý một dòng đã gộp khoảng trắng; quét từ khóa/bên một lượt để không chậm bậc hai.
// runs: thứ tự các cụm chữ số thuộc số tham chiếu (không đổi giữa dòng gốc và dòng đã gộp khoảng trắng)
function scanLine(line, carried, references) {
  const keywords = [...line.matchAll(KEYWORD_RE)].map((m) => ({ at: m.index, end: m.index + m[0].length, kind: KIND_KEYWORDS[m.slice(1).findIndex(Boolean)][0] }));
  const sides = [...line.matchAll(SIDE_RE)].map((m) => ({ at: m.index, side: /^t/i.test(m[1] || m[2] || m[3]) ? "T" : "P" }));
  const runs = new Set();
  let [done, counted, runCount, k, s, keyword, side, gapFrom] = [0, 0, 0, 0, 0, undefined, "", 0];
  for (const paren of line.matchAll(PAREN_RE)) {
    if (!LABEL_WORDS_RE.test(stripAccent(paren[1]))) continue;
    const from = Math.max(done, paren.index - WINDOW);
    const hit = line.slice(from, paren.index).match(VALUE_RE);
    if (!hit) continue;
    const start = from + hit.index;
    while (k < keywords.length && keywords[k].at < start) ({ kind: keyword, end: gapFrom } = keywords[k++]);
    while (s < sides.length && sides[s].at < start) side = sides[s++].side;
    runCount += countRuns(line.slice(counted, start));
    counted = start;
    for (let i = 0; i < countRuns(hit[1]); i++) runs.add(runCount + i);

    let unit = hit[2] || "";
    done = paren.index + paren[0].length;
    const tailUnit = !unit && line.slice(done, done + 12).match(TAIL_UNIT_RE);
    if (tailUnit) { unit = tailUnit[0].trim(); done += tailUnit[0].length; }
    // Nửa khoảng hoặc mảnh số điện thoại: vẫn chặn khỏi số đo nhưng không liệt kê
    const head = line.slice(Math.max(0, start - 30), start);
    if (HALF_CUT_RE.test(head) || PHONE_HEAD_RE.test(head)) continue;
    // Số đứng đầu dòng thì mượn từ khóa của dòng trên
    const known = keyword ?? (line.slice(0, start).trim() ? undefined : carried);
    // Chỉ mượn từ khóa khi phần chen giữa không có chữ lạ (đoạn quá dài thì coi là không chắc)
    const clean = start - gapFrom <= WINDOW && isCleanGap(line.slice(gapFrom, start));
    const value = hit[1].trim();
    const kind = resolveKind(value, unit, known, clean);
    if (kind) references.push({ kind, side: ["bp", "hr", "palm", "sole"].includes(kind) ? side : "", value, unit });
  }
  return { runs, last: keywords.length ? keywords[keywords.length - 1].kind : carried };
}

// Trả { references, altered (M1: đổi chữ số tham chiếu), dropped (M2: dòng có tham chiếu thay bằng "."), changed }
export function splitLabeledReferences(maskedText) {
  const references = [];
  let [carried, changed] = [undefined, false];
  const altered = String(maskedText ?? "").split(/(\r?\n)/);
  const dropped = [...altered];
  for (let i = 0; i < altered.length; i += 2) {
    const { runs, last } = scanLine(altered[i].normalize("NFC").replace(/[ \t]+/g, " "), carried, references);
    carried = last;
    if (!runs.size) continue;
    let index = 0;
    altered[i] = altered[i].replace(/\d+/g, (run) => (runs.has(index++) ? flipLast(run) : run));
    // Dấu "." giữ chỗ để mẫu đọc không nối qua dòng đã bỏ
    dropped[i] = ".";
    changed = true;
  }
  return { references, altered: altered.join(""), dropped: dropped.join(""), changed };
}

const KIND_LABELS = {
  bp: "Áp huyết", hr: "Nhịp tim", spo2: "SpO2", phUrine: "pH nước tiểu", phSaliva: "pH nước bọt",
  glucose: "Glucose huyết", forehead: "Trán", palm: "Lòng bàn tay", sole: "Lòng bàn chân", temp: "Nhiệt độ",
};
const DEFAULT_UNITS = { bp: "mmHg", hr: "l/p", spo2: "%", forehead: "°C", palm: "°C", sole: "°C", temp: "°C" };

// Dòng bản nháp cho các loại chỉ số yêu cầu; chỉ gồm nhãn, bên, số, đơn vị. Không có thì trả []
export function formatReferenceLines(references, kinds) {
  const items = kinds.flatMap((kind) => (references ?? []).filter((r) => r.kind === kind)).map((r) => {
    const unit = r.unit || DEFAULT_UNITS[r.kind] || "";
    const tight = /^[%°]/.test(unit);
    return [KIND_LABELS[r.kind], r.side, `${r.value}${unit ? `${tight ? "" : " "}${unit}` : ""}`].filter(Boolean).join(" ");
  });
  return items.length ? [`  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ${[...new Set(items)].join("; ")}`] : [];
}
