// Kiểm thử T98: che PII chắc hơn (NFC, nhãn Bệnh nhân/BN, địa chỉ có phẩy), xóa dấu ký khi sửa nháp,
// và kiểm biên đọc ZIP để tệp hỏng không gây RangeError. Chỉ dùng dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { maskResidualPii } from "../lib/merge/pii-and-rx-guard.js";
import { transitionCaseWorkflow } from "../lib/review/case-workflow.js";
import { writeZipBuffer, readZipEntries } from "../lib/word-export/ooxml-zip.js";

describe("T98-1: maskResidualPii", () => {
  test("chuẩn hóa NFD và che tên sau nhãn Bệnh nhân/BN/Họ tên bệnh nhân", () => {
    const nfd = "Họ tên: Nguyễn Văn Giả, mạch 80".normalize("NFD");
    const maskedNfd = maskResidualPii(nfd);
    assert.equal(maskedNfd.includes("Nguyễn"), false);
    assert.ok(maskedNfd.includes("mạch 80"));
    assert.equal(maskResidualPii("Bệnh nhân: Nguyễn Văn A sốt").includes("Nguyễn"), false);
    assert.equal(maskResidualPii("Bệnh nhân là Trần Thị B, ho").includes("Trần Thị B"), false);
    assert.equal(maskResidualPii("BN: Lê Văn C đau ngực").includes("Lê Văn C"), false);
    assert.equal(maskResidualPii("Họ tên bệnh nhân: Nguyễn Văn Giả").includes("Nguyễn Văn Giả"), false);
  });

  test("Địa chỉ có dấu hai chấm che trọn cả phường/tỉnh ngăn bằng dấu phẩy", () => {
    const out = maskResidualPii("Địa chỉ: 12 Lê Lợi, Hà Nội. Tiền sử khỏe");
    assert.equal(out.includes("Lê Lợi") || out.includes("Hà Nội"), false);
    assert.ok(out.includes("Tiền sử khỏe"));
  });

  test("không che nhầm sinh hiệu hay mô tả lâm sàng", () => {
    for (const text of [
      "HA đích cho BN: 130/80",
      "Bệnh nhân nam 45 tuổi sốt",
      "Bệnh nhân: nam 45 tuổi sốt",
      "Bệnh nhân 45 tuổi",
      "BN: 130/80 mmHg",
    ]) {
      assert.equal(maskResidualPii(text), text);
    }
  });
});

describe("T98-2: đổi chữ bản nháp xóa sạch dấu ký cũ", () => {
  const stale = {
    workflowStatus: "draft",
    mergedDraft: "- Ho [Nguồn: ghi âm]",
    approvalConfirmed: true,
    approvedAt: "09:00",
    approvedBy: "BS. Giả",
    exportedAt: "09:05",
  };

  test("EDIT_DRAFT ở draft và returned xóa approvedAt/approvedBy/exportedAt dù state cũ còn sót", () => {
    for (const status of ["draft", "returned"]) {
      const res = transitionCaseWorkflow({ ...stale, workflowStatus: status }, { type: "EDIT_DRAFT", text: "- Ho khan" });
      assert.equal(res.ok, true);
      assert.equal(res.state.approvedAt, "");
      assert.equal(res.state.approvedBy, "");
      assert.equal(res.state.exportedAt, "");
      assert.equal(res.state.approvalConfirmed, false);
    }
  });

  test("TOGGLE_APPROVAL_CONFIRM xóa dấu ký cũ nhưng vẫn giữ cờ vừa tick", () => {
    const res = transitionCaseWorkflow(
      { ...stale, workflowStatus: "pending_review", approvalConfirmed: false },
      { type: "TOGGLE_APPROVAL_CONFIRM", checked: true }
    );
    assert.equal(res.ok, true);
    assert.equal(res.state.approvalConfirmed, true);
    assert.equal(res.state.approvedAt, "");
    assert.equal(res.state.approvedBy, "");
    assert.equal(res.state.exportedAt, "");
  });
});

describe("T98-3: readZipEntries kiểm biên, không ném RangeError", () => {
  const zip = Buffer.from(writeZipBuffer([{ name: "a.xml", data: Buffer.from("hello") }]));
  const eocd = zip.length - 22;
  const cd = zip.readUInt32LE(eocd + 16);
  const patch = (fn) => {
    const copy = Buffer.from(zip);
    fn(copy);
    return copy;
  };
  const assertZipError = (buf) => {
    let caught;
    try {
      readZipEntries(buf);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught instanceof Error, "phải ném lỗi");
    assert.equal(caught instanceof RangeError, false, `không được ném RangeError: ${caught.message}`);
    assert.match(caught.message, /^ZIP /);
  };

  test("các trường độ dài/offset/method sai hoặc tệp cụt đều báo lỗi ZIP rõ ràng", () => {
    assertZipError(Buffer.alloc(10));
    assertZipError(patch((b) => b.writeUInt16LE(600, eocd + 10)));
    assertZipError(patch((b) => b.writeUInt32LE(b.length - 3, eocd + 16)));
    assertZipError(patch((b) => b.writeUInt32LE(0, eocd + 16)));
    assertZipError(patch((b) => b.writeUInt16LE(65000, cd + 28)));
    assertZipError(patch((b) => b.writeUInt32LE(0xfffffff0, cd + 20)));
    assertZipError(patch((b) => b.writeUInt32LE(0xfffffff0, cd + 42)));
    assertZipError(patch((b) => b.writeUInt16LE(99, cd + 10)));
    const localOffset = zip.readUInt32LE(cd + 42);
    assertZipError(patch((b) => b.writeUInt16LE(65000, localOffset + 26)));
  });

  test("ZIP hợp lệ vẫn đọc đúng", () => {
    assert.equal(readZipEntries(zip)[0].data.toString("utf8"), "hello");
  });
});
