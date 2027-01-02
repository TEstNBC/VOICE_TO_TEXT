// Kiểm thử T50a: ô "Sóng" vào đúng cột Sóng trong Bảng PI (không rơi sang cột PR(T)), giữ cách xếp theo thứ tự khi không có nhãn.
// Chỉ dùng dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";

const DOCTOR_DEMO = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo 1", email: "bs1@viety.local" };
const CASE_DEMO = { id: "CA-002", recordCode: "HS-2026-0102", gender: "Nữ", age: 40, room: "P102", visitTime: "09:00", visitType: "Tái khám", department: "Nội tổng quát" };

function parseSec4e(piLines) {
  return parseDraftForVietYTemplate([
    "4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)",
    "(e) Lưu lượng thẩm thấu máu nuôi tế bào PI 8 kinh",
    ...piLines,
  ]).piRows;
}

function getRow(rows, key) {
  return rows.find((r) => r.key === key);
}

// Giải nén word/document.xml trên RAM để kiểm đúng văn bản trong từng ô bảng PI
function extractDocXml(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  let pos = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < buf.readUInt16LE(eocd + 10); i += 1) {
    const nameLen = buf.readUInt16LE(pos + 28);
    if (buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8") === "word/document.xml") {
      const local = buf.readUInt32LE(pos + 42);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(start, start + buf.readUInt32LE(pos + 20));
      return (buf.readUInt16LE(pos + 10) === 0 ? raw : inflateRawSync(raw)).toString("utf8");
    }
    pos += 46 + nameLen + buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32);
  }
  throw new Error("Không tìm thấy word/document.xml");
}

function getParaTextById(xml, paraId) {
  const re = new RegExp(`<w:p\\b[^>]*w14:paraId="${paraId}"[^>]*>[\\s\\S]*?<\\/w:p>`);
  const m = xml.match(re);
  assert.ok(m, `Không tìm thấy đoạn paraId=${paraId}`);
  return Array.from(m[0].matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g), (t) => t[1]).join("");
}

describe("T50a — Xếp ô Bảng PI đúng cột theo nhãn và giữ tương thích dòng không nhãn", () => {
  test("1. Thiếu cả hai PR nhưng có Sóng: PR(T) và PR(P) là [trống], Sóng vào đúng cột wave", async () => {
    const rows = parseSec4e([
      "  Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 5,1 | Sóng: không đều",
    ]);
    const phoi = getRow(rows, "phoi");
    assert.equal(phoi.piLeft, "4,2");
    assert.equal(phoi.piRight, "5,1");
    assert.equal(phoi.prLeft, "[trống]");
    assert.equal(phoi.prRight, "[trống]");
    assert.equal(phoi.wave, "không đều");
    assert.equal(phoi.piLeftOut, false);
    assert.equal(phoi.piRightOut, false);

    // Xuyên luồng composer (bỏ 2 ô PR khi trống) -> parser -> xuất Word .docx
    const draft = composeVietYDraft({
      caseRecord: CASE_DEMO,
      speechText: "Khám định kỳ.",
      handwritingText: "Phổi (N.cái) | 4,2 | 5,1 | | | không đều",
      doctorNote: "",
      bulletDraft: "- Khám định kỳ. [Nguồn: ghi âm]",
      computedLabs: [],
    });
    assert.ok(draft.includes("Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 5,1 | Sóng: không đều"));

    const docxRes = await exportApprovedCaseDocx({
      user: DOCTOR_DEMO,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, mergedDraft: draft, labItems: [] },
    });
    assert.equal(docxRes.status, 200);
    const xml = extractDocXml(docxRes.buffer);
    // Form BADT mới: dòng PI Tay ghi "Phổi 4,2/5,1 – sóng: không đều", không in PR rỗng của Phổi
    const piSection = Array.from(
      xml.slice(xml.indexOf('w14:paraId="492BF5DC"'), xml.indexOf('w14:paraId="3683E066"')).matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g),
      (t) => t[1]
    ).join("");
    assert.ok(piSection.includes("Phổi 4,2/5,1 – sóng: không đều;") && !piSection.includes("Phổi 4,2/5,1 – PR"), piSection);
  });

  test("2. Thiếu một PR (bỏ nhãn PR(P), bỏ nhãn PR(T), hoặc ghi (trống)): cột thiếu là [trống], Sóng đúng cột", () => {
    const rows = parseSec4e([
      "  Tâm bào (Tay >3,5–<9): PI(T): 4,5 | PI(P): 5,2 | PR(T): 78 | Sóng: đều",
      "  Cơ tim (Tay >3,5–<9): PI(T): 4,8 | PI(P): 5,0 | PR(P): 81 | Sóng: loạn nhẹ",
      "  Thận (Chân >2,5–<7): PI(T): 3,4 | PI(P): 4,0 | PR(T): 74 | PR(P): (trống) | Sóng: yếu",
    ]);

    const tambao = getRow(rows, "tambao");
    assert.equal(tambao.piLeft, "4,5");
    assert.equal(tambao.piRight, "5,2");
    assert.equal(tambao.prLeft, "78");
    assert.equal(tambao.prRight, "[trống]");
    assert.equal(tambao.wave, "đều");

    const cotim = getRow(rows, "cotim");
    assert.equal(cotim.piLeft, "4,8");
    assert.equal(cotim.piRight, "5,0");
    assert.equal(cotim.prLeft, "[trống]");
    assert.equal(cotim.prRight, "81");
    assert.equal(cotim.wave, "loạn nhẹ");

    const than = getRow(rows, "than");
    assert.equal(than.piLeft, "3,4");
    assert.equal(than.piRight, "4,0");
    assert.equal(than.prLeft, "74");
    assert.equal(than.prRight, "[trống]");
    assert.equal(than.wave, "yếu");
  });

  test("3. Đủ cả năm ô có nhãn (kèm cờ ngoài ngưỡng PI)", () => {
    const rows = parseSec4e([
      "  Đại tràng (Tay >3,5–<9): PI(T): 3,2 [ngoài chuẩn < min] | PI(P): 6,5 | PR(T): 85 | PR(P): 86 | Sóng: sóng không đều nhẹ",
      "  Mật (Chân >2,5–<7): PI(T): 4,1 | PI(P): 7,4 [ngoài chuẩn > max] | PR(T): 79 | PR(P): 80 | wave: bình thường",
    ]);

    const daitrang = getRow(rows, "daitrang");
    assert.equal(daitrang.piLeft, "3,2");
    assert.equal(daitrang.piRight, "6,5");
    assert.equal(daitrang.prLeft, "85");
    assert.equal(daitrang.prRight, "86");
    assert.equal(daitrang.wave, "sóng không đều nhẹ");
    assert.equal(daitrang.piLeftOut, true);
    assert.equal(daitrang.piRightOut, false);

    const mat = getRow(rows, "mat");
    assert.equal(mat.piLeft, "4,1");
    assert.equal(mat.piRight, "7,4");
    assert.equal(mat.prLeft, "79");
    assert.equal(mat.prRight, "80");
    assert.equal(mat.wave, "bình thường");
    assert.equal(mat.piLeftOut, false);
    assert.equal(mat.piRightOut, true);
  });

  test("4. Dòng bác sĩ gõ tay không có nhãn: giữ cách xếp theo thứ tự như cũ, ô thiếu là [trống]", () => {
    const rows = parseSec4e([
      "Can tỳ (N.cái) | 3,1 | 4,4 | 76 | 77 | đều",
      "Dạ dày (kế cái) | 3,0 | 4,1",
      "Thận (N.giữa) | 3,4 | 4,0 | | | không đều",
      "Mật: 3,8 | 4,2 | 72 | 74 | nhẹ",
    ]);

    const canty = getRow(rows, "canty");
    assert.equal(canty.piLeft, "3,1");
    assert.equal(canty.piRight, "4,4");
    assert.equal(canty.prLeft, "76");
    assert.equal(canty.prRight, "77");
    assert.equal(canty.wave, "đều");

    const daday = getRow(rows, "daday");
    assert.equal(daday.piLeft, "3,0");
    assert.equal(daday.piRight, "4,1");
    assert.equal(daday.prLeft, "[trống]");
    assert.equal(daday.prRight, "[trống]");
    assert.equal(daday.wave, "[trống]");

    const than = getRow(rows, "than");
    assert.equal(than.piLeft, "3,4");
    assert.equal(than.piRight, "4,0");
    assert.equal(than.prLeft, "[trống]");
    assert.equal(than.prRight, "[trống]");
    assert.equal(than.wave, "không đều");

    const mat = getRow(rows, "mat");
    assert.equal(mat.piLeft, "3,8");
    assert.equal(mat.piRight, "4,2");
    assert.equal(mat.prLeft, "72");
    assert.equal(mat.prRight, "74");
    assert.equal(mat.wave, "nhẹ");
  });
});
