// T126 vòng 5: mở rộng cặp hai từ không phải tên, cho phép nhãn mạnh >= 3 từ vượt cặp này,
// và loại cụm lâm sàng "thị lực"/"thị giác"/"thị trường" khỏi luật Văn/Thị.
// Toàn bộ tên bệnh nhân trong tệp test là tên giả.

import assert from "node:assert/strict";
import test from "node:test";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { maskLabeledNames } from "../lib/word-export/name-guard.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";

const DOCTOR_USER = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo Một" };
const extractDocumentXml = (buffer) => readZipEntries(buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
const xmlText = (xml) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

// Các câu phải giữ nguyên ở cả dạng IN HOA và Hoa Chữ Đầu
const KEEP_CASES = [
  "BN TRƯƠNG LỰC CƠ GIẢM", "BN Trương Lực Cơ Giảm",
  "NGƯỜI BỆNH TRƯƠNG LỰC CƠ TĂNG", "Người bệnh Trương Lực Cơ Tăng",
  "BN LƯU KIM LUỒN", "BN Lưu Kim Luồn",
  "BN ĐINH NỘI TỦY", "BN Đinh Nội Tủy",
  "BN TĂNG THỊ LỰC", "BN Tăng Thị Lực",
  "BN LƯU HỒNG CẦU", "BN Lưu Hồng Cầu",
  "BN CAO KIM LOẠI", "BN Cao Kim Loại",
  "TÊN ĐINH LĂNG", "Tên Đinh Lăng",
  // Kiểm tra thêm "thị giác", "thị trường", nhãn mạnh 2 từ và vài cặp mới trong NON_NAME_PAIRS
  "BN TĂNG THỊ GIÁC", "BN Tăng Thị Giác",
  "BN TĂNG THỊ TRƯỜNG", "BN Tăng Thị Trường",
  "BN ĐINH KIRSCHNER", "BN Đinh Kirschner",
  "BN ĐỒNG KIM LOẠI", "BN Đồng Kim Loại",
  "Họ tên Phạm Vi",
];

// Các câu phải ẩn sạch phần tên
const MASK_CASES = [
  ["Họ tên Phạm Vi Giả", "Họ tên [đã ẩn]"],
  ["BN Trương Văn Giả", "BN [đã ẩn]"],
  ["BN Trương Giả", "BN [đã ẩn]"],
  ["BN Tăng Thị Giả", "BN [đã ẩn]"],
  ["BN Lưu Văn Giả", "BN [đã ẩn]"],
];

test("1. Giữ nguyên từng câu lâm sàng/cặp không phải tên (IN HOA và Hoa Chữ Đầu)", async (t) => {
  for (const line of KEEP_CASES) {
    await t.test(`giữ: ${line}`, () => assert.equal(maskLabeledNames(line), line));
  }
});

test("2. Ẩn sạch tên người ở nhãn mạnh >= 3 từ, họ rõ ràng và họ + Văn/Thị", async (t) => {
  for (const [input, expected] of MASK_CASES) {
    await t.test(`ẩn: ${input}`, () => assert.equal(maskLabeledNames(input), expected));
  }
});

test("3. Xuất Word qua exportApprovedCaseDocx: giữ nguyên câu lâm sàng và ẩn sạch tên trong document.xml", async () => {
  const keeps = [
    "BN TRƯƠNG LỰC CƠ GIẢM",
    "Người bệnh Trương Lực Cơ Tăng",
    "BN LƯU KIM LUỒN",
    "BN ĐINH NỘI TỦY",
    "BN TĂNG THỊ LỰC",
    "BN LƯU HỒNG CẦU",
    "BN CAO KIM LOẠI",
    "Tên Đinh Lăng",
  ];
  const masked = MASK_CASES.map(([input]) => input);
  const draft = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "(a) Nguyên nhân đến khám & diễn biến",
    ...keeps.map((l) => `- ${l}`),
    ...masked.map((l) => `- ${l}`),
  ].join("\n");

  const res = await exportApprovedCaseDocx({
    user: DOCTOR_USER,
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15", mergedDraft: toWordSafeDraft(draft), labItems: [] },
  });
  assert.equal(res.status, 200);
  const docText = xmlText(extractDocumentXml(res.buffer));

  for (const keep of keeps) assert.ok(docText.includes(keep), `File Word làm mất câu phải giữ: ${keep}`);
  for (const leaked of [/phạm\s+vi\s+giả/i, /trương\s+văn\s+giả/i, /trương\s+giả/i, /tăng\s+thị\s+giả/i, /lưu\s+văn\s+giả/i]) {
    assert.doesNotMatch(docText, leaked);
  }
  assert.ok(docText.includes("[đã ẩn]"));
});
