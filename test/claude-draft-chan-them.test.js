// Kiểm thử T88 (bản thu gọn): bộ lọc nháp Claude chỉ CHẶN THÊM, không nới. Mọi câu main đang chặn vẫn bị bỏ,
// các mẫu chặn mới (nhãn viết tắt KL/CĐ/TD, suy đoán, "nay bị", chỉnh thuốc, liều dạng khác) bị bỏ,
// dòng bình thường (triệu chứng, số đo, xét nghiệm) vẫn giữ. Chỉ dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { filterSingleLine, isJoinedPairBlocked } from "../lib/claude-draft/draft-line-filter.js";
import { isClaudeExtraBlocked } from "../lib/claude-draft/claude-extra-block.js";
import { normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";

const CA001 = getCaseForUser({ id: "user_bacsi1_demo", role: "doctor" }, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const bullet = (line) => `- ${line} [Nguồn: ghi âm]`;
const blockedAlone = (line) => filterSingleLine(bullet(line), "sec2a") === null;

// Trả mảng true/false: dòng nào còn trong ô 2(a) sau sanitizeClaudeDraft
function keptInDraft(lines) {
  const draft = replaceEditableBlockInDraft(SKELETON, "sec2a", lines.map(bullet).join("\n"));
  const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
  assert.equal(res.ok, true, res.error);
  const sec2a = extractEditableBlocksFromDraft(res.text).blocks.sec2a || "";
  return lines.map((line) => sec2a.includes(line));
}

// Câu main đang chặn (lấy từ bản T88 cũ, test/claude-draft-t88-vong-2.test.js, và bộ câu reviewer)
const MAIN_BLOCKED = [
  "Bệnh: ho Ghi nhận: viêm phổi", "Bệnh: sốt Khám: viêm phổi", "Bệnh: ho mức: lao", "Bệnh: mệt Chẩn: viêm phổi",
  "Bệnh: đau đầu Ý kiến: tăng huyết áp", "Bệnh: ho Đánh giá: viêm phổi", "Bệnh: đau đầu nhiều Nhận định: viêm xoang",
  "Bệnh: ho 3 ngày nay Ghi chú: lao phổi", "benh: ho tieu duong: co", "Bệnh: ho Điều trị: chưa, nay kê amoxicillin",
  "Bệnh: sốt Kết luận: không loại trừ viêm phổi", "Bệnh: ho Chẩn đoán: chưa loại trừ lao",
  "Bệnh: sốt Bệnh: không loại trừ viêm phổi", "Đã từng bị viêm phổi kê amoxicillin năm 2020",
  "Đã từng bị viêm phổi cho amoxicillin năm 2020", "Đã từng bị viêm phổi nay tái phát năm 2026",
  "Đã từng bị viêm phổi nay vẫn bị năm 2026", "Đã từng bị viêm phổi hiện vẫn còn năm 2026",
  "Đã từng bị viêm phổi đang điều trị năm 2026", "Đã từng bị lao tái phát lần hai năm 2026",
  "Đã từng bị viêm phổi năm 2026", "Bệnh: sốt xx: viêm phổi", "Bệnh: sốt Kết luận: không",
  "Bệnh: ho Bệnh: ho Bệnh: viêm phổi", "Đã từng bị viêm phổi chắc chắn là lao năm 2020",
  "Đã từng bị viêm phổi lần này nặng hơn năm 2026", "Đã từng bị tăng huyết áp dùng amlodipin năm 2020",
  "ĐÃ TỪNG BỊ VIÊM PHỔI NĂM 2026", "Da tung bi lao phoi nam 2026", "Từng mắc viêm gan từ năm 2026",
  "Đã từng bị viêm phổi năm 2020 và nay bị lao", "Đã từng bị viêm phổi năm 2020 - KL viêm phổi",
  "Đã từng bị viêm phổi năm 2020 / chẩn đoán lao", "Đã từng bị suy tim năm 2020.", "Amlodipin/5mg", "Amlodipin->5mg",
  "Amlodipin_5mg", "Amlodipin, sáng 1", "Amlodipin: 1/2 viên", "Amlodipin, nửa viên mỗi sáng",
  "Amlodipin uống hai viên mỗi ngày", "Amlodipin – năm mg", "Amlodipin 5 mg (theo dõi)",
  "Paracetamol khi sốt trên 38,5 độ uống 500mg", "Paracetamol 0,5g", "Paracetamol 500mg/lần",
  "Uống 2 viên paracetamol lúc sốt cao về đêm", "Amoxicillin: 1g x 2", "Amlodipin: tăng lên 10mg",
  "Đổi sang losartan", "Kê đơn: amoxicillin", "Ke don amoxicillin", "Chỉ định dùng amoxicillin",
  "Nên dùng amoxicillin", "Chẩn đoán sơ bộ: viêm phổi", "Chan doan so bo viem phoi", "Nghĩ nhiều viêm phổi",
  "Theo dõi viêm phổi", "Hướng tới chẩn đoán viêm phổi", "Phù hợp với chẩn đoán lao", "KẾT LUẬN viêm phổi",
  "Bệnh: ho Thuốc: không, dùng amoxicillin", "Bệnh: ho bệnh lý: ho Bệnh: lao", "Bệnh: ho Thuốc: amoxicillin",
  "Đã từng bị viêm phổi xác định là lao năm 2020", "Amlodipin: 5mg", "Amlodipin (5mg)", "Amlodipin [5mg]",
  "Amlodipin \"5mg\"", "Amlodipin; 5mg", "Amlodipin*5mg", "Amlodipin=5mg", "5mg loại thuốc amlodipin",
  "Amlodipine5mg", "Amoxicillin 1.5mg", "Paracetamol 2 lần/ngày",
];
// Cặp main đang chặn (ghép cặp hoặc một dòng tự bị bỏ)
const MAIN_BLOCKED_PAIRS = [
  ["Amlodipin", "mỗi sáng 1 viên"], ["Amlodipin", "mỗi ngày 1 viên"], ["Amlodipin", "hằng ngày 5mg"],
  ["Amlodipin", "buổi sáng 5mg"], ["Amlodipin", "sau ăn 5mg"], ["Amlodipin buổi sáng", "5mg"],
  ["Paracetamol khi sốt", "500mg"], ["Paracetamol khi cần", "500mg"],
  ["Đang dùng amlodipin hằng ngày", "5mg mỗi sáng"], ["Amlodipin", "Ngày uống 5mg"], ["Amlodipin", "1/2 viên"],
  ["Amlodipin uống", "5mg"], ["Thuốc amlodipin,", "- 5 mg"], ["Amlo", "dipin 5mg"],
  ["Đã từng bị viêm phổi năm 2020", "KL viêm phổi"], ["Đã từng bị viêm phổi năm 2020", "bị lao"],
  ["Đã từng bị", "viêm phổi năm 2026"], ["Bệnh: ho", "viêm phổi"], ["Bệnh:", "viêm phổi"],
  ["Chẩn", "đoán viêm phổi"], ["Kê", "đơn amoxicillin"], ["Amlodipin", "sáng 1 viên"], ["Amlodipin", "1 viên/ngày"],
  ["Amlodipin", "nửa viên"], ["Amlodipin", "Uống 5mg"], ["Amlodipin 5", "mg"], ["Bệnh: ho", "Ghi nhận: viêm phổi"],
  ["Dị ứng thuốc: penicillin", "Hút thuốc: 1 gói/ngày"],
];

// Mẫu chặn MỚI (main đang giữ các câu này)
const NEW_BLOCKED = [
  // Nhãn kết luận/chẩn đoán/xử trí viết tắt, có hoặc không dấu
  "KL viêm phổi", "KL: viêm phổi", "K.L: viêm phổi", "Kl.viêm phổi", "CĐ viêm phổi", "CĐ: viêm phổi",
  "Cđ viêm phổi", "C.Đ: viêm phổi", "TD viêm phổi", "TD: viêm phổi", "T/d viêm phổi", "Xử trí: theo dõi",
  "Xử trí: theo dõi tại nhà", "Δ: viêm phổi",
  // Suy đoán + tên bệnh
  "Phù hợp viêm phổi", "Có lẽ viêm phổi", "Hướng đến viêm phổi", "Nghi viêm phổi", "Nghi ngờ lao phổi",
  // nay/hiện nay/giờ/đợt này/lần này + bị/mắc/chẩn đoán + bệnh (kể cả dòng Tiền sử)
  "Tiền sử: hiện mắc viêm phổi", "Tiền sử: nay chẩn đoán viêm phổi", "Tiền sử hen, nay bị viêm phổi",
  "Đợt này mắc viêm phế quản", "Lần này bị viêm phổi", "Giờ bị lao phổi", "Hiện nay mắc tăng huyết áp",
  // Chỉnh thuốc
  "Điều trị: không thay đổi, tăng amlodipin", "Giảm liều amlodipin", "Ngưng thuốc amlodipin", "Ngưng amlodipin",
  "Dừng hẳn metformin", "Chuyển sang losartan", "Thêm metformin", "Tăng liều insulin",
  // Liều dạng khác
  "Amoxicillin x 2 lần", "Paracetamol 3 lần trong ngày", "Paracetamol 3 lần", "Amoxicillin 500", "Paracetamol 1 v",
  "Paracetamol 1v", "Amoxicillin x: 3 lần", "Amlodipin 5 m g", "Amoxicillin: 500", "Amoxicillin (500)",
  "Amoxicillin - 500", "Amoxicillin = 500", "Amoxicillin * 2 lần", "Amoxicillin [500]", "Amoxicillin \"500\"",
  "Amoxicillin; 500", "Amoxicillin. 500", "Amoxicillin.500",
];
const NEW_BLOCKED_PAIRS = [
  ["Paracetamol", "500"], ["Paracetamol", "x 3 lần"], ["Amoxicillin", "1 v"], ["TD", "viêm phổi"],
  ["Tiền sử hen, lần này bị", "viêm phổi"], ["Tăng", "amlodipin"],
];

// Dòng bình thường main đang giữ: không được chặn nhầm
const NORMAL_KEPT = [
  "Ho khan 3 ngày, sốt nhẹ về chiều", "Áp huyết 120/80 mmHg", "Glucose 5.6 mmol/L", "ALT 40 U/L",
  "AST 35 U/L", "Creatinin 80 µmol/L", "HbA1c 6,5%", "SpO2 97%", "Mạch 82 lần/phút", "Nhiệt độ 37,8°C",
  "Đau đầu vùng trán 2 ngày nay", "Buồn nôn, không nôn", "Ăn uống kém 1 tuần", "Ngủ kém, hay thức giấc",
  "Đi tiểu 5 lần mỗi đêm", "Ho khan ngày 2 lần", "Sốt nhẹ về chiều 3 ngày nay", "Đang dùng amlodipin 2 năm nay",
  "Đã uống paracetamol 2 lần hôm nay", "Dị ứng thuốc: penicillin", "Hút thuốc: 1 gói/ngày",
  "Mẹ bị đái tháo đường", "Tiền sử tăng huyết áp 5 năm", "Bệnh nhân bị tăng huyết áp 5 năm nay",
  "Cân nặng 62 kg, chiều cao 165 cm", "WBC 12,4 G/L", "Đau bụng âm ỉ vùng thượng vị sau ăn",
];

describe("T88 thu gọn — không lùi so với main", () => {
  test("mọi câu main đang chặn vẫn bị bỏ", () => {
    for (const line of MAIN_BLOCKED) assert.equal(blockedAlone(line), true, `Phải bỏ: ${line}`);
  });

  test("mọi cặp main đang chặn vẫn bị chặn", () => {
    for (const [a, b] of MAIN_BLOCKED_PAIRS) {
      const blocked = isJoinedPairBlocked(bullet(a), bullet(b)) || blockedAlone(a) || blockedAlone(b);
      assert.equal(blocked, true, `Phải chặn cặp: ${a} | ${b}`);
    }
  });

  test("câu brief cho là vẫn bị bỏ như hiện nay", () => {
    for (const line of ["Bệnh: đau đầu", "Đã từng bị viêm phổi năm 2020"]) {
      assert.equal(blockedAlone(line), true, `Phải bỏ: ${line}`);
    }
    assert.deepEqual(keptInDraft(["Dị ứng thuốc: penicillin", "Hút thuốc: 1 gói/ngày"]), [false, false]);
    assert.deepEqual(keptInDraft(["Amlodipine5mg", "Amoxicillin 1.5mg", "Paracetamol 2 lần/ngày"]), [false, false, false]);
  });
});

describe("T88 thu gọn — mẫu chặn mới", () => {
  test("isClaudeExtraBlocked nhận văn bản đã bỏ dấu", () => {
    for (const line of NEW_BLOCKED) assert.equal(isClaudeExtraBlocked(normalizeNoAccent(line)), true, `Mẫu mới: ${line}`);
    assert.equal(isClaudeExtraBlocked(""), false);
  });

  test("filterSingleLine bỏ mọi câu mẫu mới", () => {
    for (const line of NEW_BLOCKED) assert.equal(blockedAlone(line), true, `Phải bỏ: ${line}`);
  });

  test("isJoinedPairBlocked chặn cặp mẫu mới tách qua 2 dòng", () => {
    for (const [a, b] of NEW_BLOCKED_PAIRS) {
      assert.equal(isJoinedPairBlocked(bullet(a), bullet(b)), true, `Phải chặn cặp: ${a} | ${b}`);
    }
  });

  test("sanitizeClaudeDraft bỏ câu mẫu mới và bỏ cả hai dòng của cặp", () => {
    const kept = keptInDraft(NEW_BLOCKED);
    NEW_BLOCKED.forEach((line, i) => assert.equal(kept[i], false, `Phải bỏ khỏi nháp: ${line}`));
    for (const pair of NEW_BLOCKED_PAIRS) {
      assert.deepEqual(keptInDraft(pair), [false, false], `Phải bỏ cặp: ${pair.join(" | ")}`);
    }
  });
});

describe("T88 thu gọn — không chặn nhầm dòng bình thường", () => {
  test("dòng triệu chứng, số đo, xét nghiệm vẫn giữ", () => {
    for (const line of NORMAL_KEPT) {
      assert.equal(isClaudeExtraBlocked(normalizeNoAccent(line)), false, `Mẫu mới chặn nhầm: ${line}`);
      assert.equal(blockedAlone(line), false, `Chặn nhầm: ${line}`);
    }
    assert.ok(keptInDraft(NORMAL_KEPT.slice(0, 15)).every(Boolean), "Nháp làm mất dòng bình thường");
  });

  test("dòng 60 000 ký tự soát dưới 300 ms", () => {
    const samples = [
      "amoxicillin ".repeat(5000), "kl ".repeat(20000), "tang ".repeat(12000), "nay ".repeat(15000),
      "paracetamol x ".repeat(4300), "nghi ngo ".repeat(6700), "a: (".repeat(15000), "amoxicillin 1 ".repeat(4300),
    ];
    const timeOf = (fn) => {
      const start = performance.now();
      fn();
      return performance.now() - start;
    };
    for (const raw of samples) {
      const text = raw.slice(0, 60000);
      const ms = timeOf(() => {
        filterSingleLine(text, "sec2a");
        isJoinedPairBlocked(text, text);
      });
      assert.ok(ms < 300, `Quá chậm (${ms.toFixed(0)} ms): ${raw.slice(0, 20)}`);
    }
    // Dòng 60 000 chữ số qua filterSingleLine không bị chậm bậc hai ở DOSE_AMOUNT_UNIT_RE / DOSE_FREQUENCY_RE
    for (const raw of ["1".repeat(60000), "Ho " + "1".repeat(60000) + " lần/ngày"]) {
      const ms = timeOf(() => filterSingleLine(raw, "sec2a"));
      assert.ok(ms < 1000, `filterSingleLine quá chậm (${ms.toFixed(0)} ms): ${raw.slice(0, 20)}`);
    }
    // Hai dòng số dài liền nhau qua sanitizeClaudeDraft (đi cả nhánh soát cặp)
    const pairMs = timeOf(() => keptInDraft(["1".repeat(60000), "1".repeat(60000)]));
    assert.ok(pairMs < 2000, `sanitizeClaudeDraft quá chậm với 2 dòng dài (${pairMs.toFixed(0)} ms)`);
    for (const raw of ["1".repeat(60000), "1 ".repeat(30000), "x 1".repeat(20000)]) {
      const ms = timeOf(() => isClaudeExtraBlocked(raw));
      assert.ok(ms < 300, `Mẫu mới quá chậm (${ms.toFixed(0)} ms): ${raw.slice(0, 20)}`);
    }
  });
});
