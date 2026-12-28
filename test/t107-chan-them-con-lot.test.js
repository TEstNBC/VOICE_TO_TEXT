// Kiểm thử T107: chặn thêm liều gam, số lần sau biệt dược EXTRA_DRUGS, tần suất có dấu chấm,
// khoảng cách giờ kèm thuốc, nhãn nhóm thuốc có tiền tố gạch/sao/số và nhãn Đánh giá:/Nhận định: đứng một mình.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { filterSingleLineBase, isExtraBlockedLine } from "../lib/claude-draft/draft-line-filter.js";
import { isClaudeMoreBlocked, isClaudeT107Blocked } from "../lib/claude-draft/claude-extra-block-more.js";
import { replaceEditableBlockInDraft, extractEditableBlocksFromDraft } from "../lib/merge/viet-y-editor-sync.js";
import { normalizeNoAccent } from "../lib/merge/pii-and-rx-guard.js";

const CASE_RECORD = { id: "T107-DEMO-01", date: "2026-12-28" };
const SKELETON = buildDraftSkeleton(CASE_RECORD);

// Chạy một dòng qua bộ lọc đủ luật sanitizeClaudeDraft và trả true nếu dòng đó bị giữ lại
function keptBySanitize(rawLine) {
  const line = /^[-*•–—]|\d+[.)]\s/.test(rawLine) ? `${rawLine} [Nguồn: ghi chú]` : `- ${rawLine} [Nguồn: ghi chú]`;
  const banNhap = replaceEditableBlockInDraft(SKELETON, "sec2a", line);
  const res = sanitizeClaudeDraft({ banNhap, caseRecord: CASE_RECORD });
  assert.equal(res.ok, true, `sanitizeClaudeDraft lỗi với dòng: ${rawLine} (${res.error})`);
  const sec2a = extractEditableBlocksFromDraft(res.text).blocks.sec2a ?? "";
  return sec2a.includes("Claude đọc");
}

const GROUPS = {
  "1) liều đơn vị gam": ["Amoxicillin một gam", "Amoxicillin 1 gam", "Paracetamol hai gam"],
  "2) số lần sau biệt dược EXTRA_DRUGS": ["Thuốc ho Bisolvon 2 lần", "Smecta 3 lần/ngày"],
  "3) viết tắt tần suất có dấu chấm": ["b.i.d", "t.i.d", "q.i.d", "q.d", "q.8h"],
  "4) khoảng cách giờ kèm tên thuốc": [
    "Amoxicillin mỗi 8 giờ",
    "Paracetamol cách mỗi 8 giờ",
    "Amoxicillin 8 giờ/lần",
    "Paracetamol mỗi 6-8 giờ",
  ],
  "5) nhãn nhóm thuốc có tiền tố gạch/sao/số": [
    "- - Kháng sinh amoxicillin",
    "* Hạ sốt paracetamol",
    "• Giảm đau ibuprofen",
    "1) Kháng sinh amoxicillin",
    "- * Hạ sốt paracetamol",
    "- • Giảm đau ibuprofen",
    "- 1) Giảm đau ibuprofen",
  ],
  "6) nhãn Đánh giá:/Nhận định: đứng một mình": ["Đánh giá:", "Nhận định:", "- Đánh giá:", "- Nhận định:"],
};

const MUST_KEEP = [
  "Đang dùng amlodipin",
  "Theo dõi huyết áp tại nhà",
  "Đau bụng cách đây 2 giờ",
  "Cơn đau cách 5 phút",
  "Nhập viện 3 lần",
  "Bỏ hút thuốc 2 năm",
  "Kết quả: glucose 5,6",
  "Tăng cân 5 kg",
  "Sỏi thận 3 viên",
  "Nhịp tim 78",
  "Đau đầu mỗi 8 giờ",
];

// Kiểm tra dòng có bị bản cũ (trước T107) bỏ hay không: luật gốc + T88 + T103 (không tính phần T107)
function wasBlockedBeforeT107(rawLine) {
  const line = /^[-*•–—]|\d+[.)]\s/.test(rawLine) ? `${rawLine} [Nguồn: ghi chú]` : `- ${rawLine} [Nguồn: ghi chú]`;
  const masked = filterSingleLineBase(line, "sec2a");
  if (masked === null) return true;
  if (isExtraBlockedLine(masked, true)) return true;
  const cleaned = normalizeNoAccent(masked.replace(/^[-*•–—]+\s*/, "").replace(/\[Nguồn:[^\]]*\]/gi, ""));
  return isClaudeMoreBlocked(cleaned) && !isClaudeT107Blocked(cleaned);
}

describe("T107: chặn thêm các kiểu liều/chẩn đoán còn lọt", () => {
  for (const [label, lines] of Object.entries(GROUPS)) {
    test(`chặn ${label} (thường, IN HOA, không dấu) qua sanitizeClaudeDraft`, () => {
      for (const line of lines) {
        assert.equal(keptBySanitize(line), false, `phải bị bỏ: ${line}`);
        assert.equal(keptBySanitize(line.toUpperCase()), false, `phải bị bỏ (IN HOA): ${line}`);
        assert.equal(keptBySanitize(normalizeNoAccent(line)), false, `phải bị bỏ (không dấu): ${line}`);
      }
    });
  }

  test("không chặn nhầm các dòng triệu chứng/chỉ số/tiền sử hợp lệ qua sanitizeClaudeDraft", () => {
    for (const line of MUST_KEEP) {
      assert.equal(keptBySanitize(line), true, `không được chặn nhầm: ${line}`);
      assert.equal(isClaudeT107Blocked(normalizeNoAccent(line)), false, `T107 chặn nhầm: ${line}`);
    }
  });

  test("tính chất tập con: mọi dòng bị bản cũ bỏ đều vẫn bị bản mới bỏ qua sanitizeClaudeDraft", () => {
    const sample = [
      ...MUST_KEEP,
      ...Object.values(GROUPS).flat(),
      "Kê amoxicillin",
      "Amoxicillin 500",
      "Amoxicillin năm trăm",
      "q8h",
      "cách 8 giờ",
      "Kết quả: viêm phổi",
      "Đánh giá: ổn định",
      "Nhận định: ổn định",
      "Kháng sinh amoxicillin",
      "KL viêm phổi",
      "Ho khan 3 ngày",
    ];
    for (const line of sample) {
      const oldBlocked = wasBlockedBeforeT107(line);
      const newBlocked = !keptBySanitize(line);
      if (oldBlocked) {
        assert.equal(newBlocked, true, `T107 không được nới dòng cũ đã bỏ: ${line}`);
      }
    }
  });

  test("hiệu năng: dòng rất dài 60.000 ký tự lặp mẫu chạy dưới 300 ms", () => {
    const longSamples = [
      normalizeNoAccent("amoxicillin a a ".repeat(3751) + "end"),
      normalizeNoAccent("smecta a b c d ".repeat(4001) + "end"),
      normalizeNoAccent("- ".repeat(30001) + "ha sot bang khan am"),
      normalizeNoAccent("moi 6-8 ".repeat(7501) + "dau dau"),
      normalizeNoAccent("b.i. ".repeat(12001) + "theo doi"),
    ];
    for (const text of longSamples) {
      assert.ok(text.length >= 60000, `chuỗi mẫu phải >= 60.000 ký tự (thực tế: ${text.length})`);
    }
    const start = performance.now();
    for (const text of longSamples) {
      isClaudeT107Blocked(text);
    }
    const elapsedMs = performance.now() - start;
    assert.ok(elapsedMs < 300, `mẫu T107 chạy quá chậm trên chuỗi 60.000 ký tự: ${elapsedMs.toFixed(1)} ms`);
  });
});
