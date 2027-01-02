// T126 vòng 4: "thị lực" không bị ẩn nhầm, họ trùng từ thường, cặp hai từ không phải tên, tên đệm mới, dấu chấm sau nhãn mạnh.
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

// Đổi câu IN HOA sang Hoa Chữ Đầu (giữ nguyên nhãn BN và các số)
const toTitle = (s) => s.split(" ").map((w, i) => (i === 0 || /\d/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).join(" ");

const KEEP_UPPER = [
  "BN GIẢM THỊ LỰC", "BN CẬN THỊ NẶNG", "BN MẤT THỊ LỰC", "BN VIỄN THỊ HAI MẮT", "BN LOẠN THỊ NHẸ", "BN RỐI LOẠN THỊ GIÁC",
  "BN NGHIÊM TRỌNG", "BN HỒ SƠ ĐẦY ĐỦ", "BN PHẠM VI ĐAU RỘNG", "BN ĐINH RÂU MÔI TRÊN", "BN ĐINH NHỌT", "BN HUỲNH QUANG DƯƠNG TÍNH",
  "BN HỒNG CẦU THẤP", "BN HOÀNG ĐẢN", "BN TỪ PHƯƠNG XA", "BN TỪ THANH HÓA", "BN TỪ QUANG NAM",
];
const KEEP_OTHER = [
  "Họ tên Mất Thị Lực", "HỌ TÊN MẤT THỊ LỰC", "Tên Đinh Lăng", "TÊN ĐINH LĂNG",
  "Họ tên Hồ Sơ", "Họ tên Phạm Vi", "BN Phan Tả", "BN Phan Tả Diệp",
  "Họ tên Từ Thanh Hóa", "Đã hỏi họ tên. Panadol Extra 2 viên",
];
const KEEP_ALL = [...KEEP_UPPER, ...KEEP_UPPER.map(toTitle), ...KEEP_OTHER];

const MASK_CASES = [
  ["BN Chử Văn Giả", "BN [đã ẩn]"], ["BN Giàng Thị Giả", "BN [đã ẩn]"], ["HỌ TÊN SÙNG VĂN GIẢ", "HỌ TÊN [đã ẩn]"],
  ["BN Phùng Văn Giả", "BN [đã ẩn]"], ["BN Vương Thị Giả", "BN [đã ẩn]"], ["BN Phạm Văn Giả", "BN [đã ẩn]"],
  ["BN Hồ Ngọc Giả", "BN [đã ẩn]"], ["BN Hoàng Thu Giả", "BN [đã ẩn]"], ["BN Cao Mỹ Giả", "BN [đã ẩn]"],
  ["BN Trương Giả", "BN [đã ẩn]"], ["Họ tên, Nguyễn Văn Giả", "Họ tên, [đã ẩn]"],
  ["Họ tên.... Nguyễn Văn Giả", "Họ tên.... [đã ẩn]"], ["Họ tên.... Y Blô Niê", "Họ tên.... [đã ẩn]"],
  ["BN Từ Văn Giả", "BN [đã ẩn]"],
];

test("1. Giữ nguyên từng câu lâm sàng/thường (IN HOA và Hoa Chữ Đầu)", async (t) => {
  for (const line of KEEP_ALL) {
    await t.test(`giữ: ${line}`, () => assert.equal(maskLabeledNames(line), line));
  }
});

test("2. Ẩn sạch từng câu có tên thật (họ hiếm, họ chuyển nhóm, tên đệm mới, dấu chấm/phẩy)", async (t) => {
  for (const [input, expected] of MASK_CASES) {
    await t.test(`ẩn: ${input}`, () => assert.equal(maskLabeledNames(input), expected));
  }
});

test("3. Xuất Word qua exportApprovedCaseDocx: giữ nguyên câu thường và ẩn sạch tên trong document.xml", async () => {
  // Dùng đúng các câu trong đề (luật cũ NAME_AFTER_PATIENT_PATTERN ở pii-guard-patterns.js không đổi theo phạm vi vòng 4)
  const keeps = [
    "BN GIẢM THỊ LỰC", "BN HỒ SƠ ĐẦY ĐỦ", "BN PHẠM VI ĐAU RỘNG",
    "Tên Đinh Lăng", "Họ tên Mất Thị Lực", "BN TỪ THANH HÓA", "Đã hỏi họ tên. Panadol Extra 2 viên",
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
  for (const leaked of [
    /chử\s+văn/i, /giàng\s+thị/i, /sùng\s+văn/i, /phùng\s+văn/i, /vương\s+thị/i, /phạm\s+văn/i,
    /hồ\s+ngọc/i, /hoàng\s+thu/i, /cao\s+mỹ/i, /trương\s+giả/i, /nguyễn\s+văn/i, /y\s+blô\s+niê/i, /từ\s+văn/i,
  ]) {
    assert.doesNotMatch(docText, leaked);
  }
  assert.ok(docText.includes("[đã ẩn]"));
});
