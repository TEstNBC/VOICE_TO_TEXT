// T105: chỉ bỏ soát bản nối sát khi dòng sau mở đầu đúng bằng "Đang dùng"/"Đang uống"; mọi chỗ khác giữ như cũ.
// Toàn bộ là dữ liệu giả theo mã ca CA-001.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { hasDrugWithDose, isClaudeDiagnosisOrRx } from "../lib/claude-draft/claude-rx-patterns.js";
import { filterSingleLineBase, isJoinedPairBlockedBase } from "../lib/claude-draft/draft-line-filter.js";
import {
  containsUnauthorisedDiagnosisOrRx,
  maskResidualPii,
  normalizeNoAccent,
} from "../lib/merge/pii-and-rx-guard.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { unifyDigitDashes } from "../lib/temp-sources/transcript-text.js";
import { MAJOR_SECTION_RULES } from "../lib/word-export/viet-y-draft-parser-helpers.js";

const CA001 = getCaseForUser({ id: "user_bacsi1_demo", role: "doctor" }, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const bullet = (line) => `- ${line} [Nguồn: ghi âm]`;

// Trả mảng true/false: dòng nào còn trong ô 4(g) sau sanitizeClaudeDraft
function kept(lines) {
  const draft = replaceEditableBlockInDraft(SKELETON, "sec4fg", lines.map(bullet).join("\n"));
  const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
  assert.equal(res.ok, true, res.error);
  const block = extractEditableBlocksFromDraft(res.text).blocks.sec4fg || "";
  return lines.map((line) => block.includes(`- ${line} [`));
}

// Cắt giữa từ rồi viết hoa phần sau: từng dòng lọt qua, chỉ soát cặp mới chặn được
const MID_WORD_SPLITS = [
  ["Kê đ", "Ơn amoxicillin"], ["Kê đơ", "N amoxicillin"], ["Đơ", "N thuốc paracetamol"],
  ["Đơn t", "Huốc paracetamol"], ["Đơn th", "Uốc paracetamol"], ["Đơn thu", "Ốc paracetamol"],
  ["Đơn thuố", "C paracetamol"], ["Bệnh nhân b", "Ị viêm phổi"], ["Bệnh nhân bị v", "Iêm phổi"],
  ["Bệnh nhân bị vi", "Êm phổi"], ["Bệnh nhân bị viê", "M phổi"], ["Đi", "Ều trị: kháng sinh"],
  ["Điề", "U trị: kháng sinh"], ["Điều t", "Rị: kháng sinh"], ["Điều tr", "Ị: kháng sinh"],
  ["Ph", "Ác đồ lao"], ["Phá", "C đồ lao"], ["Phác đ", "Ồ lao"],
  ["Email bacsi@e", "Xample.com"], ["Email bacsi@ex", "Ample.com"], ["Email bacsi@exa", "Mple.com"],
  ["Email bacsi@exam", "Ple.com"], ["Email bacsi@examp", "Le.com"], ["Email bacsi@exampl", "E.com"],
  ["Đị", "A chỉ: 12 Lê Lợi"], ["Địa c", "Hỉ: 12 Lê Lợi"], ["Địa ch", "Ỉ: 12 Lê Lợi"],
  ["Họ t", "Ên: Nguyễn Văn An"], ["Họ tê", "N: Nguyễn Văn An"],
];

// Danh sách động từ chỉnh thuốc viết độc lập với regex trong code (soát lần 2 tìm ra các động từ này lọt)
const ADJUST_VERBS_INDEPENDENT = [
  "Ngưng thuốc", "Ngưng uống", "Ngưng hẳn", "Chuyển", "Hạ", "Hạ liều", "Cắt", "Cắt liều", "Thay bằng", "Thôi",
  "Bớt", "Chỉnh liều", "Bỏ thuốc", "Dừng uống", "Giảm bớt", "Thay thế", "Điều chỉnh", "Tăng liều", "Nâng liều",
];

describe("T105 — giữ lại hai dòng hợp lệ", () => {
  test("dòng sau mở đầu 'Đang dùng'/'Đang uống' thì giữ cả hai", () => {
    for (const pair of [
      ["Ho khan", "Đang dùng metformin"],
      ["Dị ứng thuốc: penicillin", "Đang dùng amlodipin, metformin"],
      ["Ngủ kém", "Đang uống losartan"],
      ["Đau đầu nhiều", "Đang uống paracetamol"],
      ["Mệt mỏi", "Đang dùng amlodipin"],
    ]) assert.deepEqual(kept(pair), [true, true], pair.join(" / "));
  });

  test("chữ NFD cũng được nhận ra ở hàm soát cặp", () => {
    assert.equal(isJoinedPairBlockedBase(bullet("Ho khan"), bullet("Đang dùng metformin".normalize("NFD"))), false);
  });

  test("giới hạn đã biết: 'Ăn uống được' + tên thuốc đọc như 'uống <thuốc>' nên vẫn bỏ như main", () => {
    assert.deepEqual(kept(["Ăn uống được", "Đang dùng amlodipin"]), [false, false]);
  });

  test("giới hạn đã biết: chữ 'tăng' của 'tăng huyết áp' khớp NEW_ORDER_PATTERN, thiếu dấu chấm vẫn bỏ", () => {
    assert.deepEqual(kept(["Tiền sử tăng huyết áp 5 năm", "Đang dùng amlodipin"]), [false, false]);
    assert.deepEqual(kept(["Tiền sử tăng huyết áp 5 năm.", "Đang dùng amlodipin"]), [true, true]);
  });
});

describe("T105 — vẫn bỏ như cũ", () => {
  test("từ/số bị cắt qua 2 dòng và câu cắt giữa từ viết hoa", () => {
    for (const pair of [
      ["amlo", "dipin 5mg"], ["Paracetamol 5", "00mg"], ["SĐT 0912", "345678"], ["CCCD 001203", "004567"],
      ["Chẩn", "đoán viêm phổi"], ["Amlo", "DIPIN 5MG"], ...MID_WORD_SPLITS,
    ]) assert.deepEqual(kept(pair), [false, false], pair.join(" / "));
  });

  test("bản có dấu cách bị chặn thì vẫn bỏ dù dòng sau viết hoa", () => {
    for (const pair of [
      ["KL", "Viêm phổi"], ["Bệnh nhân Nguyễn", "Văn An"], ["Amoxicillin", "500mg"],
      ["Kê", "Đang dùng amoxicillin"], ["Tăng", "Đang dùng amlodipin"], ["KL", "Đang dùng metformin"],
      ["Bệnh nhân Nguyễn", "Đang dùng metformin"], ["Bệnh nhân Nguyễn", "Đang uống losartan"],
    ]) assert.deepEqual(kept(pair), [false, false], pair.join(" / "));
  });

  test("dòng trước là động từ chỉnh thuốc thì vẫn bỏ cả hai (soát lại T105)", () => {
    for (const pair of [
      ["Tự ngưng", "Đang dùng amlodipin"], ["Ngưng", "Đang dùng metformin"], ["Ngừng", "Đang dùng metformin"],
      ["Tạm ngưng", "Đang dùng metformin"], ["giảm liều", "Đang dùng metformin"], ["Giảm", "Đang dùng metformin"],
      ["Dừng", "Đang dùng metformin"], ["Bỏ", "Đang uống losartan"], ["Thay", "Đang dùng losartan"],
      ...ADJUST_VERBS_INDEPENDENT.flatMap((v) => [[v, "Đang dùng metformin"], [`Tự ${v.toLowerCase()}`, "Đang uống losartan"]]),
    ]) assert.deepEqual(kept(pair), [false, false], pair.join(" / "));
  });

  test("dấu câu ngay sau 'Đang dùng/uống' không làm lọt (soát lần 3)", () => {
    for (const pair of [
      ["Losartan ngày", "Đang uống,2 lần"], ["Đơn", "Đang dùng: thuốc paracetamol"], ["Kháng sinh", "Đang dùng (amlodipin"],
      ["Kháng sinh", "Đang dùng – amlodipin"], ["Kháng sinh", "Đang dùng / amlodipin"], ["Kháng sinh", "Đang dùng | amlodipin"],
    ]) assert.deepEqual(kept(pair), [false, false], pair.join(" / "));
    assert.deepEqual(kept(["Ho khan", "Đang dùng: metformin"]), [true, true]);
  });

  test("dòng 'Đang dùng' kèm liều luôn bị bỏ", () => {
    assert.equal(kept(["Kê", "Đang dùng amoxicillin 500mg"])[1], false);
    assert.equal(kept(["Ho khan", "Đang uống metformin 500mg"])[1], false);
  });

  test("tên đầy đủ trước 'Đang dùng' vẫn bị che", () => {
    assert.deepEqual(kept(["Bệnh nhân Nguyễn Văn An", "Đang dùng metformin"]), [false, true]);
  });
});

// --- So sánh ngẫu nhiên với bản cũ (chép nguyên logic soát cặp trước T105) ---
function isJoinedUnsafeOld(joined) {
  const nfkc = unifyDigitDashes(joined.normalize("NFKC"));
  if (maskResidualPii(nfkc) !== nfkc) return true;
  if (/^(?:[-*•#–—]\s*)?PHỤ\s+LỤC\b/i.test(nfkc.trim())) return true;
  if (MAJOR_SECTION_RULES.some(([, re]) => re.test(nfkc.trim()))) return true;
  const norm = normalizeNoAccent(nfkc);
  if (!norm) return false;
  return (
    /\bybs\s+(?:ket\s+luan|nhan\s+dinh)\b/.test(norm) ||
    hasDrugWithDose(norm) ||
    isClaudeDiagnosisOrRx(norm) ||
    containsUnauthorisedDiagnosisOrRx(nfkc)
  );
}

const PIECES = [
  "Ho khan", "Sốt nhẹ", "Đau đầu", "Tiền sử tăng huyết áp 5 năm", "Dị ứng thuốc: penicillin", "amlodipin",
  "metformin", "Amoxicillin", "500mg", "5", "00mg", "2 lần/ngày", "SĐT 0912", "345678", "CCCD 001203", "004567",
  "Bệnh nhân Nguyễn", "Văn An", "KL", "Viêm phổi", "Chẩn", "đoán viêm phổi", "Kê", "tăng", "Thuốc:", "Theo dõi",
  "Đang dùng", "Đang uống", "Đang dùng metformin", "Đang uống losartan", "Đang dùng amlodipin 5mg", "đang dùng",
  "ĐANG DÙNG", "Đang dùngthuốc", "amlo", "dipin", "Tự ngưng", "Ngưng", "giảm liều", "Dừng", "Bỏ", "Thay", ...ADJUST_VERBS_INDEPENDENT,
];

describe("T105 — chỉ nới đúng chỗ (ngẫu nhiên 2000 cặp)", () => {
  test("cặp được nới luôn có B mở đầu 'Đang dùng/uống', bản có dấu cách và từng dòng đơn đều an toàn", (t) => {
    let seed = 105;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const part = () => {
      const first = PIECES[rnd(PIECES.length)];
      return rnd(3) === 0 ? `${first} ${PIECES[rnd(PIECES.length)]}` : first;
    };
    let relaxed = 0;
    for (let i = 0; i < 2000; i++) {
      const a = part();
      const b = rnd(2) === 0 ? `Đang ${rnd(2) ? "dùng" : "uống"} ${part()}` : part();
      // Đúng như đường chạy thật: chỉ soát cặp giữa hai dòng đã qua bộ lọc từng dòng
      const lineA = filterSingleLineBase(bullet(a), "sec4fg");
      const lineB = filterSingleLineBase(bullet(b), "sec4fg");
      if (lineA === null || lineB === null) continue;
      const strip = (line) => line.replace(/^- /, "").replace(/\[Nguồn:[^\]]*\]/g, "").trim();
      const [bodyA, bodyB] = [strip(lineA), strip(lineB)];
      const spaced = isJoinedUnsafeOld(`${bodyA} ${bodyB}`);
      const before = spaced || isJoinedUnsafeOld(`${bodyA}${bodyB}`);
      const after = isJoinedPairBlockedBase(lineA, lineB);
      const label = `${a} / ${b}`;
      if (after) assert.ok(before, `Bản mới chặt hơn bản cũ: ${label}`);
      if (before && !after) {
        relaxed++;
        assert.match(bodyB, /^Đang\s+(?:dùng|uống)(?![\p{L}\p{M}])/u, label);
        assert.equal(spaced, false, label);
        assert.ok(!ADJUST_VERBS_INDEPENDENT.some((v) => bodyA.toLowerCase().endsWith(v.toLowerCase())), label);
      }
    }
    assert.ok(relaxed > 0, "Vòng ngẫu nhiên không sinh được cặp nào được nới");
    t.diagnostic(`T105: ${relaxed} cặp được nới`);
  });
});
