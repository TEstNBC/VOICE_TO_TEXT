// T126 vòng 3 (vòng cuối): kiểm chứng tách họ rõ ràng/trùng từ thường, luật Văn/Thị, mã ca, trả chữ "cao",
// nhãn mạnh 1 từ trước từ thường và dấu ngăn mở rộng (".", ",", "/", U+2009), kèm xuất Word qua exportApprovedCaseDocx.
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

test("1. Họ trùng từ thường sau nhãn yếu: giữ nguyên mọi câu lâm sàng (IN HOA và Hoa Chữ Đầu) và cụm 2 từ", () => {
  const keepLines = [
    "BN ĐỒNG Ý MỔ", "BN Đồng Ý Mổ", "BN DƯƠNG TÍNH", "BN Dương Tính",
    "BN CAO NGUY CƠ NGÃ", "BN Cao Nguy Cơ Ngã", "BN QUẢN LÝ THA", "BN Quản Lý THA",
    "BN LÂM SÀNG ỔN", "BN Lâm Sàng Ổn", "BN HỒNG CẦU THẤP", "BN Hồng Cầu Thấp",
    "BN LƯU VIỆN", "BN Lưu Viện", "BN LƯU Ý DỊ ỨNG", "BN Lưu Ý Dị Ứng",
    "BN ĐỒNG TỬ GIÃN", "BN Đồng Tử Giãn", "BN GIANG MAI", "BN Giang Mai",
    "BN THÔNG LIÊN THẤT", "BN Thông Liên Thất", "BN TIÊU HÓA KÉM", "BN Tiêu Hóa Kém",
    "BN HOÀNG ĐẢN", "BN Hoàng Đản", "BN CHU KỲ KINH", "BN Chu Kỳ Kinh",
    "BN CAO CHOLESTEROL", "BN Cao Cholesterol", "BN CAO ĐƯỜNG HUYẾT", "BN Cao Đường Huyết",
    "BN THÔNG BÁO MỔ", "BN Thông Báo Mổ", "BN THÁI ĐỘ HỢP TÁC", "BN Thái Độ Hợp Tác",
    "BN MAI NHẬP VIỆN", "BN Mai Nhập Viện", "BN TỪ HÀ NỘI", "BN Từ Hà Nội",
    "BN THÂN MÌNH ĐAU", "BN Thân Mình Đau", "BN BẠCH CẦU TĂNG", "BN Bạch Cầu Tăng",
    "BN CAO GIẢ", "BN Cao Giả",
  ];
  for (const line of keepLines) assert.equal(maskLabeledNames(line), line, `Ẩn nhầm: ${line}`);

  // Họ trùng từ thường có >= 3 từ và từ thứ 2 thuộc danh sách tên đệm có dấu thì vẫn ẩn
  for (const [input, expected] of [
    ["BN CAO ĐỨC GIẢ", "BN [đã ẩn]"], ["BN Hoàng Minh Giả", "BN [đã ẩn]"],
    ["BN Văn Đình Giả", "BN [đã ẩn]"], ["BN Diệp Quang Giả", "BN [đã ẩn]"], ["BN Bạch Ngọc Giả", "BN [đã ẩn]"],
  ]) {
    assert.equal(maskLabeledNames(input), expected, `Chưa ẩn: ${input}`);
  }
});

test("2. Từ thứ hai là 'Văn'/'Thị' luôn là tên với mọi nhãn; câu lâm sàng cùng họ vẫn giữ nguyên", () => {
  const mustMask = [
    ["Họ tên Triệu Văn Giả", "Họ tên [đã ẩn]"], ["HỌ TÊN TRIỆU VĂN GIẢ", "HỌ TÊN [đã ẩn]"],
    ["Người bệnh Đàm Thị Giả", "Người bệnh [đã ẩn]"], ["Họ tên Tăng Văn Giả", "Họ tên [đã ẩn]"],
    ["Họ tên Trầm Thị Giả", "Họ tên [đã ẩn]"], ["Người bệnh Lò Văn Giả", "Người bệnh [đã ẩn]"],
    ["Họ tên Nguyễn Thị Tuyến", "Họ tên [đã ẩn]"], ["Họ tên Nguyễn Văn Thừa", "Họ tên [đã ẩn]"],
  ];
  for (const [input, expected] of mustMask) assert.equal(maskLabeledNames(input), expected, `Sai với: ${input}`);
  for (const line of ["BN TĂNG HUYẾT ÁP", "BN TRIỆU CHỨNG GIẢM", "BN ĐÀM NHIỀU"]) {
    assert.equal(maskLabeledNames(line), line, `Ẩn nhầm: ${line}`);
  }
});

test("3-5. Mã ca, trả lại chữ 'cao' trước từ lâm sàng, và nhãn mạnh 1 từ trước từ viết thường", () => {
  for (const line of ["Họ tên BN CA-002 đau đầu", "Họ tên CA-001", "Họ tên HS-2026-0101"]) {
    assert.equal(maskLabeledNames(line), line, `Ẩn nhầm mã ca: ${line}`);
  }
  assert.equal(maskLabeledNames("NGƯỜI BỆNH NGUYỄN VĂN GIẢ CAO HUYẾT ÁP"), "NGƯỜI BỆNH [đã ẩn] CAO HUYẾT ÁP");
  for (const line of [
    "Tên bệnh nhân Dị ứng penicillin", "Họ tên Bí mật", "Họ tên – Năm sinh",
    "TÊN BỆNH NHÂN DỊ ỨNG PENICILLIN", "HỌ TÊN ĐỊA CHỈ", "HỌ TÊN MÃ HỒ SƠ",
  ]) {
    assert.equal(maskLabeledNames(line), line, `Ẩn nhầm: ${line}`);
  }
});

test("6. Dấu ngăn mở rộng ('.', ',', '/', U+2009) và giới hạn dấu chấm/phẩy ở nhãn yếu", () => {
  const mustMask = [
    ["BN. Nguyễn Văn Giả", "BN. [đã ẩn]"], ["B/N Nguyễn Văn Giả", "B/N [đã ẩn]"],
    ["Họ tên, Nguyễn Văn Giả", "Họ tên, [đã ẩn]"], ["Họ tên.... Nguyễn Văn Giả", "Họ tên.... [đã ẩn]"],
    ["BN nữ, Nguyễn Thị Giả", "BN nữ, [đã ẩn]"], ["BN/ Nguyễn Văn Giả", "BN/ [đã ẩn]"],
    ["Họ\u2009tên\u2009Nguyễn\u2009Văn\u2009Giả", "Họ\u2009tên\u2009[đã ẩn]"],
    ["BN, Cao Văn Giả", "BN, [đã ẩn]"], ["BN. Trần Giả", "BN. [đã ẩn]"],
  ];
  for (const [input, expected] of mustMask) assert.equal(maskLabeledNames(input), expected, `Sai với: ${input}`);

  // Nhãn yếu kèm "." / ",": họ trùng từ thường không có "Văn"/"Thị" không được ẩn đầu câu sau
  for (const line of ["Khám cho BN. Cao Đức Giả", "Theo dõi BN, Hoàng Minh Giả", "Khám cho BN. Lưu Viện"]) {
    assert.equal(maskLabeledNames(line), line, `Ẩn nhầm đầu câu sau: ${line}`);
  }
});

test("7. Xuất Word qua exportApprovedCaseDocx: giữ nguyên >= 6 câu lâm sàng/mã ca và ẩn sạch >= 6 câu tên mới", async () => {
  const keptLines = [
    "BN ĐỒNG Ý MỔ", "BN DƯƠNG TÍNH", "BN CAO NGUY CƠ NGÃ", "BN LÂM SÀNG ỔN",
    "Họ tên BN CA-002 đau đầu", "Họ tên CA-001",
    "Tên bệnh nhân Dị ứng penicillin", "Họ tên Bí mật", "Họ tên – Năm sinh", "TÊN BỆNH NHÂN DỊ ỨNG PENICILLIN",
  ];
  const maskedInputs = [
    "Họ tên Triệu Văn Giả", "Người bệnh Đàm Thị Giả", "Họ tên Tăng Văn Giả", "Họ tên Trầm Thị Giả",
    "Người bệnh Lò Văn Giả", "Họ tên Nguyễn Thị Tuyến", "Họ tên Nguyễn Văn Thừa",
    "NGƯỜI BỆNH NGUYỄN VĂN GIẢ CAO HUYẾT ÁP", "BN. Nguyễn Văn Giả", "B/N Nguyễn Văn Giả",
    "Họ tên, Nguyễn Văn Giả", "Họ tên.... Nguyễn Văn Giả", "BN nữ, Nguyễn Thị Giả",
  ];
  const draft = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "(a) Nguyên nhân đến khám & diễn biến",
    ...keptLines.map((l) => `- ${l}`),
    ...maskedInputs.map((l) => `- ${l}`),
  ].join("\n");

  const res = await exportApprovedCaseDocx({
    user: DOCTOR_USER,
    body: { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15", mergedDraft: toWordSafeDraft(draft), labItems: [] },
  });
  assert.equal(res.status, 200);
  const docText = xmlText(extractDocumentXml(res.buffer));

  for (const keep of keptLines) assert.ok(docText.includes(keep), `File Word làm mất câu phải giữ: ${keep}`);
  assert.ok(docText.includes("NGƯỜI BỆNH [đã ẩn] CAO HUYẾT ÁP"));
  for (const leaked of [
    /triệu\s+văn\s+giả/i, /đàm\s+thị\s+giả/i, /tăng\s+văn\s+giả/i, /trầm\s+thị\s+giả/i,
    /lò\s+văn\s+giả/i, /nguyễn\s+thị\s+tuyến/i, /nguyễn\s+văn\s+thừa/i, /nguyễn\s+văn\s+giả/i, /nguyễn\s+thị\s+giả/i,
  ]) {
    assert.doesNotMatch(docText, leaked);
  }
});

test("8. Hiệu năng: dòng 60.000 ký tự chứa nhiều dấu chấm qua maskLabeledNames dưới 1 giây", () => {
  const longLines = [
    `Họ tên${".".repeat(60000)}đau đầu`,
    `${"BN. ".repeat(15000)}đau đầu`,
    `${"đau đầu ".repeat(7500)}Họ tên.... Nguyễn Văn Giả`,
  ];
  const t0 = performance.now();
  const results = longLines.map((l) => maskLabeledNames(l));
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 1000, `Quá chậm: ${elapsed.toFixed(1)}ms`);
  assert.ok(results[2].endsWith("Họ tên.... [đã ẩn]"));
});
