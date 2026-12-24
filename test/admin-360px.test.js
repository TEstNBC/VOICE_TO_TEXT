// Kiểm thử tĩnh T51: khu quản trị ở màn hình 360px (thẻ thay bảng, thẻ số liệu không cắt chữ).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readText(relPath) {
  return fs.readFileSync(path.resolve(relPath), "utf8");
}

describe("T51 - trang admin ở 360px", () => {
  const list = readText("components/admin/agent-performance-list.js");

  test("panel dùng component hiệu năng agent với dữ liệu perAgent", () => {
    const panel = readText("components/admin/agent-monitor-panel.js");
    assert.match(panel, /<AgentPerformanceList\s+rows=\{perAgent\}\s*\/>/);
    assert.equal(panel.includes("<table"), false);
  });

  test("dưới sm hiện thẻ, từ sm trở lên hiện bảng", () => {
    assert.match(list, /<ul className="[^"]*\bsm:hidden\b/);
    assert.match(list, /<div className="[^"]*\bhidden\b[^"]*\bsm:block\b/);
  });

  test("thẻ và bảng dùng chung METRICS và một hàm định dạng", () => {
    for (const label of ["Lỗi %", "TB (ms)", "Tối đa (ms)", "Thử lại"]) {
      assert.equal(list.split(`"${label}"`).length, 2, `Nhãn ${label} chỉ khai báo một lần`);
    }
    assert.equal((list.match(/METRICS\.map\(/g) ?? []).length, 3);
    assert.equal((list.match(/\{formatMetric\(row, metric\)\}/g) ?? []).length, 2);
  });

  test("thẻ số liệu chỉ cắt chữ từ sm trở lên", () => {
    const shell = readText("components/admin/admin-shell.js");
    for (const field of ["card.label", "card.note"]) {
      const line = shell.split(/\r?\n/).find((item) => item.includes(`{${field}}</p>`));
      assert.ok(line, `Không thấy dòng hiển thị ${field}`);
      assert.match(line, /\bbreak-words\b/);
      assert.match(line, /\bsm:truncate\b/);
      assert.doesNotMatch(line, /[" ]truncate\b/);
    }
  });

  test("component mới dưới 200 dòng", () => {
    assert.ok(list.split(/\r?\n/).length < 200);
  });
});
