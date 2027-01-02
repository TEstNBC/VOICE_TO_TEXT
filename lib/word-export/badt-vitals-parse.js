// T131/T131c: hàm thuần phân tích các mục số đo 4a–4e và dựng run chữ đậm / tô vàng cho form BADT mới.
// Giữ nguyên đơn vị gốc, không tự quy đổi, không làm mất chữ bác sĩ ở nhiệt lưu / PI / glucose.

import { para, run } from "./ooxml-xml.js";
import { cleanFinalLine, cleanLines, isBlankLine, isPlaceholderText, textRuns } from "./viet-y-inline-fill.js";
import { parseArmPair } from "./viet-y-inline-vitals.js";
import { replacePlaceholders } from "./viet-y-placeholder.js";

const YBS_RE = /^YBS\s+(?:kết\s+luận|nhận\s+định)/i;
const HIGHLIGHT_RE = /\[[^\]\n]+\]|\d+(?:[.,/]\d+)*\s?(?:°C|%)?\?/g;
const PI_NAMES = { phoi: "Phổi", tambao: "Tâm bào", daitrang: "Đại tràng", cotim: "Cơ tim", canty: "Can tỳ", daday: "Dạ dày", than: "Thận", mat: "Mật" };
const PI_NUM_RE = /^(?:\d+(?:[.,]\d+)?\??(?:\s*\[[^\]\n]+\])?|\[[^\]\n;]*\d[^\]\n;]*\])$/;
const UNCONVERTED_MG_RE = /\(\s*mg\/dl\s*,\s*chưa\s*quy\s*đổi\s*\)/i;
const UNCONVERTED_MG_GLOBAL_RE = /\(\s*mg\/dl\s*,\s*chưa\s*quy\s*đổi\s*\)/gi;
const FASTING_CTX_RE = /^(?:\(\s*(?:khi|lúc)\s+đói\s*\)|(?:khi|lúc)\s+đói)$/i;

export const plain = (text, size, opts = {}) => run(text, { size, color: "000000", ...opts });

// Dựng run cho số đo bệnh nhân: in đậm chữ thật, tô vàng cụm [ngoặc vuông] hoặc số có '?', dấu giữ chỗ "……" để thường
export function valueRuns(raw, size = 24, { bold = true } = {}) {
  const str = replacePlaceholders(raw);
  let [out, last] = ["", 0];
  const emit = (chunk, highlight) => {
    if (!chunk) return;
    if (!bold || !chunk.includes("……")) { out += plain(chunk, size, { bold, highlight }); return; }
    for (const part of chunk.split(/(……+)/)) if (part) out += plain(part, size, { bold: !/^…+$/.test(part), highlight });
  };
  for (const m of str.matchAll(HIGHLIGHT_RE)) {
    if (m.index > last) emit(str.slice(last, m.index), false);
    emit(m[0], true);
    last = m.index + m[0].length;
  }
  if (last < str.length) emit(str.slice(last), false);
  return out || plain("", size, { bold });
}

// Chuẩn hóa giá trị ô bảng nhiệt/PI: bỏ "[trống]" và chữ giữ chỗ
export function realCell(raw) {
  const v = cleanFinalLine(raw);
  return !v || v === "[trống]" || isPlaceholderText(v) ? "" : v;
}

export const piNumCell = (raw) => { const v = realCell(raw); return PI_NUM_RE.test(v) ? v : ""; };

// Đọc Mục 4a: tách huyết áp, nhịp tim (hai tay hoặc số chung không đoán tay), SpO2, YBS kết luận và các dòng còn lại
export function parseSec4a(lines = []) {
  const res = { bpL: "", bpR: "", bpGen: "", hrL: "", hrR: "", hrGen: "", spo2: "", ybs: [], rest: [] };
  const takeMetric = (raw, pat, lKey, rKey, genKey) => {
    const pair = parseArmPair(raw, pat);
    if (pair && (pair.left || pair.right) && !res[genKey] && !(pair.left && res[lKey]) && !(pair.right && res[rKey])) {
      if (pair.left) res[lKey] = pair.left;
      if (pair.right) res[rKey] = pair.right;
      return true;
    }
    const stripped = raw.replace(/\b(?:mm\s*\/?\s*Hg|l\/p|lần\/phút|nh\/ph|bpm)\b/gi, "").trim();
    if (!res[lKey] && !res[rKey] && !res[genKey] && !isPlaceholderText(stripped) && new RegExp(`^(?:\\[[^\\]]+\\]|${pat})$`, "i").test(stripped)) {
      res[genKey] = stripped;
      return true;
    }
    return false;
  };
  for (const line of cleanLines(lines)) {
    if (YBS_RE.test(line)) { res.ybs.push(line); continue; }
    for (const seg of line.split("|").map((s) => s.trim()).filter((s) => s && !isBlankLine(s))) {
      const bp = seg.match(/^(?:Áp\s*huyết|Huyết\s*áp|HA)\s*(?:[:=]\s*|\s+)(.+)$/i);
      const hr = !bp && seg.match(/^(?:Nhịp\s*tim|NT|HR)\s*(?:[:=]\s*|\s+)(.+)$/i);
      const sp = !bp && !hr && seg.match(/^SpO2\s*(?:[:=]\s*|\s+)(.+)$/i);
      if (bp && takeMetric(bp[1], "\\d{2,3}\\s*\\/\\s*\\d{2,3}", "bpL", "bpR", "bpGen")) continue;
      if (hr && takeMetric(hr[1], "\\d{2,3}", "hrL", "hrR", "hrGen")) continue;
      const spVal = sp?.[1]?.trim().replace(/\s*%$/, "") ?? "";
      if (sp && !res.spo2 && !isPlaceholderText(spVal) && /^(?:\[[^\]]+\]|\d{2,3}(?:[.,]\d+)?\??)$/.test(spVal)) {
        res.spo2 = spVal;
        continue;
      }
      res.rest.push(seg);
    }
  }
  return res;
}

// Đọc Mục 4b: tách pH nước tiểu, pH nước bọt và các dòng còn lại (gồm YBS kết luận)
export function parseSec4b(lines = []) {
  const res = { urine: "", saliva: "", rest: [] };
  const simple = (v) => !isPlaceholderText(v) && /^(?:\[[^\]]+\]|\d+(?:[.,]\d+)?\??)$/.test(v);
  for (const line of cleanLines(lines)) {
    if (YBS_RE.test(line)) { res.rest.push(line); continue; }
    for (const seg of line.split(/[|;]/).map((s) => s.trim()).filter((s) => s && !isBlankLine(s))) {
      const u = seg.match(/^pH\s*nước\s*tiểu\s*(?:[:=]\s*|\s+)(.+)$/i);
      const s = !u && seg.match(/^pH\s*nước\s*bọt\s*(?:[:=]\s*|\s+)(.+)$/i);
      if (u && !res.urine && simple(u[1].trim())) res.urine = u[1].trim();
      else if (s && !res.saliva && simple(s[1].trim())) res.saliva = s[1].trim();
      else res.rest.push(seg);
    }
  }
  return res;
}

// Tách các giá trị glucose ngoài ngoặc theo ';', '|' hoặc '/' ngăn hai số (không cắt '/' bên trong mmol/l, mg/dL)
function splitGlucoseTokens(str) {
  const [out, len] = [[], str.length];
  let [start, sq, rd] = [0, 0, 0];
  for (let i = 0; i < len; i += 1) {
    const ch = str[i];
    if (ch === "[") sq += 1; else if (ch === "]" && sq > 0) sq -= 1;
    else if (ch === "(") rd += 1; else if (ch === ")" && rd > 0) rd -= 1;
    else if (sq === 0 && rd === 0 && (ch === ";" || ch === "|" || (ch === "/" && (/\s$/.test(str.slice(0, i)) || /(?:mmol\/l|mg\/dl|\))$/i.test(str.slice(0, i))) && /^\s*(?:\[|\d)/.test(str.slice(i + 1))))) {
      out.push(str.slice(start, i));
      start = i + 1;
    }
  }
  out.push(str.slice(start));
  return out.map((s) => s.trim()).filter((s) => s && !isPlaceholderText(s));
}

// Đọc Mục 4c: giữ đơn vị gốc (không quy đổi); nếu số chưa có đơn vị đứng cạnh mà có "(mg/dL, chưa quy đổi)" thì lấy mg/dl;
// chỉ bật isFasting khi ngữ cảnh của MỌI giá trị khớp trọn "(khi đói)" hoặc "(lúc đói)" (có hay không ngoặc)
export function parseSec4c(lines = []) {
  const res = { items: [], isFasting: false, ybs: [], rest: [] };
  for (const line of cleanLines(lines)) {
    if (YBS_RE.test(line)) { res.ybs.push(line); continue; }
    const m = line.match(/^(?:Glucose(?:\s*huyết)?|Đường\s*huyết)\s*(?:[:=]\s*|\s+)(.+)$/i);
    if (!m) { res.rest.push(line); continue; }
    const [valPart, ...warns] = m[1].split(/\s+[—–-]\s+(?=Cảnh\s*báo)/i);
    for (const raw of splitGlucoseTokens(valPart)) {
      const g = raw.match(/^(\[[^\]]+\]|\d+(?:[.,]\d+)?\??)\s*(mmol\/l|mg\/dl)?(.*)$/i);
      if (!g) { res.rest.push(`Glucose huyết: ${raw}`); continue; }
      const tail = g[3] ?? "";
      const unit = g[2] ? g[2].toLowerCase() : UNCONVERTED_MG_RE.test(tail) ? "mg/dl" : "";
      const ctx = tail.replace(UNCONVERTED_MG_GLOBAL_RE, "").replace(/\s+/g, " ").trim();
      res.items.push({ num: g[1], unit, ctx });
    }
    for (const w of warns) if (w.trim()) res.rest.push(w.trim());
  }
  res.isFasting = res.items.length > 0 && res.items.every((it) => FASTING_CTX_RE.test(it.ctx));
  return res;
}

// Dựng cụm hai tay T / P hoặc số chung không rõ tay
export function armRuns(left, right, general, unit, size, sep = " – ") {
  if (left || right) {
    return plain("T ", size) + (left ? valueRuns(left, size) : plain("……", size))
      + plain(`${sep}P `, size) + (right ? valueRuns(right, size) : plain("……", size))
      + (unit ? plain(` ${unit}`, size) : "");
  }
  return general ? valueRuns(general, size) + (unit ? plain(` ${unit}`, size) : "") : "";
}

// Dựng dòng nhóm PI (Tay hoặc Chân) cho 4.1; kinh không có số hợp lệ thì ghi "……"
export function buildPiGroupRuns(label, rows, size) {
  let out = plain(`+ ${label}: `, size);
  rows.forEach((row, idx) => {
    if (idx > 0) out += plain("; ", size);
    const [piL, piR, prL, prR] = [row.piLeft, row.piRight, row.prLeft, row.prRight].map(piNumCell);
    const wave = realCell(row.wave);
    out += plain(`${PI_NAMES[row.key] || row.label} `, size);
    if (!piL && !piR && !prL && !prR && !wave) { out += plain("……", size); return; }
    out += (piL ? valueRuns(piL, size) : plain("……", size)) + plain("/", size) + (piR ? valueRuns(piR, size) : plain("……", size));
    if (prL || prR) out += plain(" – PR ", size) + (prL ? valueRuns(prL, size) : plain("……", size)) + plain("/", size) + (prR ? valueRuns(prR, size) : plain("……", size));
    if (wave) out += plain(" – sóng: ", size) + textRuns(wave, size);
  });
  return para(out, { before: 40, after: 40 });
}

export const glucoseItemRuns = (it, size) =>
  valueRuns(it.num, size) + (it.unit ? plain(` ${it.unit}`, size) : "") + (it.ctx ? plain(" ", size) + textRuns(it.ctx, size) : "");
