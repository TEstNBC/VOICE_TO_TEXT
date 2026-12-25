// Lắp ráp bản nháp hồ sơ theo cấu trúc chuẩn Bệnh án Phòng khám Việt Y (Mục 1/ -> 6/ và Phụ lục A).
// Bảo toàn 100% các dòng gạch đầu dòng đã hậu kiểm [Nguồn: ...] và tuyệt đối không tự chẩn đoán hay kê toa thuốc.

import { partitionAndSortLabItems } from "../labs/lab-priority.js";
import { formatLabBulletLines } from "./bullet-sanitizer.js";
import { MERGE_SOURCE_KEYS } from "./constants.js";
import { maskResidualPii } from "./pii-and-rx-guard.js";
import { extractVietYClinicalData, VIET_Y_PI_MERIDIANS } from "./viet-y-extractor.js";
import { formatReferenceLines } from "./viet-y-labeled-reference.js";

// Tách nguyên văn các dòng gạch đầu dòng đã hậu kiểm thành nhóm chung, nhóm bác sĩ và nhóm xét nghiệm
function splitValidatedBullets(bulletDraft) {
  const generalBullets = [];
  const doctorBullets = [];
  const labBullets = [];
  for (const rawLine of String(bulletDraft ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("- ")) continue;
    const match = line.match(/\[Nguồn:\s*([^\]]+)\]\s*$/i);
    if (!match) continue;
    const sources = match[1].split(/[,;]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (sources.includes(MERGE_SOURCE_KEYS.LAB)) labBullets.push(line);
    else if (sources.length === 1 && sources[0] === MERGE_SOURCE_KEYS.DOCTOR) doctorBullets.push(line);
    else generalBullets.push(line);
  }
  return { generalBullets, doctorBullets, labBullets };
}

// Dựng Mục 1/ Thông tin cá nhân ẩn danh hoàn toàn theo mã ca và chỉ số sinh trắc
function buildSection1Lines(caseRecord, bio, examDate) {
  const safe = (v, fallback = "[chưa có trong nguồn]") => maskResidualPii(String(v ?? "")).trim() || fallback;
  const ageVal = typeof caseRecord?.age === "number" && Number.isFinite(caseRecord.age) ? `${caseRecord.age} tuổi` : "[chưa có trong nguồn]";
  return [
    "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)",
    `  Mã ca khám: ${safe(caseRecord?.id)} | Mã hồ sơ: ${safe(caseRecord?.recordCode)}`,
    `  Phiên khám: ${safe(caseRecord?.visitType, "Khám")} · ${safe(caseRecord?.room, "—")} · ${safe(caseRecord?.visitTime, "—")} · Chuyên khoa: ${safe(caseRecord?.department, "—")}`,
    // Chỉ có dòng này khi nguồn ghi rõ "Ngày khám"; ô Ngày của Word đọc từ đây
    ...(examDate ? [`  Ngày khám: ${examDate}`] : []),
    `  Giới tính: ${safe(caseRecord?.gender)} | Tuổi: ${ageVal} | Năm sinh: ${bio.birthYear || "[chưa có trong nguồn]"}`,
    `  Chiều cao: ${bio.heightDisplay || "[chưa có trong nguồn]"} | Cân nặng: ${bio.weightDisplay || "[chưa có trong nguồn]"} | BMI: ${bio.bmi ? `${bio.bmi} kg/m²` : "[chưa có trong nguồn]"}`,
  ];
}

// Dựng Mục 3/ Kết quả xét nghiệm & Thẻ máy phân tích, xếp bất thường lệch mạnh lên đầu
function buildSection3Lines(computedLabs, fallbackLabBullets) {
  const safeLabs = Array.isArray(computedLabs) ? computedLabs.filter((i) => i && i.name && i.value) : [];
  if (safeLabs.length === 0) {
    return [
      "3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH",
      ...(fallbackLabBullets.length > 0 ? fallbackLabBullets : ["  Chưa đính kèm phiếu xét nghiệm / thẻ máy phân tích."]),
    ];
  }
  const { priorityItems, normalItems, counts } = partitionAndSortLabItems(safeLabs);
  const sub = [counts.highCount > 0 ? `${counts.highCount} cao` : "", counts.lowCount > 0 ? `${counts.lowCount} thấp` : ""].filter(Boolean);
  const stats = [counts.abnormalCount > 0 ? `${counts.abnormalCount} bất thường${sub.length ? ` (${sub.join(", ")})` : ""}` : "0 bất thường"];
  if (counts.borderlineCount > 0) stats.push(`${counts.borderlineCount} sát biên`);
  if (counts.unknownCount > 0) stats.push(`${counts.unknownCount} không so được`);
  if (counts.normalHiddenCount > 0) stats.push(`${counts.normalHiddenCount} bình thường`);

  const topDev = priorityItems[0]?.deviationPercent;
  const devNote = Number.isFinite(topDev) ? ` | Mức lệch cao nhất: ${topDev}%` : "";
  const lines = [
    "3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH",
    `  Tổng quan: ${counts.total} chỉ số (${stats.join(", ")})${devNote}; xếp nhóm lệch mạnh nhất lên đầu.`,
  ];
  const unitlessCount = safeLabs.filter((item) => !item.unit).length;
  if (safeLabs.length >= 5 && unitlessCount >= Math.ceil(safeLabs.length * 0.5)) {
    lines.push("  Lưu ý thẻ máy phân tích: nhiều chỉ số không có đơn vị; chỉ dùng sàng lọc tham khảo đối chiếu.");
  }
  lines.push(...formatLabBulletLines([...priorityItems, ...normalItems].map((e) => ({ ...e.item, flag: e.flag }))));
  return lines;
}

// Định dạng 1 dòng nhiệt lưu 3 vùng và đánh dấu ngoài chuẩn nếu có
function formatThermalLine(label, ref, item) {
  if (!item) return `  ${label} (${ref}): [chưa có trong nguồn]`;
  if (item.status === "uncertain") return `  ${label} (${ref}): ${item.display}`;
  const flag = item.status === "low" ? "ngoài chuẩn (< min)" : item.status === "high" ? "ngoài chuẩn (> max)" : "trong chuẩn";
  return `  ${label} (${ref}): ${item.display} | ${flag}${item.note ? ` (${item.note})` : ""}`;
}

// Định dạng 1 bên PI (Trái/Phải) kèm cảnh báo nếu vượt ngưỡng kinh
function formatPiSide(sideLabel, side) {
  if (!side || side.status === "empty") return `${sideLabel}: (trống)`;
  if (side.status === "uncertain") return `${sideLabel}: ${side.display}`;
  const mark = side.status === "low" ? " [ngoài chuẩn < min]" : side.status === "high" ? " [ngoài chuẩn > max]" : "";
  return `${sideLabel}: ${side.display}${mark}`;
}

// Dòng glucose: giá trị đầu rồi các giá trị phụ, giữ đơn vị gốc (không quy đổi mg/dL)
function formatGlucose(glu, extras = []) {
  if (!glu) return "[chưa có trong nguồn]";
  const items = [{ ...glu, label: glu.context }, ...extras];
  const values = items.map((g) => `${g.value}${g.unit ? ` ${g.unit}` : ""}${g.label ? ` (${g.label})` : ""}`).join("; ");
  const unitNote = items.some((g) => /^mg\/dl$/i.test(g.unit)) ? " (mg/dL, chưa quy đổi)" : "";
  const mealWarning = glu.isPostprandial ? " — Cảnh báo: đo sau ăn (mẫu yêu cầu đo *khi đói*)" : "";
  return `${values}${unitNote}${mealWarning}`;
}

// Dựng Mục 4/ Bộ tứ chuẩn Việt Y (4a -> 4g)
function buildSection4Lines(data, doctorBullets) {
  const bt = data.boTuChuan;
  const { thermals } = bt;
  const bpText = bt.bpLeft || bt.bpRight
    ? `T: ${bt.bpLeft || "[chưa có]"} / P: ${bt.bpRight || "[chưa có]"} mmHg`
    : bt.bpGeneral ? `${bt.bpGeneral} mmHg` : "[chưa có trong nguồn]";
  const hrText = bt.hrLeft || bt.hrRight
    ? `T: ${bt.hrLeft || "[chưa có]"} / P: ${bt.hrRight || "[chưa có]"} l/p`
    : bt.hrGeneral ? `${bt.hrGeneral} l/p` : "[chưa có trong nguồn]";
  const gluText = formatGlucose(bt.glucose, bt.glucoseExtra);

  const piMap = new Map(bt.piMeridians.map((m) => [m.key, m]));
  const piLines = bt.piMeridians.length === 0
    ? ["  Chưa ghi nhận bảng PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7)."]
    : VIET_Y_PI_MERIDIANS.map((meta) => {
        const hit = piMap.get(meta.key);
        if (!hit) return `  ${meta.name} (${meta.group} ${meta.ref}): [chưa có trong nguồn]`;
        const prPart = hit.prLeft || hit.prRight ? ` | PR(T): ${hit.prLeft || "(trống)"} | PR(P): ${hit.prRight || "(trống)"}` : "";
        const wavePart = hit.irregularWave ? ` | Sóng: ${hit.irregularWave}` : "";
        return `  ${meta.name} (${meta.group} ${meta.ref}): ${formatPiSide("PI(T)", hit.left)} | ${formatPiSide("PI(P)", hit.right)}${prPart}${wavePart}`;
      });

  const gLines = [...doctorBullets, ...(data.riskPriority.text ? [`  Ưu tiên cắt nguy cơ: ${data.riskPriority.text}`] : [])];
  if (gLines.length === 0) gLines.push("  [chưa có trong nguồn]");

  // Dòng tham chiếu nằm ngay dưới dòng số đo, chỉ có khi nguồn ghi nhãn (tham chiếu)
  const ref = (...kinds) => formatReferenceLines(data.references, kinds);
  const refText = (...kinds) => ref(...kinds).map((line) => `\n${line}`).join("");

  return [
    "4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)",
    `(a) Áp huyết – Nhịp tim – SpO2\n  Áp huyết: ${bpText} | Nhịp tim: ${hrText} | SpO2: ${bt.spo2 || "[chưa có trong nguồn]"}${refText("bp", "hr", "spo2")}\n  YBS kết luận: [BS điền]`,
    `(b) pH nước tiểu & pH nước bọt\n  pH nước tiểu: ${bt.phUrine || "[chưa có trong nguồn]"} | pH nước bọt: ${bt.phSaliva || "[chưa có trong nguồn]"}${refText("phUrine", "phSaliva")}\n  YBS kết luận: [BS điền]`,
    `(c) Glucose huyết\n  Glucose huyết: ${gluText}${refText("glucose")}\n  YBS kết luận: [BS điền]`,
    "(d) Nhiệt lưu chuẩn 3 vùng",
    formatThermalLine("Trán", "36,50–36,90°C", thermals.forehead),
    ...ref("forehead"),
    formatThermalLine("Lòng bàn tay", "36,00–36,40°C", thermals.palm),
    ...ref("palm"),
    formatThermalLine("Lòng bàn chân", "35,70–36,00°C", thermals.sole),
    ...ref("sole"),
    ...ref("temp"),
    "(e) Lưu lượng thẩm thấu máu nuôi tế bào PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7)",
    ...piLines,
    "(f) Tiêm chủng / F0\n  [BS điền khi thăm khám]",
    "(g) Tiền sử, ưu tiên cắt nguy cơ & ghi chú bác sĩ",
    ...gLines,
  ];
}

// Lắp ráp toàn bộ bản nháp chuẩn Việt Y từ các nguồn văn bản đã che PII, dòng bullet hợp lệ và chỉ số xét nghiệm
export function composeVietYDraft({ caseRecord, speechText = "", handwritingText = "", doctorNote = "", bulletDraft = "", computedLabs = [] } = {}) {
  const data = extractVietYClinicalData({ speechText, handwritingText, doctorNote });
  const { generalBullets, doctorBullets, labBullets } = splitValidatedBullets(bulletDraft);

  const sec2Lines = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "(a) Nguyên nhân đến khám & diễn biến",
    ...(generalBullets.length > 0 ? generalBullets : ["  [chưa có ý tóm tắt từ ghi âm/viết tay]"]),
    ...(!data.maskedSpeech.trim() ? ["  Ghi âm hội thoại: [chờ ghi âm]"] : []),
    `(b) Đề nghị / Quý BN quan tâm\n  ${data.bnConcern || "[BS điền]"}`,
    "(c) Bảng Stick tiếp nhận (1)–(56)\n  [BS đánh dấu trên mẫu Word / chưa có dữ liệu Stick]",
  ];
  const sec5Lines = [
    "5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)",
    `  Định danh mạch viết tay: ${data.pulseSummary || "[chưa có trong nguồn]"}`,
    "  Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]",
  ];
  const sec6Lines = [
    "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ (MỤC 6 -> 12)",
    `  (0) Ưu tiên cắt nguy cơ${data.riskPriority.source ? ` [Nguồn: ${data.riskPriority.source}]` : ""}: ${data.riskPriority.text || "[BS điền]"}`,
    "  (1)–(10) Định hướng & chỉ định điều trị: [BS điền khi duyệt & xuất Word]",
    "  Mục 7/–12/ Phác đồ & hướng dẫn chuẩn Phòng khám Việt Y: [ghép khung chuẩn khi xuất Word]",
  ];
  const appendixALines = [
    "PHỤ LỤC A — CHỖ CHỮ VIẾT TAY CHƯA CHẮC (BS XEM LẠI)",
    ...(data.uncertainItems.length > 0
      ? data.uncertainItems.map((item, idx) => `  ${idx + 1}. ${item.contextLabel}: ${item.marker}`)
      : ["  Không ghi nhận chữ viết tay chưa chắc cần đối chiếu."]),
  ];

  return [
    buildSection1Lines(caseRecord, data.biometrics, data.examDate).join("\n"),
    sec2Lines.join("\n"),
    buildSection3Lines(computedLabs, labBullets).join("\n"),
    buildSection4Lines(data, doctorBullets).join("\n"),
    sec5Lines.join("\n"),
    sec6Lines.join("\n"),
    appendixALines.join("\n"),
  ].join("\n\n");
}