import test from "node:test";
import assert from "node:assert/strict";
import { safeHref } from "../lib/word-preview/docx-paragraph.js";

test("safeHref cho phép liên kết https và http (không phân biệt hoa thường)", () => {
  const validUrls = [
    "https://example.test",
    "https://example.test/ho-so/CA01?muc=2#chan-doan",
    "http://example.test:8080/tai-lieu",
    "HTTPS://EXAMPLE.TEST/A",
    "HtTp://example.test/duong-dan",
  ];

  for (const url of validUrls) {
    assert.equal(safeHref(url), url, `kỳ vọng giữ nguyên ${url}`);
  }

  // Lưu ý: hàm chỉ kiểm tra tiền tố /^https?:\/\//i nên chuỗi chỉ có giao thức không có host vẫn qua
  assert.equal(safeHref("https://"), "https://");
});

test("safeHref chặn mailto và các giao thức ngoài http/https", () => {
  // Lưu ý: safeHref chỉ cho phép http:// và https://, nên mailto: bị chặn (trả null)
  const blockedSchemes = [
    "mailto:bacsi@example.test",
    "MAILTO:bacsi@example.test",
    "tel:+84900000000",
    "file:///C:/Users/demo/hsba.docx",
    "ftp://example.test/mau.docx",
    "about:blank",
  ];

  for (const url of blockedSchemes) {
    assert.equal(safeHref(url), null, `kỳ vọng chặn ${url}`);
  }
});

test("safeHref chặn javascript:, data:, vbscript: kể cả viết hoa hoặc có khoảng trắng/ký tự điều khiển đầu chuỗi", () => {
  const dangerous = [
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "JaVaScRiPt:void(0)",
    "  javascript:alert(1)",
    "\t\njavascript:alert(1)",
    "\u0000javascript:alert(1)",
    "\u001fjavascript:alert(1)",
    "javascript://https://example.test",
    "data:text/html,<script>alert(1)</script>",
    "DATA:text/plain;base64,QQ==",
    " data:text/html,demo",
    "\u0001data:text/html,demo",
    "vbscript:msgbox(1)",
    "VBSCRIPT:msgbox(1)",
    " \tvbscript:msgbox(1)",
    "\u0000vbscript:msgbox(1)",
  ];

  for (const url of dangerous) {
    assert.equal(safeHref(url), null, `kỳ vọng chặn ${JSON.stringify(url)}`);
  }
});

test("safeHref trả null cho giá trị rỗng, null, undefined và giá trị không phải chuỗi thông thường", () => {
  for (const value of ["", "   ", "\t\n", null, undefined, 0, 123, true, false, {}, []]) {
    assert.equal(safeHref(value), null, `kỳ vọng null cho ${String(value)}`);
  }

  // Lưu ý: safeHref không kiểm tra typeof === "string" mà gọi regex.test(url ?? ""),
  // nên đối tượng có toString() bắt đầu bằng https:// sẽ qua kiểm tra và được trả về nguyên đối tượng đó
  const spoofed = { toString: () => "https://example.test/gia" };
  assert.equal(safeHref(spoofed), spoofed);
});

test("safeHref chặn đường dẫn tương đối, protocol-relative và chuỗi sai cú pháp giao thức", () => {
  const invalidPaths = [
    "/benh-an/CA01",
    "./tai-lieu.docx",
    "../index.html",
    "#muc-1",
    "?ma=CA01",
    "example.test/ho-so",
    "//example.test/ho-so",
    "http:example.test",
    "https:/example.test",
    " https://example.test",
    "\nhttps://example.test",
    "http ://example.test",
  ];

  for (const url of invalidPaths) {
    assert.equal(safeHref(url), null, `kỳ vọng chặn ${JSON.stringify(url)}`);
  }
});
