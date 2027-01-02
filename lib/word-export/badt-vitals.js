// T131: điền các số đo Mục 4a–4e của bản nháp sang A.IV 4.1 và B.V.1 (a)–(d) của form BADT mới.
// Số đo của bệnh nhân in đậm, chữ khác thường; ý không tách được hoặc YBS kết luận có chữ bác sĩ in nguyên bên dưới để không mất chữ.

import { getParaSize, insertAfterPara, setParaRuns } from "./ooxml-edit.js";
import { cleanFinalLine, isBlankLine, isPlaceholderText, toParas } from "./viet-y-inline-fill.js";
import { AUTO_OUT_BRACKET_RE, fillBadtTemp41, fillBadtTempB5, parseSec4dTemp } from "./badt-temp.js";
import {
  armRuns, buildPiGroupRuns, glucoseItemRuns, parseSec4a, parseSec4b, parseSec4c, piNumCell, plain, realCell, valueRuns,
} from "./badt-vitals-parse.js";

const PURE_WEIGHT_RE = /^(\d+(?:[.,]\d+)?\??)(?:\s*kg)?$/i;
const PI_SPLIT_RE = /;\s*(?=(?:Phổi|Phế|Tâm\s*bào|Đ\.?\s*tràng|Đại\s*tràng|Đại\s*trường|Cơ\s*tim|Tâm(?!\s*bào)|Can(?:\s*[-–]?\s*t[ỳì])?|Dạ\s*dày|Thận|Mật|Đởm)(?!\p{L}))/iu;
const PI_HEAD_LIST = [
  ["tambao", /^Tâm\s*bào(?!\p{L})/iu], ["daitrang", /^(?:Đ\.?\s*tràng|Đại\s*tràng|Đại\s*trường)(?!\p{L})/iu],
  ["cotim", /^(?:Cơ\s*tim|Tâm(?!\s*bào))(?!\p{L})/iu], ["canty", /^Can(?:\s*[-–]?\s*t[ỳì])?(?!\p{L})/iu],
  ["daday", /^Dạ\s*dày(?!\p{L})/iu], ["phoi", /^(?:Phổi|Phế)(?!\p{L})/iu],
  ["than", /^Thận(?!\p{L})/iu], ["mat", /^(?:Mật(?!\s*độ)|Đởm)(?!\p{L})/iu],
];
// Chỉ nhận trọn các mẫu ngoặc sau tên kinh do code sinh hoặc in sẵn trên mẫu phiếu PI; ngoặc khác giữ nguyên cả dòng
const STD_PI_PAREN_RE = /^(?:\s*\(\s*(?:Tay\s*>\s*3[.,]5\s*[-–—]\s*<\s*9|Chân\s*>\s*2[.,]5\s*[-–—]\s*<\s*7|(?:N\.\s*|Ngón\s+)(?:cái|trỏ|giữa|áp\s+út|út)|(?:Ngón\s+)?kế\s+cái|Phổi|Phế|Tâm|Đ\.?\s*tràng|Đại\s*tràng|Đại\s*trường|TB|Đởm|Mật)\s*\))+/i;
const PI_COL_RES = [
  [/^(?:PI\s*[.(]?\s*)?(?:T|Trái)\)?<?\s*[:=]\s*/i, "piLeft", true], [/^(?:PI\s*[.(]?\s*)?(?:P|Phải)\)?<?\s*[:=]\s*/i, "piRight", true],
  [/^PR\s*[.(]?\s*(?:T|Trái)\)?<?\s*[:=]\s*/i, "prLeft", true], [/^PR\s*[.(]?\s*(?:P|Phải)\)?<?\s*[:=]\s*/i, "prRight", true],
  [/^(?:S[oó]ng(?:\s+không\s+đều)?|wave)\s*[:=]\s*/i, "wave", false],
];

// Kiểm tra dòng Mục 4e đã nằm trọn trong piRows hoặc chỉ gồm [trống]
function isPiLinePrintedOrEmpty(line, piRows, hasPi) {
  if (isBlankLine(line) || /^Chưa\s+ghi\s+nhận\s+bảng\s+PI/i.test(line)) return true;
  return line.split(PI_SPLIT_RE).every((seg) => {
    const s = seg.trim();
    const hit = PI_HEAD_LIST.find(([, re]) => re.test(s));
    if (!hit) return false;
    const afterParen = s.replace(hit[1], "").replace(STD_PI_PAREN_RE, "").trim();
    if (!afterParen) return false;
    const hasSep = /^[:=|]/.test(afterParen);
    const body = (hasSep ? afterParen.slice(1) : afterParen).trim();
    if (hasSep && (!body || body === "[trống]" || isPlaceholderText(body))) return true;
    const cells = body.split(/\s*[|;]\s*|,\s*(?=(?:PI|PR|T|P|Trái|Phải|S[oó]ng|wave)\b)|\s+(?=(?:PI|PR)\s*[.(]?\s*(?:T|P|Trái|Phải)|(?:S[oó]ng|wave)\s*[:=])/i).map((c) => c.trim()).filter(Boolean);
    const stripVal = (c) => realCell(c.replace(AUTO_OUT_BRACKET_RE, ""));
    if (hasSep && cells.every((c) => { const col = PI_COL_RES.find(([re]) => re.test(c)); return !stripVal(col ? c.replace(col[0], "") : c); })) return true;
    const [row, seen] = [hasPi ? piRows.find((r) => r.key === hit[0]) : null, new Set()];
    return Boolean(row) && cells.length > 0 && cells.every((cell) => {
      const col = PI_COL_RES.find(([re]) => re.test(cell));
      if (!col || seen.has(col[1])) return false;
      seen.add(col[1]);
      const val = stripVal(cell.replace(col[0], ""));
      return !val || val === (col[2] ? piNumCell(row[col[1]]) : realCell(row[col[1]]));
    });
  });
}

// Điền A.IV 4.1 và B.V.1 (a)–(d) từ parsedDraft
export function fillBadtVitals(templateXml, data) {
  const { parsedDraft } = data;
  let xml = templateXml;
  const sz = (id) => getParaSize(xml, id, 24);

  // 4.1: "Bệnh nhân tỉnh, tiếp xúc tốt" — giữ chữ mẫu, tô vàng để bác sĩ xác nhận
  xml = setParaRuns(xml, "378686CF", plain("- ", sz("378686CF")) + plain("Bệnh nhân tỉnh, tiếp xúc tốt", sz("378686CF"), { highlight: true }));

  const v4a = parseSec4a(parsedDraft.sec4a);
  if (v4a.bpL || v4a.bpR || v4a.bpGen) {
    xml = setParaRuns(xml, "348DA4CF", plain("+ Huyết áp: ", sz("348DA4CF")) + armRuns(v4a.bpL, v4a.bpR, v4a.bpGen, "mmHg", sz("348DA4CF")));
  }
  if (v4a.hrL || v4a.hrR || v4a.hrGen) {
    xml = setParaRuns(xml, "38F876DC", plain("+ Nhịp tim: ", sz("38F876DC")) + armRuns(v4a.hrL, v4a.hrR, v4a.hrGen, "lần/phút", sz("38F876DC")));
  }
  if (v4a.spo2) {
    xml = setParaRuns(xml, "7C525A25", plain("+ SpO2: ", sz("7C525A25")) + valueRuns(v4a.spo2, sz("7C525A25")) + plain("%", sz("7C525A25")));
  }
  const tail4a = [...v4a.ybs, ...v4a.rest];
  if (tail4a.length > 0) xml = insertAfterPara(xml, "7C525A25", toParas(tail4a, sz("7C525A25")));

  // 4.1 Thể trọng & Chiều cao: chỉ thêm "kg" cho số thuần (hoặc đã ghi kg); đơn vị khác như "7800 g", "114 lb" in nguyên văn
  const m = parsedDraft.metrics ?? {};
  const wRaw = !isPlaceholderText(m.weightText) && /\d/.test(m.weightText ?? "") ? cleanFinalLine(m.weightText) : "";
  const hVal = !isPlaceholderText(m.heightText) && /\d/.test(m.heightText ?? "") ? cleanFinalLine(m.heightText) : "";
  if (wRaw || hVal) {
    const s = sz("7E594522");
    const wm = wRaw.match(PURE_WEIGHT_RE);
    const wRuns = !wRaw ? plain("…… kg", s) : wm ? valueRuns(wm[1], s) + plain(" kg", s) : valueRuns(wRaw, s);
    const hRuns = hVal ? valueRuns(hVal, s) : plain("……", s);
    xml = setParaRuns(xml, "7E594522", plain("+ Thể trọng: ", s) + wRuns + plain(" – Chiều cao: ", s) + hRuns);
  }

  // 4.1 Glucose huyết
  const v4c = parseSec4c(parsedDraft.sec4c);
  if (v4c.items.length > 0) {
    const s = sz("41BE27C1");
    const joined = v4c.items.map((it) => glucoseItemRuns(it, s)).join(plain("; ", s));
    xml = setParaRuns(xml, "41BE27C1", plain("- Glucose huyết (Việt Y test): ", s) + joined);
  }
  const tail4c = [...v4c.ybs, ...v4c.rest];
  if (tail4c.length > 0) xml = insertAfterPara(xml, "41BE27C1", toParas(tail4c, sz("41BE27C1")));

  // 4.1 Nhiệt lưu: đọc trực tiếp từng dòng 4d theo nhãn đầu dòng (badt-temp.js), không dùng tempRows
  const temp = parseSec4dTemp(parsedDraft.sec4dLines, parsedDraft.tempReferenceLines);
  xml = fillBadtTemp41(xml, temp, sz("37080170"));

  // 4.1 PI 8 kinh: chỉ bỏ dòng trống hoặc dòng đã biểu diễn đủ trong piRows; còn mảnh chưa in thì giữ nguyên văn cả dòng
  const piRows = parsedDraft.piRows ?? [];
  const hasPi = piRows.some((r) => [r.piLeft, r.piRight, r.prLeft, r.prRight].some((c) => piNumCell(c)) || Boolean(realCell(r.wave)));
  const piExtras = (parsedDraft.sec4eLines ?? []).map(cleanFinalLine).filter((l) => !isPiLinePrintedOrEmpty(l, piRows, hasPi));
  if (hasPi) {
    const s = sz("492BF5DC");
    xml = setParaRuns(xml, "492BF5DC", plain("- PI: (PI trái/phải – PR trái/phải)", s));
    const groups = buildPiGroupRuns("Tay (chuẩn PI > 3,5 – < 9)", piRows.slice(0, 4), s)
      + buildPiGroupRuns("Chân (chuẩn PI > 2,5 – < 7)", piRows.slice(4, 8), s)
      + toParas(piExtras, s);
    xml = insertAfterPara(xml, "492BF5DC", groups);
  } else if (piExtras.length > 0) {
    xml = insertAfterPara(xml, "492BF5DC", toParas(piExtras, sz("492BF5DC")));
  }

  // B.V.1 (a): bỏ số 98 in sẵn của SpO2, chỉ ghi số đo thật (không có thì ……)
  const sA = sz("4F390A30");
  const bpA = v4a.bpL || v4a.bpR ? armRuns(v4a.bpL, v4a.bpR, "", "mm/Hg", sA, " - ")
    : v4a.bpGen ? valueRuns(v4a.bpGen, sA) + plain(" mm/Hg", sA)
    : plain("T …… - P …… mm/Hg", sA);
  const hrA = v4a.hrL || v4a.hrR ? plain("T ", sA) + (v4a.hrL ? valueRuns(v4a.hrL, sA) : plain("……", sA)) + plain(" / P ", sA) + (v4a.hrR ? valueRuns(v4a.hrR, sA) : plain("……", sA)) + plain(" nh/ph", sA)
    : v4a.hrGen ? valueRuns(v4a.hrGen, sA) + plain(" nh/ph", sA)
    : plain("T …… / P …… nh/ph", sA);
  const spA = v4a.spo2 ? valueRuns(v4a.spo2, sA) : plain("……", sA);
  xml = setParaRuns(xml, "4F390A30", plain("(a) Áp Huyết [", sA) + bpA + plain(" – nhịp tim = ", sA) + hrA + plain(" – SpO2 = ", sA) + spA + plain(" (>95)],", sA));

  // B.V.1 (b): pH nước tiểu & pH nước bọt; YBS kết luận có chữ của pH in ngay dưới B.V.1 (b)
  const v4b = parseSec4b(parsedDraft.sec4b);
  const sB = sz("5A48A45C");
  const uRun = v4b.urine ? valueRuns(v4b.urine, sB) : plain("……", sB);
  const saRun = v4b.saliva ? valueRuns(v4b.saliva, sB) : plain("……", sB);
  xml = setParaRuns(xml, "5A48A45C", plain("(b) pH nước tiểu (biểu hiện acid) = ", sB) + uRun + plain(" (7,00-7,45), pH nước bọt (biểu hiện acid) = ", sB) + saRun + plain(" (7,00-7,45), YBS kết luận = BN máu hướng kiềm / máu hướng acid ???", sB));
  if (v4b.rest.length > 0) xml = insertAfterPara(xml, "5A48A45C", toParas(v4b.rest, sB));

  // B.V.1 (c): chỉ dùng "Việt Y test khi đói" khi mọi giá trị đều ghi khi/lúc đói không phủ định
  const sC = sz("2FD63DDB");
  const testLabel = v4c.isFasting ? "Việt Y test khi đói = " : "Việt Y test = ";
  const firstMmol = v4c.items.find((i) => i.unit === "mmol/l");
  const firstMg = v4c.items.find((i) => i.unit === "mg/dl");
  const canSlot = v4c.items.length <= 2 && v4c.items.every((i) => i.unit && !/(?:mmol\/l|mg\/dl)/i.test(i.ctx)) && (firstMmol ? 1 : 0) + (firstMg ? 1 : 0) === v4c.items.length;
  let gluC = "";
  if (v4c.items.length === 0) {
    gluC = plain("…… mmol/l / …… mg/dl", sC);
  } else if (canSlot) {
    gluC = (firstMmol ? glucoseItemRuns(firstMmol, sC) : plain("…… mmol/l", sC)) + plain(" / ", sC) + (firstMg ? glucoseItemRuns(firstMg, sC) : plain("…… mg/dl", sC));
  } else {
    gluC = v4c.items.map((it) => glucoseItemRuns(it, sC)).join(plain("; ", sC));
  }
  xml = setParaRuns(xml, "2FD63DDB", plain(`(c) Glucose huyết [${testLabel}`, sC) + gluC + plain(" (6-8mmol/l / 108mg/dl-144mg/dl)],", sC));

  // B.V.1 (d): đổi "Nhiệt Lưu không chuẩn" thành "Nhiệt Lưu chuẩn / không chuẩn" để bác sĩ chọn
  return fillBadtTempB5(xml, temp, sz("490FCBA1"));
}
