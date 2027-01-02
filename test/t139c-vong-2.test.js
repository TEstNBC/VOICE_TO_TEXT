// Test T139 Vòng 2: 6 điểm sau soát (Mục 1 ẩn dòng định danh đã che, từ quan hệ 2 chữ, tên thứ 2, "ÔNG",
// mất số sau "huyết áp của mẹ cao", nhiều cụm mạch/SpO2/nhịp thở chen giữa) — chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import test from "node:test";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { maskLabeledNames } from "../lib/word-export/name-guard.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { buildPreviewData } from "../lib/word-preview/preview-data.js";

const DOCTOR_USER = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo Một" };
const CASE_FIXTURE = {
  id: "CA-001", recordCode: "HS-2026-0101", gender: "Nam", age: 42,
  room: "Phòng 01", visitTime: "08:30", visitType: "Khám mới", department: "Nội tổng quát",
};
const spoken = (speechText) => extractVietYClinicalData({ speechText }).spokenVitals;
const xmlText = (buf) => [...readZipEntries(buf).find((e) => e.name === "word/document.xml").data.toString("utf8")
  .matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

async function exportDocText(draft) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR_USER,
    body: {
      caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:15",
      mergedDraft: toWordSafeDraft(draft), labItems: [],
    },
  });
  assert.equal(res.status, 200);
  return xmlText(res.buffer);
}

// Điểm 1: Mục 1 bỏ cả dòng khi sau nhãn người nhà/thân nhân và từ quan hệ bắt đầu bằng [đã ẩn]
test("T139v2 điểm 1: Mục 1 bỏ hoàn toàn dòng định danh người nhà/thân nhân (kể cả tên 2, địa chỉ, IN HOA) nhưng vẫn in câu bệnh sử", async () => {
  const bodies = [
    "Nguyễn Văn Giả và Trần Thị Giả",
    "vợ Trần Thị Giả, con trai Lê Văn Giả",
    "Lê Văn Giả (vợ Trần Thị Giả)",
    "Nguyễn Văn Giả, thôn Giả Định xã Giả Hòa",
    "Nguyễn Thị Kim Tuyến",
  ];
  const sec1DropLines = bodies.flatMap((b) => [
    `  Người nhà: ${b}`, `  Thân nhân: ${b}`, `  NGƯỜI NHÀ: ${b.toUpperCase()}`, `  THÂN NHÂN: ${b.toUpperCase()}`,
  ]);
  const draft = [
    "1/ THÔNG TIN CÁ NHÂN", ...sec1DropLines, "  Người nhà: mẹ bị THA", "  Người nhà: COPD, ĐTĐ",
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN", "- Đau đầu nhẹ",
  ].join("\n");

  const docText = await exportDocText(draft);
  for (const leaked of [/\[đã ẩn\]/i, /trần\s+thị\s+giả/i, /lê\s+văn\s+giả/i, /thôn\s+giả\s+định/i, /xã\s+giả\s+hòa/i, /kim\s+tuyến/i, /\btuyến\b/i]) {
    assert.doesNotMatch(docText, leaked, `Mục 1 vẫn in: ${leaked}`);
  }
  assert.ok(docText.includes("Người nhà: mẹ bị THA") && docText.includes("Người nhà: COPD, ĐTĐ"));
});

// Điểm 2: 18 từ quan hệ hai chữ sau nhãn người nhà ở Mục 2..6 và bỏ dòng ở Mục 1
test("T139v2 điểm 2: từ quan hệ hai chữ sau nhãn người nhà được giữ nguyên, tên bị ẩn ở Mục 2..6 và không lọt ở Mục 1", async () => {
  const kin2 = [
    "anh trai", "em trai", "em gái", "chị gái", "con dâu", "con rể", "cháu nội", "cháu ngoại",
    "mẹ ruột", "bố ruột", "ông nội", "ông ngoại", "bà nội", "bà ngoại", "mẹ vợ", "mẹ chồng", "bố vợ", "bố chồng",
  ];
  for (const k of kin2) {
    assert.equal(maskLabeledNames(`Người nhà: ${k} Nguyễn Văn Giả`), `Người nhà: ${k} [đã ẩn]`);
    assert.equal(maskLabeledNames(`NGƯỜI NHÀ: ${k.toUpperCase()} NGUYỄN VĂN GIẢ`), `NGƯỜI NHÀ: ${k.toUpperCase()} [đã ẩn]`);
  }
  const draft = [
    "1/ THÔNG TIN CÁ NHÂN", "  Người nhà: anh trai Nguyễn Văn Giả", "  Thân nhân: mẹ chồng Trần Thị Giả", "  NGƯỜI NHÀ: ÔNG NỘI LÊ VĂN GIẢ",
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN", "- Người nhà: anh trai Nguyễn Văn Giả",
    "4/ BỘ TỨ CHUẨN KCB VIỆT Y", "(g) Tiền sử, ưu tiên cắt nguy cơ", "- Người nhà: con dâu Phạm Thị Giả hỗ trợ theo dõi",
    "5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)", "- Người nhà: bố vợ Đặng Văn Giả đưa đi khám",
    "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ", "- Người nhà: cháu ngoại Vũ Thị Giả nhận đơn thuốc",
  ].join("\n");

  const docText = await exportDocText(draft);
  for (const leaked of [/nguyễn\s+văn\s+giả/i, /trần\s+thị\s+giả/i, /lê\s+văn\s+giả/i, /phạm\s+thị\s+giả/i, /đặng\s+văn\s+giả/i, /vũ\s+thị\s+giả/i, /mẹ\s+chồng/i, /ông\s+nội/i]) {
    assert.doesNotMatch(docText, leaked, `Không được lọt: ${leaked}`);
  }
  for (const keep of [
    "Người nhà: anh trai [đã ẩn]", "Người nhà: con dâu [đã ẩn] hỗ trợ theo dõi",
    "Người nhà: bố vợ [đã ẩn] đưa đi khám", "Người nhà: cháu ngoại [đã ẩn] nhận đơn thuốc",
  ]) assert.ok(docText.includes(keep), `Thiếu dòng Mục 2..6: ${keep}`);
});

// Điểm 3: tên thứ hai trên cùng dòng ở Mục 2..6 sau "và", ",", ";", "("
test("T139v2 điểm 3: ẩn tên thứ hai trên cùng dòng sau nhãn người nhà, giữ nguyên phần mô tả bệnh", async () => {
  const cases = [
    ["Người nhà: vợ Trần Thị Giả, con trai Lê Văn Giả", "Người nhà: vợ [đã ẩn], con trai [đã ẩn]"],
    ["Người nhà: Nguyễn Văn Giả và Trần Thị Giả", "Người nhà: [đã ẩn] và [đã ẩn]"],
    ["NGƯỜI NHÀ: NGUYỄN VĂN GIẢ VÀ TRẦN THỊ GIẢ", "NGƯỜI NHÀ: [đã ẩn] VÀ [đã ẩn]"],
    ["Người nhà: Lê Văn Giả (vợ Trần Thị Giả)", "Người nhà: [đã ẩn] (vợ [đã ẩn])"],
    ["Người nhà: Nguyễn Văn Giả; Trần Thị Giả", "Người nhà: [đã ẩn]; [đã ẩn]"],
    ["Người nhà: Nguyễn Văn Giả, đau đầu 3 ngày", "Người nhà: [đã ẩn], đau đầu 3 ngày"],
  ];
  for (const [inp, exp] of cases) assert.equal(maskLabeledNames(inp), exp);

  const draft = [
    "2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN",
    "- Người nhà: vợ Trần Thị Giả, con trai Lê Văn Giả", "- Người nhà: Nguyễn Văn Giả, đau đầu 3 ngày",
    "6/ ĐỊNH HƯỚNG ĐIỀU TRỊ", "- Người nhà: Nguyễn Văn Giả và Trần Thị Giả",
  ].join("\n");
  const previewText = buildPreviewData({ mergedDraft: draft, currentCase: CASE_FIXTURE, labItems: [] }).draftLines.join("\n");
  const docText = await exportDocText(draft);
  for (const txt of [previewText, docText]) {
    assert.ok(txt.includes("Người nhà: vợ [đã ẩn], con trai [đã ẩn]"));
    assert.ok(txt.includes("Người nhà: [đã ẩn] và [đã ẩn]"));
    assert.ok(txt.includes("Người nhà: [đã ẩn], đau đầu 3 ngày"));
    assert.doesNotMatch(txt, /trần\s+thị\s+giả|lê\s+văn\s+giả|nguyễn\s+văn\s+giả/i);
  }
});

// Điểm 4: "ÔNG" sau nhãn người nhà chỉ coi là họ khi từ sau là "Văn"/"Thị"; nhãn cũ không đổi
test("T139v2 điểm 4: không hiểu nhầm 'ÔNG' là họ sau nhãn người nhà và giữ nguyên hành vi nhãn cũ", () => {
  for (const keep of ["NGƯỜI NHÀ: ÔNG THANH TOÁN VIỆN PHÍ", "NGƯỜI NHÀ: ÔNG BẢO LÃNH VIỆN PHÍ", "NGƯỜI NHÀ: ÔNG CÔNG NHÂN"]) {
    assert.equal(maskLabeledNames(keep), keep);
  }
  assert.equal(maskLabeledNames("Người nhà: Ông Văn Giả"), "Người nhà: [đã ẩn]");
  assert.equal(maskLabeledNames("NGƯỜI NHÀ: ÔNG THỊ GIẢ"), "NGƯỜI NHÀ: [đã ẩn]");
  assert.equal(maskLabeledNames("NGƯỜI NHÀ: ÔNG NGUYỄN VĂN GIẢ"), "NGƯỜI NHÀ: ÔNG [đã ẩn]");
  assert.equal(maskLabeledNames("Họ tên: Ông Thanh Giả"), "Họ tên: [đã ẩn]");
  assert.equal(maskLabeledNames("Người bệnh: Ông Thanh Giả"), "Người bệnh: [đã ẩn]");
  assert.equal(maskLabeledNames("BN: Ông Bảo Giả"), "BN: [đã ẩn]");
  assert.equal(maskLabeledNames("Tên: Ông Công Giả"), "Tên: [đã ẩn]");
});

// Điểm 5: sau "huyết áp của mẹ cao/thấp" không kèm số, chỉ chặn mốc tay đứng một mình
test("T139v2 điểm 5: đọc đủ hai tay khi nói lại 'huyết áp tay trái' sau tiền sử người nhà, vẫn null với mốc tay trần", () => {
  for (const ok of [
    "huyết áp của mẹ cao, huyết áp tay trái 128/82, tay phải 130/84",
    "huyết áp bố cao, huyết áp tay trái 128/82, tay phải 130/84",
    "huyết áp của mẹ thấp, huyết áp tay trái 128/82, tay phải 130/84",
  ]) {
    const r = spoken(ok);
    assert.deepEqual([r.bpLeft?.display, r.bpRight?.display], ["128/82", "130/84"], `mất số với: ${ok}`);
  }
  for (const drop of [
    "huyết áp của mẹ cao, tay trái 160/100, tay phải 158/98",
    "huyết áp bố cao, tay trái 160/100, tay phải 158/98",
  ]) {
    const r = spoken(drop);
    assert.deepEqual([r.bpLeft, r.bpRight], [null, null], `không được nhận số với: ${drop}`);
  }
});

// Điểm 6: tối đa 3 cụm chen giữa (có phẩy), mạch đều/không đều, nhịp thở
test("T139v2 điểm 6: nhiều cụm mạch/SpO2/nhịp thở chen giữa không ra số sai tay, câu chuẩn vẫn đủ hai tay", () => {
  const mids = ["mạch 78, SpO2 98", "mạch đều 78", "mạch 78 không đều", "nhịp thở 18", "mạch 78, SpO2 98, nhịp thở 18"];
  for (const lead of ["Huyết áp hôm nay", "Huyết áp"]) {
    for (const [s1, s2] of [["trái", "phải"], ["phải", "trái"]]) {
      for (const sep of [", ", ". "]) {
        for (const mid of mids) {
          const text = `${lead} 128/82 ${mid} tay ${s1}${sep}130/84 ${mid} tay ${s2}`;
          const r = spoken(text);
          const [expL, expR] = s1 === "trái" ? ["128/82", "130/84"] : ["130/84", "128/82"];
          assert.ok(r.bpLeft === null || r.bpLeft.display === expL, `sai tay trái (${r.bpLeft?.display}) với: ${text}`);
          assert.ok(r.bpRight === null || r.bpRight.display === expR, `sai tay phải (${r.bpRight?.display}) với: ${text}`);
        }
      }
    }
  }
  const ok = spoken("huyết áp tay trái 128/82 mạch 78, SpO2 98, tay phải 130/84 mạch 80, SpO2 99");
  assert.deepEqual([ok.bpLeft?.display, ok.bpRight?.display], ["128/82", "130/84"]);
});

// Hiệu năng Vòng 2: dòng 60.000 ký tự dưới 1 giây
test("T139v2 hiệu năng: dòng 60.000 ký tự qua maskLabeledNames và extractVietYClinicalData dưới 1 giây", () => {
  const longName = `Người nhà: Nguyễn Văn Giả${", đau đầu".repeat(6700)}`;
  const longBp = "Huyết áp hôm nay 128/82 mạch 78, SpO2 98 tay trái, ".repeat(1200);
  assert.ok(longName.length >= 60000 && longBp.length >= 60000);
  const t0 = performance.now();
  const masked = maskLabeledNames(longName);
  spoken(longBp);
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 1000, `quá chậm: ${elapsed.toFixed(1)}ms`);
  assert.ok(masked.startsWith("Người nhà: [đã ẩn], đau đầu"));
});
