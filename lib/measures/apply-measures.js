// Đưa số đo (lib/measures) vào dữ liệu đã đọc từ chữ, thay đúng ô có số; ô không có số thì giữ cách đọc cũ.
// Định dạng giữ như bộ đọc chữ để dòng 4a, 4d, 4e trong nháp và bộ đọc Word không phải sửa.

import { VIET_Y_PI_MERIDIANS, VIET_Y_THERMAL_ZONES } from "../merge/viet-y-extractor.js";
import { formatMeasure, isBpPair } from "./ranges.js";

const val = (entry) => (entry && Number.isFinite(entry.value) ? entry.value : null);

// Đổi '|' và xuống dòng trong ô Sóng thành dấu cách để không bị đọc nhầm sang cột PR
export function sanitizeWaveText(raw) {
  return typeof raw === "string" ? raw.replace(/[|\r\n]+/g, " ").replace(/\s+/g, " ").trim() : "";
}

// Một bên PI: { value, display, status } giống parsePiSide (thấp <= min, cao >= max)
function piSide(value, meta) {
  if (value === null) return { value: null, display: "", status: "empty" };
  return { value, display: formatMeasure(value), status: value <= meta.min ? "low" : value >= meta.max ? "high" : "normal" };
}

function applyPi(rows, piMeasures = {}) {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  for (const meta of VIET_Y_PI_MERIDIANS) {
    const m = piMeasures[meta.key];
    if (!m) continue;
    const [pl, pr, prl, prr] = [val(m.left?.pi), val(m.right?.pi), val(m.left?.pr), val(m.right?.pr)];
    const wave = sanitizeWaveText(m.wave);
    if ([pl, pr, prl, prr].every((v) => v === null) && !wave) continue;
    const old = byKey.get(meta.key) ?? { ...meta, left: piSide(null, meta), right: piSide(null, meta), prLeft: "", prRight: "", irregularWave: "" };
    byKey.set(meta.key, {
      ...old,
      left: pl !== null ? piSide(pl, meta) : old.left,
      right: pr !== null ? piSide(pr, meta) : old.right,
      prLeft: prl !== null ? formatMeasure(prl) : old.prLeft,
      prRight: prr !== null ? formatMeasure(prr) : old.prRight,
      irregularWave: wave || old.irregularWave,
    });
  }
  // Giữ đúng thứ tự 8 kinh như bảng mẫu
  return VIET_Y_PI_MERIDIANS.map((meta) => byKey.get(meta.key)).filter(Boolean);
}

const HR_UNIT_RE = /\s*(?:l\/p|bpm|lần\/phút|nhịp\/phút)\s*$/iu;

// Gỡ vỏ chưa chắc [..?] để so phần số bên trong với tay bác sĩ nhập; khi khác vẫn giữ nguyên chuỗi gốc để in ra nháp
function normalizeGeneralBp(raw) {
  const unwrapped = String(raw ?? "").replace(/\[([^\]\n]+?)\?\]/g, "$1").replace(/\s+/g, "");
  const m = unwrapped.match(/^(\d{2,3})\/(\d{2,3})$/);
  return m ? `${Number(m[1])}/${Number(m[2])}` : String(raw ?? "").trim();
}

function normalizeGeneralHr(raw) {
  let text = String(raw ?? "").normalize("NFC").trim().replace(HR_UNIT_RE, "").trim();
  const uncertainMatch = text.match(/^\[([^\]\n]+?)\?\]$/);
  if (uncertainMatch) text = uncertainMatch[1].trim().replace(HR_UNIT_RE, "").trim();
  return /^\d+$/.test(text) ? String(Number(text)) : text;
}

// Khi mới nhập một tay với số khác số chung (không rõ tay) thì giữ số chung để in thêm dòng riêng ở 4a
function pickUnsided(general, enteredValues, normalize) {
  if (!general || enteredValues.length !== 1) return "";
  return enteredValues.includes(normalize(general)) ? "" : general;
}

// Trả bản dữ liệu mới; measures rỗng hoặc không truyền thì trả đúng data cũ
export function applyMeasuresToData(data, measures) {
  if (!measures) return data;
  const bt = { ...data.boTuChuan, thermals: { ...data.boTuChuan.thermals } };
  const enteredBp = [];
  const enteredHr = [];
  for (const [side, key] of [["left", "Left"], ["right", "Right"]]) {
    const { sys, dia, hr } = measures.bp?.[side] ?? {};
    if (isBpPair(val(sys), val(dia))) {
      const bp = `${val(sys)}/${val(dia)}`;
      bt[`bp${key}`] = bp;
      enteredBp.push(bp);
    }
    if (val(hr) !== null) {
      const hrText = String(val(hr));
      bt[`hr${key}`] = hrText;
      enteredHr.push(hrText);
    }
  }
  const bpUnsided = pickUnsided(bt.bpGeneral, enteredBp, normalizeGeneralBp);
  const hrUnsided = pickUnsided(bt.hrGeneral, enteredHr, normalizeGeneralHr);
  if (bpUnsided) bt.bpUnsided = bpUnsided;
  if (hrUnsided) bt.hrUnsided = hrUnsided;
  if (bt.bpLeft || bt.bpRight) bt.bpGeneral = "";
  if (bt.hrLeft || bt.hrRight) bt.hrGeneral = "";
  if (val(measures.spo2) !== null) bt.spo2 = `${formatMeasure(val(measures.spo2))}%`;
  for (const zone of VIET_Y_THERMAL_ZONES) {
    const v = val(measures.thermals?.[zone.key]);
    if (v === null) continue;
    bt.thermals[zone.key] = { value: v, display: `${formatMeasure(v)}°C`, status: v < zone.min ? "low" : v > zone.max ? "high" : "normal", note: "", ref: zone.ref };
  }
  bt.piMeridians = applyPi(bt.piMeridians, measures.pi);
  return { ...data, boTuChuan: bt };
}
