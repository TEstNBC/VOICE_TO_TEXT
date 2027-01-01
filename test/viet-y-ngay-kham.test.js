// Test T47 phần B: tự điền ngày khám từ nguồn khám. Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractExamDate } from "../lib/merge/viet-y-exam-date.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const CASE = { id: "CA-001", visitTime: "08:30", age: 42, gender: "Nam" };
const compose = (sources) => composeVietYDraft({ caseRecord: CASE, ...sources });
const examDateOf = (draft) => parseDraftForVietYTemplate(draft.split("\n")).metrics.examDateText;

const X = "24/12/2026";
const D = `Ngày khám: ${X}`;

const ACCEPTED = [
  D,
  "Ngày khám: 24-12-2026",
  "Ngày khám: 24.12.2026",
  "Ngày khám: 2026-12-24",
  "Ngày khám: 24 / 12 / 2026",
  "Ngày khám: ngày 24 tháng 12 năm 2026",
  "Ngày khám: ngày 24 tháng 12, năm 2026",
  "ngày khám là ngày 24 tháng 12 năm 2026.",
  `NGÀY KHÁM ${X}`,
  `- (viết tay) ${D}`,
  `Ngày khám bệnh: ${X}`,
  `Ngày khám | ${X}`,
  `Ngày khám: 08:30 ${X}`,
  `Ngày khám: 8h30 ${X}`,
  `${D} 08:30`,
  `Ngày khám: Thứ Năm, ${X}`,
  `Ngày khám: hôm nay ${X}`,
  D.normalize("NFD"),
  `Ngày sinh: 01/02/1984, ngày khám: ${X}`,
  `${D}, hẹn tái khám 31/12/2026`,
  `Tiền sử: đau dạ dày cũ | ${D}`,
  `Mã ca: CA-001 | ${D} | Phòng 2`,
  `Đau vai cũ\n${D}`,
  `Phiếu tái khám\n${D}`,
  `Lần khám trước: BV tỉnh\n\n${D}`,
];

const SUFFIXES = [
  " (sai)", " không đúng", " (đã hủy)", " (sửa: 25/12/2026)", " và 25/12/2026", " -> 25/12/2026", " chưa rõ",
  " (ước chừng)", ".?", " (ngày hẹn)", " là ngày hẹn", " (của lần trước)", " tại BV tỉnh (lần trước)",
  ", sai", "; đã hủy", ", (lần trước)", ", 25/12/2026", ". Chưa rõ",
];

const REJECTED = [
  ...SUFFIXES.map((suffix) => D + suffix),
  `Lần khám trước\n${D}`,
  `Lần khám trước:\nHA 150/90\n${D}`,
  `Lần khám trước. ${D}`,
  `Lần khám trước: BV tỉnh, ngày khám: ${X}`,
  `Lần khám gần nhất, ngày khám: ${X}`,
  `Lần khám trước | ${D}`,
  `Kết quả khám cũ\n${D}`,
  `LỊCH TÁI KHÁM\n${D}`,
  `Phiếu hẹn\n${D}`,
  `Lịch hẹn:\n- Giờ: 08:00\n- ${D}`,
  `Hẹn:\n- ${D}`,
  `Hẹn tái khám:\n${D}`,
  `Hẹn tái khám: 08:00, ngày khám ${X}`,
  `Hẹn tái khám 31/12/2026. ${D}.`,
  `Đề nghị quay lại vào ngày khám ${X}`,
  `Tiền sử: ngày khám ${X} phát hiện THA`,
  `Năm ngoái, ngày khám ${X}`,
  `Không có ngày khám: ${X}`,
  `Ghi sai ngày khám: ${X}`,
  `Ngày sinh/ngày khám: ${X}`,
  `Ngày sinh - ngày khám: ${X}`,
  `Hẹn ngày khám: ${X}`,
  `Hẹn tái khám: ngày khám ${X}`,
  `Hẹn khám: ${X}`,
  `Ngày sinh: ${X}`,
  `Ngày tái khám: ${X}`,
  `Ngày xét nghiệm: ${X}`,
  `Ngày khám trước: ${X}`,
  `Khám lần trước ngày ${X}`,
  "Ngày khám: 08:30",
  "Ngày khám: 31/02/2026",
  "Ngày khám: 24/12/2019",
  "Ngày khám: 24/12/2100",
  "Ngày khám: 24/12",
  "Ngày khám: 24/12/26",
  "Ngày khám: 24/12/202?",
  "Ngày khám: [24/12/2026?]",
  `${D}?`,
  `${D} [?]`,
  `${D} hoặc 25/12/2026`,
  "Ngày khám: 24/12-2026",
  `Ngày khám:\n${X}`,
  `Khám ngày ${X}`,
  X,
];

describe("T47 — đọc ngày khám", () => {
  for (const text of ACCEPTED) {
    test(`nhận: ${JSON.stringify(text)}`, () => assert.equal(extractExamDate([text]), "24/12/2026"));
  }
  for (const text of REJECTED) {
    test(`không nhận: ${JSON.stringify(text)}`, () => assert.equal(extractExamDate([text]), ""));
  }

  test("ngày, tháng một chữ số được thêm số 0", () => {
    assert.equal(extractExamDate(["Ngày khám: 5/1/2027"]), "05/01/2027");
  });

  test("nhiều nguồn cùng ngày thì lấy, khác ngày thì để trống", () => {
    assert.equal(extractExamDate(["Ngày khám: 24/12/2026", "Ngày khám: 2026-12-24"]), "24/12/2026");
    assert.equal(extractExamDate(["Ngày khám: 24/12/2026", "Ngày khám: 23/12/2026"]), "");
  });

  test("mệnh đề Ngày khám bị loại mang ngày khác thì để trống, cùng ngày thì vẫn nhận", () => {
    assert.equal(extractExamDate([D, "Ngày khám: 23/12/2026 (sai)"]), "");
    assert.equal(extractExamDate([`${D}\nNgày khám trước: 01/12/2026`]), X); // trường khác, không mâu thuẫn
    assert.equal(extractExamDate([D, `${D} (đã hủy)`]), X);
  });

  test("chuỗi dài chạy dưới 200 ms", () => {
    const long = [
      `${"hẹn ".repeat(2500)}. ${`${D} `.repeat(450)}`,
      `${D}, `.repeat(2000),
      `${D}\n`.repeat(2000),
      `Ngày khám:${" ".repeat(20000)}x`,
    ];
    for (const text of long) {
      const start = performance.now();
      extractExamDate([text]);
      const ms = performance.now() - start;
      console.log(`# ${text.length} ký tự: ${ms.toFixed(1)} ms`);
      assert.ok(ms < 200, `${ms} ms`);
    }
  });
});

describe("T47 — ngày khám trong bản nháp", () => {
  for (const key of ["speechText", "handwritingText", "doctorNote"]) {
    test(`đọc từ ${key}`, () => {
      const draft = compose({ [key]: "Ngày khám: 24/12/2026" });
      assert.match(draft, /\n {2}Ngày khám: 24\/12\/2026\n/);
      assert.equal(examDateOf(draft), "24/12/2026");
    });
  }

  test("không có ngày: mục 1 giữ nguyên từng ký tự", () => {
    const expected = [
      "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)",
      "  Mã ca khám: CA-001 | Mã hồ sơ: [chưa có trong nguồn]",
      "  Phiên khám: Khám · — · 08:30 · Chuyên khoa: —",
      "  Giới tính: Nam | Tuổi: 42 tuổi | Năm sinh: [chưa có trong nguồn]",
      "  Chiều cao: [chưa có trong nguồn] | Cân nặng: [chưa có trong nguồn] | BMI: [chưa có trong nguồn]",
    ].join("\n");
    assert.equal(compose({ handwritingText: "Đau đầu 2 tuần" }).split("\n\n")[0], expected);
  });

  test("ngày sinh không lọt ra thành ngày khám", () => {
    const draft = compose({ handwritingText: "Ngày sinh: 01/02/1984" });
    assert.doesNotMatch(draft, /Ngày khám|01\/02\/1984/);
  });
});

describe("T47 — đầu cuối ra ô Ngày của Word", () => {
  const dateCell = async (handwritingText) => {
    const mergedDraft = compose({ handwritingText });
    const body = { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] };
    const res = await exportApprovedCaseDocx({ user: DOCTOR, body });
    assert.equal(res.status, 200);
    const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
    const at = xml.indexOf('w14:paraId="4F70EB27"');
    const para = xml.slice(xml.lastIndexOf("<w:p ", at), xml.indexOf("</w:p>", at));
    return [...para.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
  };

  test("có ngày khám thì điền", async () => {
    assert.ok((await dateCell("Ngày khám: 24/12/2026")).includes("ngày 24/12/2026"));
  });

  test("không có ngày khám thì để trống (T126/T131: không in [BS điền])", async () => {
    const text = await dateCell("Đau đầu 2 tuần");
    assert.ok(text.includes("ngày ……/……/……") && !text.includes("[BS điền]"));
  });
});
