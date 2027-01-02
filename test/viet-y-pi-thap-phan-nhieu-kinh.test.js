// Kiểm thử T50d: giữ đủ phần thập phân (',' hoặc '.'), dấu '?' và tách đúng đoạn của từng kinh khi ghi nhiều kinh trong một dòng.
// Chỉ dùng dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";

const DOCTOR_DEMO = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Demo 1", email: "bs1@viety.local" };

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

describe("T50d — Giữ phần thập phân, dấu '?' và tách đúng từng kinh trên cùng một dòng", () => {
  test("1. Dòng không có dấu '|': giữ đủ phần thập phân với dấu ',' và dấu '.'", () => {
    const commaRows = parseSec4e(["Phổi: PI(T): 4,2; PI(P): 5,1"]);
    const phoiComma = getRow(commaRows, "phoi");
    assert.equal(phoiComma.piLeft, "4,2");
    assert.equal(phoiComma.piRight, "5,1");
    assert.equal(phoiComma.prLeft, "[trống]");
    assert.equal(phoiComma.prRight, "[trống]");
    assert.equal(phoiComma.wave, "[trống]");
    assert.equal(phoiComma.piLeftOut, false);
    assert.equal(phoiComma.piRightOut, false);

    const dotRows = parseSec4e(["Phổi: PI(T): 4.2; PI(P): 5.1; PR(T): 80; PR(P): 82; Sóng: đều"]);
    const phoiDot = getRow(dotRows, "phoi");
    assert.equal(phoiDot.piLeft, "4.2");
    assert.equal(phoiDot.piRight, "5.1");
    assert.equal(phoiDot.prLeft, "80");
    assert.equal(phoiDot.prRight, "82");
    assert.equal(phoiDot.wave, "đều");
  });

  test("2. Một dòng nhiều kinh không có '|' và đảo thứ tự kinh: mỗi kinh nhận đúng số của mình", async () => {
    const line = "Phổi: PI(T): 4,2; PI(P): 5,1; Đại tràng: PI(T): 3,2; PI(P): 6,5";
    const reversed = "Đại tràng: PI(T): 3,2; PI(P): 6,5; Phổi: PI(T): 4,2; PI(P): 5,1";

    for (const input of [line, reversed]) {
      const rows = parseSec4e([input]);
      const phoi = getRow(rows, "phoi");
      const daitrang = getRow(rows, "daitrang");
      assert.equal(phoi.piLeft, "4,2", input);
      assert.equal(phoi.piRight, "5,1", input);
      assert.equal(phoi.piLeftOut, false, input);
      assert.equal(daitrang.piLeft, "3,2", input);
      assert.equal(daitrang.piRight, "6,5", input);
      assert.equal(daitrang.piLeftOut, true, input);
      assert.equal(daitrang.piRightOut, false, input);
      for (const other of ["tambao", "cotim", "canty", "daday", "than", "mat"]) {
        assert.equal(getRow(rows, other).piLeft, "[trống]", `${input} -> ${other}`);
        assert.equal(getRow(rows, other).piRight, "[trống]", `${input} -> ${other}`);
      }
    }

    // Xuyên luồng xuất Word .docx (form BADT mới) để xác nhận dòng PI Tay nhận đúng số Phổi và Đại tràng
    const draft = ["4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE", "(e) Bảng PI 8 kinh", line].join("\n");
    const docxRes = await exportApprovedCaseDocx({
      user: DOCTOR_DEMO,
      body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, mergedDraft: draft, labItems: [] },
    });
    assert.equal(docxRes.status, 200);
    const xml = extractDocXml(docxRes.buffer);
    const piSection = Array.from(
      xml.slice(xml.indexOf('w14:paraId="492BF5DC"'), xml.indexOf('w14:paraId="3683E066"')).matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g),
      (t) => t[1]
    ).join("");
    assert.ok(piSection.includes("Phổi 4,2/5,1") && piSection.includes("Đại tràng 3,2/6,5"), piSection);
  });

  test("3. Nhiều kinh cùng dòng có dấu '|' (cả xuôi và đảo thứ tự): Đại tràng không nhận số của Phổi", () => {
    const forward = "Phổi T: 2,2 | P: 5,8; Đại tràng T: 3,2 | P: 6,5";
    const reversed = "Đại tràng T: 3,2 | P: 6,5; Phổi T: 2,2 | P: 5,8";

    for (const input of [forward, reversed]) {
      const rows = parseSec4e([input]);
      const phoi = getRow(rows, "phoi");
      const daitrang = getRow(rows, "daitrang");
      assert.equal(phoi.piLeft, "2,2", input);
      assert.equal(phoi.piRight, "5,8", input);
      assert.equal(phoi.piLeftOut, true, input);
      assert.equal(phoi.piRightOut, false, input);
      assert.equal(daitrang.piLeft, "3,2", input);
      assert.equal(daitrang.piRight, "6,5", input);
      assert.equal(daitrang.piLeftOut, true, input);
      assert.equal(daitrang.piRightOut, false, input);
      assert.equal(getRow(rows, "than").piLeft, "[trống]", input);
    }
  });

  test("4. Số chưa chắc có dấu '?': giữ nguyên '4,2?' và '4.2?' ở cả dòng không '|' và có '|'", () => {
    const noPipe = parseSec4e(["Phổi: PI(T): 4,2?; PI(P): 5,1?"]);
    assert.equal(getRow(noPipe, "phoi").piLeft, "4,2?");
    assert.equal(getRow(noPipe, "phoi").piRight, "5,1?");

    const solo = parseSec4e(["Phổi: PI(T): 4,2?"]);
    assert.equal(getRow(solo, "phoi").piLeft, "4,2?");
    assert.equal(getRow(solo, "phoi").piRight, "[trống]");

    const dotQ = parseSec4e(["Đại tràng: PI(T): 4.2?; PI(P): 5.8"]);
    assert.equal(getRow(dotQ, "daitrang").piLeft, "4.2?");
    assert.equal(getRow(dotQ, "daitrang").piRight, "5.8");

    const piped = parseSec4e(["Phổi: PI(T): 4,2? | PI(P): 5,1"]);
    assert.equal(getRow(piped, "phoi").piLeft, "4,2?");
    assert.equal(getRow(piped, "phoi").piRight, "5,1");
  });

  test("5. Ba kinh trong một dòng (không '|' và có '|'): không lẫn số và kinh trống giữ [trống]", () => {
    const rowsNoPipe = parseSec4e([
      "Phổi: PI(T): 4,2; PI(P): 5,1; Đại tràng: PI(T): 3,2; Thận: PI(T): 3,4; PI(P): 4,0; Sóng: yếu",
    ]);
    assert.equal(getRow(rowsNoPipe, "phoi").piLeft, "4,2");
    assert.equal(getRow(rowsNoPipe, "phoi").piRight, "5,1");
    assert.equal(getRow(rowsNoPipe, "phoi").wave, "[trống]");
    assert.equal(getRow(rowsNoPipe, "daitrang").piLeft, "3,2");
    assert.equal(getRow(rowsNoPipe, "daitrang").piRight, "[trống]");
    assert.equal(getRow(rowsNoPipe, "than").piLeft, "3,4");
    assert.equal(getRow(rowsNoPipe, "than").piRight, "4,0");
    assert.equal(getRow(rowsNoPipe, "than").wave, "yếu");

    const rowsPipe = parseSec4e([
      "Thận T: 3,4 | P: 4,0; Phổi T: 4,1 | P: 5,3; Đại tràng T: 3,2 | P: 6,5",
    ]);
    assert.equal(getRow(rowsPipe, "than").piLeft, "3,4");
    assert.equal(getRow(rowsPipe, "than").piRight, "4,0");
    assert.equal(getRow(rowsPipe, "phoi").piLeft, "4,1");
    assert.equal(getRow(rowsPipe, "phoi").piRight, "5,3");
    assert.equal(getRow(rowsPipe, "daitrang").piLeft, "3,2");
    assert.equal(getRow(rowsPipe, "daitrang").piRight, "6,5");

    // Kinh đứng trước nhưng không có số riêng: để [trống], không lấy số của kinh đứng sau
    const emptyFirst = parseSec4e(["Phổi: ; Đại tràng: PI(T): 3,2; PI(P): 6,5"]);
    assert.equal(getRow(emptyFirst, "phoi").piLeft, "[trống]");
    assert.equal(getRow(emptyFirst, "phoi").piRight, "[trống]");
    assert.equal(getRow(emptyFirst, "daitrang").piLeft, "3,2");
    assert.equal(getRow(emptyFirst, "daitrang").piRight, "6,5");
  });

  test("6. Kinh có tên giống nhau một phần (Tâm bào / Cơ tim / Tâm): không nhận nhầm nhau", () => {
    const both = parseSec4e([
      "Tâm bào: PI(T): 4,5; PI(P): 5,2; Cơ tim: PI(T): 4,8; PI(P): 5,0",
    ]);
    assert.equal(getRow(both, "tambao").piLeft, "4,5");
    assert.equal(getRow(both, "tambao").piRight, "5,2");
    assert.equal(getRow(both, "cotim").piLeft, "4,8");
    assert.equal(getRow(both, "cotim").piRight, "5,0");

    const reversed = parseSec4e([
      "Cơ tim: PI(T): 4,8; PI(P): 5,0; Tâm bào: PI(T): 4,5; PI(P): 5,2",
    ]);
    assert.equal(getRow(reversed, "cotim").piLeft, "4,8");
    assert.equal(getRow(reversed, "cotim").piRight, "5,0");
    assert.equal(getRow(reversed, "tambao").piLeft, "4,5");
    assert.equal(getRow(reversed, "tambao").piRight, "5,2");

    // Chỉ có Tâm bào: Cơ tim không được khớp nhầm chữ "Tâm"
    const onlyTamBao = parseSec4e(["Tâm bào: PI(T): 4,5; PI(P): 5,2"]);
    assert.equal(getRow(onlyTamBao, "tambao").piLeft, "4,5");
    assert.equal(getRow(onlyTamBao, "tambao").piRight, "5,2");
    assert.equal(getRow(onlyTamBao, "cotim").piLeft, "[trống]");
    assert.equal(getRow(onlyTamBao, "cotim").piRight, "[trống]");

    // Tâm bào và Tâm viết ngắn trên cùng một dòng
    const shortTam = parseSec4e(["Tâm bào: PI(T): 4,5; Tâm: PI(T): 4,8; PI(P): 5,0"]);
    assert.equal(getRow(shortTam, "tambao").piLeft, "4,5");
    assert.equal(getRow(shortTam, "tambao").piRight, "[trống]");
    assert.equal(getRow(shortTam, "cotim").piLeft, "4,8");
    assert.equal(getRow(shortTam, "cotim").piRight, "5,0");
  });

  test("7. Giữ nguyên hành vi hiện có: dòng có '|' theo nhãn T50a và dòng không nhãn xếp theo thứ tự", () => {
    const rows = parseSec4e([
      "  Phổi (Tay >3,5–<9): PI(T): 4,2 | PI(P): 5,1 | Sóng: không đều",
      "  Can tỳ (N.cái) | 3,1 | 4,4 | 76 | 77 | đều",
      "  Thận (N.giữa) | 3,4 | 4,0 | | | yếu",
      "  Mật: 3,8 | 4,2 | 72 | 74 | nhẹ",
    ]);
    assert.equal(getRow(rows, "phoi").piLeft, "4,2");
    assert.equal(getRow(rows, "phoi").prLeft, "[trống]");
    assert.equal(getRow(rows, "phoi").wave, "không đều");
    assert.equal(getRow(rows, "canty").piLeft, "3,1");
    assert.equal(getRow(rows, "canty").wave, "đều");
    assert.equal(getRow(rows, "than").prLeft, "[trống]");
    assert.equal(getRow(rows, "than").wave, "yếu");
    assert.equal(getRow(rows, "mat").piLeft, "3,8");
    assert.equal(getRow(rows, "mat").wave, "nhẹ");
  });
});
