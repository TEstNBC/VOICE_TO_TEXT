// Nhận số có nhãn tham chiếu (đứng sau hoặc trước số, trên văn bản đã che PII) để liệt kê cho bác sĩ so sánh.
// Không xóa số khỏi văn bản đo: chỉ tạo bản đổi chữ số và bản bỏ cả dòng để viet-y-measured-merge.js đối chiếu.
import { findReferenceHits, KEYWORD_RE, keywordKind, SIDE_RE, stripLabels, WINDOW } from "./viet-y-labeled-reference-label.js";
import { HALF_CUT_RE, isCleanGap, resolveKind } from "./viet-y-labeled-reference-value.js";
import { unifyReferenceWord } from "./viet-y-reference-word.js";

// Cụm số điện thoại viết rời: không liệt kê mảnh cuối
const PHONE_HEAD_RE = /(?<![\p{L}\d.,])0\d{2,3}(?:[ .-]\d{2,4})*[ .-]$/u;

const countRuns = (s) => s.match(/\d+/g)?.length ?? 0;
// Đổi chữ số cuối (chẵn +1, lẻ −1): giữ nguyên độ dài và hình dạng số
const flipLast = (run) => run.slice(0, -1) + (Number(run.at(-1)) ^ 1);

// Xử lý một dòng đã gộp khoảng trắng; quét từ khóa/bên một lượt để không chậm bậc hai.
// runs: thứ tự các cụm chữ số thuộc số tham chiếu (không đổi giữa dòng gốc và dòng đã gộp khoảng trắng)
function scanLine(line, carried, references) {
  const keywords = [...line.matchAll(KEYWORD_RE)].map((m) => ({ at: m.index, end: m.index + m[0].length, kind: keywordKind(m) }));
  const sides = [...line.matchAll(SIDE_RE)].map((m) => ({ at: m.index, side: /^t/i.test(m[1] || m[2] || m[3]) ? "T" : "P" }));
  const runs = new Set();
  let [counted, runCount, k, s, keyword, keywordAt, side, sideAt, gapFrom] = [0, 0, 0, 0, undefined, 0, "", 0, 0];
  for (const { start, value: raw, unit, listed, sideFrom, side: pairSide } of findReferenceHits(line)) {
    while (k < keywords.length && keywords[k].at < start) ({ kind: keyword, at: keywordAt, end: gapFrom } = keywords[k++]);
    while (s < sides.length && sides[s].at < start) ({ side, at: sideAt } = sides[s++]);
    runCount += countRuns(line.slice(counted, start));
    counted = start;
    for (let i = 0; i < countRuns(raw); i++) runs.add(runCount + i);

    // Nửa khoảng, mảnh số điện thoại hoặc chỗ mơ hồ: vẫn chặn khỏi số đo nhưng không liệt kê
    const head = line.slice(Math.max(0, start - 30), start);
    if (!listed || HALF_CUT_RE.test(head) || PHONE_HEAD_RE.test(head)) continue;
    // Số đứng đầu dòng thì mượn từ khóa của dòng trên
    const known = keyword ?? (line.slice(0, start).trim() ? undefined : carried);
    // Chỉ mượn từ khóa khi phần chen giữa không có chữ lạ (đoạn quá dài thì coi là không chắc)
    const clean = start - gapFrom <= WINDOW && isCleanGap(stripLabels(line.slice(gapFrom, start)));
    const value = raw.trim();
    const kind = resolveKind(value, unit, known, clean);
    // Ô '|' mới có từ khóa huyết áp riêng thì không mượn bên của ô trước
    const newBpCell = kind === "bp" && keyword === "bp" && keywordAt > sideAt && line.lastIndexOf("|", keywordAt) > sideAt;
    // Nhãn đặt trước số thì không mượn bên trái/phải của mục đứng trước
    const ownSide = pairSide ?? (sideAt >= sideFrom && !newBpCell ? side : "");
    if (kind) references.push({ kind, side: ["bp", "hr", "palm", "sole"].includes(kind) ? ownSide : "", value, unit });
  }
  return { runs, last: keywords.length ? keywords[keywords.length - 1].kind : carried };
}

// Trả { references, altered (M1: đổi chữ số tham chiếu), dropped (M2: dòng có tham chiếu thay bằng "."), changed }
export function splitLabeledReferences(maskedText) {
  const references = [];
  let [carried, changed] = [undefined, false];
  const altered = unifyReferenceWord(maskedText).split(/(\r?\n)/);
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
    // "oC", "0C", "C" là cách gõ của °C
    const unit = /^(?:[o0] ?c|c)$/i.test(r.unit) ? "°C" : r.unit || DEFAULT_UNITS[r.kind] || "";
    const tight = /^[%°℃]/.test(unit);
    return [KIND_LABELS[r.kind], r.side, `${r.value}${unit ? `${tight ? "" : " "}${unit}` : ""}`].filter(Boolean).join(" ");
  });
  return items.length ? [`  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): ${[...new Set(items)].join("; ")}`] : [];
}
