// Kiểm thử tự động cho xuất hồ sơ Word (.docx): phân quyền canViewCase, điều kiện ký duyệt, chống rò PII và giải nén OOXML thật trên RAM.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { validateMergeRequestHeaders } from "../lib/merge/request-validator.js";
import { WORD_EXPORT_DISCLAIMER } from "../lib/word-export/constants.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { buildSafeExportFilename } from "../lib/word-export/template-schema.js";

const doctor1 = {
  id: "user_bacsi1_demo",
  role: "doctor",
  name: "BS. Nguyễn Văn An",
  email: "bacsi1@phongkham.vn",
};
const admin = { id: "user_admin_demo", role: "admin", name: "Quản trị viên" };

// Đọc các file bên trong Buffer ZIP chuẩn qua End of Central Directory + Central Directory bằng node:zlib
function extractZipEntries(buf) {
  let eocdPos = -1;
  const minPos = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minPos; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  assert.ok(eocdPos >= 0, "Không tìm thấy End of Central Directory của tệp ZIP OOXML");

  const entryCount = buf.readUInt16LE(eocdPos + 10);
  const cdOffset = buf.readUInt32LE(eocdPos + 16);
  const entries = new Map();
  let pos = cdOffset;

  for (let i = 0; i < entryCount; i += 1) {
    assert.equal(buf.readUInt32LE(pos), 0x02014b50, "Chữ ký Central Directory Header không hợp lệ");
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");

    assert.equal(buf.readUInt32LE(localHeaderOffset), 0x04034b50, "Local File Header không hợp lệ");
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compSize);

    const content = method === 0 ? rawSlice : inflateRawSync(rawSlice);
    entries.set(name, content);
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

// Kiểm tra cân bằng thẻ mở/đóng cơ bản cho tài liệu XML sinh ra trong word/document.xml
function isWellFormedSimpleXml(xmlText) {
  const stack = [];
  const tagRegex = /<(\/?)([A-Za-z_][\w:.-]*)(\s[^<>]*?)?(\/?)>/g;
  const cleaned = xmlText.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  let match;

  while ((match = tagRegex.exec(cleaned)) !== null) {
    const isClosing = match[1] === "/";
    const tagName = match[2];
    const isSelfClosing = match[4] === "/";
    if (isSelfClosing) continue;
    if (isClosing) {
      if (stack.length === 0 || stack.pop() !== tagName) return false;
    } else {
      stack.push(tagName);
    }
  }
  return stack.length === 0;
}

// Tạo payload hợp lệ cho ca CA-001 đã duyệt & ký
function makeApprovedBody(overrides = {}) {
  return {
    caseId: "CA-001",
    workflowStatus: "approved",
    approvalConfirmed: true,
    approvedAt: "09:45",
    mergedDraft:
      "LÝ DO KHÁM\n- Ho khan 3 ngày, không sốt, ăn ngủ bình thường. [Nguồn: ghi âm]\n\nGHI CHÚ BÁC SĨ\n- Tổng trạng tỉnh táo, tiếp xúc tốt. [Nguồn: bác sĩ nhập]",
    labItems: [
      {
        name: "Bạch cầu (WBC)",
        value: "11,2",
        unit: "G/L",
        reference: "4,0–10,0",
        flag: "low",
      },
    ],
    ...overrides,
  };
}

describe("word-export (bảo mật, phân quyền & tạo file .docx thật trên RAM)", () => {
  test("1. chặn header CSRF cross-site/origin sai (403) và sai Content-Type (400)", () => {
    const crossSiteReq = new Request("https://app.local/api/xuat-word", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://app.local",
        "sec-fetch-site": "cross-site",
      },
      body: "{}",
    });
    assert.equal(validateMergeRequestHeaders(crossSiteReq).status, 403);

    const wrongOriginReq = new Request("https://app.local/api/xuat-word", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: "{}",
    });
    assert.equal(validateMergeRequestHeaders(wrongOriginReq).status, 403);

    const wrongCtReq = new Request("https://app.local/api/xuat-word", {
      method: "POST",
      headers: { "content-type": "text/plain", origin: "https://app.local" },
      body: "hello",
    });
    assert.equal(validateMergeRequestHeaders(wrongCtReq).status, 400);
  });

  test("2. trả 401 khi chưa đăng nhập hoặc user.id rỗng", async () => {
    assert.equal((await exportApprovedCaseDocx({ user: null, body: makeApprovedBody() })).status, 401);
    assert.equal(
      (await exportApprovedCaseDocx({ user: { id: "  ", role: "doctor" }, body: makeApprovedBody() })).status,
      401
    );
  });

  test("3. trả 403 khi tài khoản không phải vai doctor (admin)", async () => {
    const res = await exportApprovedCaseDocx({ user: admin, body: makeApprovedBody() });
    assert.equal(res.status, 403);
  });

  test("4. trả 403 khi bác sĩ 1 cố xuất ca CA-004 của bác sĩ 2 (kiểm qua canViewCase)", async () => {
    const res = await exportApprovedCaseDocx({
      user: doctor1,
      body: makeApprovedBody({ caseId: "CA-004" }),
    });
    assert.equal(res.status, 403);
  });

  test("5. trả 400 khi thiếu caseId và 404 khi mã ca không tồn tại", async () => {
    assert.equal(
      (await exportApprovedCaseDocx({ user: doctor1, body: makeApprovedBody({ caseId: "" }) })).status,
      400
    );
    assert.equal(
      (await exportApprovedCaseDocx({ user: doctor1, body: makeApprovedBody({ caseId: "CA-999" }) })).status,
      404
    );
  });

  test("6. trả 400 khi workflowStatus chưa ở trạng thái approved (draft, pending_review, returned, empty)", async () => {
    for (const status of ["empty", "draft", "pending_review", "returned"]) {
      const res = await exportApprovedCaseDocx({
        user: doctor1,
        body: makeApprovedBody({ workflowStatus: status }),
      });
      assert.equal(res.status, 400);
    }
  });

  test("7. trả 400 khi approvalConfirmed không phải true hoặc mergedDraft rỗng", async () => {
    assert.equal(
      (await exportApprovedCaseDocx({ user: doctor1, body: makeApprovedBody({ approvalConfirmed: false }) })).status,
      400
    );
    assert.equal(
      (await exportApprovedCaseDocx({ user: doctor1, body: makeApprovedBody({ mergedDraft: "   \n " }) })).status,
      400
    );
  });

  test("8. buildSafeExportFilename lọc sạch ký tự nguy hiểm và giữ đúng định dạng Ho-so-CA-xxx.docx", () => {
    assert.equal(buildSafeExportFilename("CA-001"), "Ho-so-CA-001.docx");
    assert.equal(buildSafeExportFilename("../../CA-001;rm"), "Ho-so-CA-001rm.docx");
    assert.equal(buildSafeExportFilename("///"), "Ho-so-ca-kham.docx");
  });

  test("9. tạo Buffer .docx thật trên RAM bắt đầu bằng PK\\x03\\x04 (>2000 bytes) và có đủ [Content_Types].xml, word/document.xml hợp lệ", async () => {
    const res = await exportApprovedCaseDocx({ user: doctor1, body: makeApprovedBody() });
    assert.equal(res.status, 200);
    assert.equal(res.filename, "Ho-so-CA-001.docx");
    assert.ok(Buffer.isBuffer(res.buffer));
    assert.ok(res.buffer.length > 2000);
    assert.deepEqual(Array.from(res.buffer.subarray(0, 4)), [0x50, 0x4b, 0x03, 0x04]);

    const entries = extractZipEntries(res.buffer);
    assert.ok(entries.has("[Content_Types].xml"));
    assert.ok(entries.has("word/document.xml"));

    const docXml = entries.get("word/document.xml").toString("utf8");
    assert.ok(docXml.includes("<w:document"));
    assert.ok(docXml.trim().endsWith("</w:document>"));
    assert.equal(isWellFormedSimpleXml(docXml), true);
  });

  test("10. word/document.xml chứa mã ca CA-001, HS-2026-0101, tiếng Việt có dấu, bỏ [Nguồn:], cờ Cao tính lại từ server và tên bác sĩ session", async () => {
    const res = await exportApprovedCaseDocx({ user: doctor1, body: makeApprovedBody() });
    assert.equal(res.status, 200);

    const docXml = extractZipEntries(res.buffer).get("word/document.xml").toString("utf8");
    assert.ok(docXml.includes("CA-001"));
    assert.ok(docXml.includes("HS-2026-0101"));
    assert.ok(docXml.includes("Ho khan 3 ngày, không sốt, ăn ngủ bình thường."));
    assert.equal(docXml.includes("[Nguồn:"), false);
    assert.ok(docXml.includes("Bạch cầu (WBC)"));
    assert.ok(docXml.includes("Cao"));
    assert.equal(docXml.includes("Thấp"), false);
    assert.ok(docXml.includes("BS. Nguyễn Văn An"));
    assert.ok(docXml.includes(WORD_EXPORT_DISCLAIMER));
  });

  test("11. chống rò PII và chống giả mạo người ký: 0 tên bệnh nhân, 0 SĐT, 0 CCCD, 0 Kẻ giả mạo trong word/document.xml", async () => {
    const res = await exportApprovedCaseDocx({
      user: doctor1,
      body: makeApprovedBody({
        patientName: "Trần Thị Mai",
        approvedBy: "Kẻ giả mạo",
        mergedDraft:
          "- Họ tên: Trần Thị Mai, liên hệ 0912345678, CCCD 079203001234, ho khan 3 ngày. [Nguồn: ghi âm]",
        labItems: [
          {
            name: "WBC 0912345678",
            value: "11,2",
            unit: "G/L",
            reference: "4,0–10,0",
            flag: "normal",
          },
        ],
      }),
    });
    assert.equal(res.status, 200);

    const docXml = extractZipEntries(res.buffer).get("word/document.xml").toString("utf8");
    assert.equal(docXml.includes("Trần Thị Mai"), false);
    assert.equal(docXml.includes("0912345678"), false);
    assert.equal(docXml.includes("079203001234"), false);
    assert.equal(docXml.includes("Kẻ giả mạo"), false);
    assert.ok(docXml.includes("[đã ẩn thông tin định danh]"));
    assert.ok(docXml.includes("BS. Nguyễn Văn An"));
  });

  test("12. xử lý an toàn khi không có phiếu xét nghiệm và xóa ký tự điều khiển XML không hợp lệ", async () => {
    const res = await exportApprovedCaseDocx({
      user: doctor1,
      body: makeApprovedBody({
        labItems: [],
        mergedDraft: "- Ho khan\u0000\u000b 3 ngày. [Nguồn: ghi âm]",
      }),
    });
    assert.equal(res.status, 200);

    const docXml = extractZipEntries(res.buffer).get("word/document.xml").toString("utf8");
    assert.equal(isWellFormedSimpleXml(docXml), true);
    assert.ok(docXml.includes("PHỤ LỤC B —") && docXml.includes("Không đính kèm phiếu xét nghiệm trong phiên này."));
    assert.equal(docXml.includes("\u0000"), false);
    assert.equal(docXml.includes("\u000b"), false);
  });

  test("13. khóa chặt payload.approvedAt theo định dạng HH:MM, chặn chèn PII vào giờ xác nhận", async () => {
    const res = await exportApprovedCaseDocx({
      user: doctor1,
      body: makeApprovedBody({ approvedAt: "0912345678 - Trần Thị Mai" }),
    });
    assert.equal(res.status, 200);

    const docXml = extractZipEntries(res.buffer).get("word/document.xml").toString("utf8");
    assert.equal(docXml.includes("0912345678"), false);
    assert.equal(docXml.includes("Trần Thị Mai"), false);
    assert.ok(docXml.includes("Đã xác nhận trong phiên"));
  });

  test("14. che PII trước khi cắt độ dài tối đa ở biên cắt và xử lý an toàn surrogate UTF-16", async () => {
    const boundaryDraft = `${"A".repeat(11995)}0912345678`;
    const boundaryLabName = `WBC ${"X".repeat(151)}0912345678`;
    const res = await exportApprovedCaseDocx({
      user: doctor1,
      body: makeApprovedBody({
        mergedDraft: boundaryDraft,
        labItems: [{ name: boundaryLabName, value: "10", unit: "G/L", reference: "4-10" }],
      }),
    });
    assert.equal(res.status, 200);

    const docXml = extractZipEntries(res.buffer).get("word/document.xml").toString("utf8");
    assert.equal(isWellFormedSimpleXml(docXml), true);
    assert.equal(docXml.includes("09123"), false);
    assert.equal(docXml.includes("0912345678"), false);

    const emojiBoundary = await exportApprovedCaseDocx({
      user: doctor1,
      body: makeApprovedBody({ mergedDraft: `${"B".repeat(11999)}😀` }),
    });
    assert.equal(emojiBoundary.status, 200);
    const emojiXml = extractZipEntries(emojiBoundary.buffer).get("word/document.xml").toString("utf8");
    assert.equal(isWellFormedSimpleXml(emojiXml), true);
    assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(emojiXml), false);
  });

  test("15. từ chối 400 khi mergedDraft chỉ chứa các dòng gạch phân cách", async () => {
    const res = await exportApprovedCaseDocx({
      user: doctor1,
      body: makeApprovedBody({ mergedDraft: "─────\n───" }),
    });
    assert.equal(res.status, 400);
  });
});
