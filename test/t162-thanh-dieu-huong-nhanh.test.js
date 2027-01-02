// T162: thanh điều hướng nhanh trên màn nhỏ — mỗi nút phải trỏ tới đúng một mục có id trong giao diện.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUICK_NAV_ITEMS } from "../lib/ui/quick-nav-items.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const FILES = ["components/doctor/sources-grid.js", "components/doctor/merge-panel.js", "components/doctor/review-panel.js"];

test("T162: 3 nút Nguồn, Nháp, Duyệt, mỗi nút có đúng một mục đích", () => {
  assert.deepEqual(QUICK_NAV_ITEMS.map((i) => i.label), ["Nguồn", "Nháp", "Duyệt"]);
  const all = FILES.map(read).join("\n");
  for (const { id } of QUICK_NAV_ITEMS) {
    assert.equal(all.split(`id="${id}"`).length - 1, 1, id);
  }
});

test("T162: thanh chỉ hiện dưới 1024px và trang chừa chỗ ở đáy", () => {
  assert.match(read("components/doctor/workspace-quick-nav.js"), /lg:hidden/);
  const ws = read("components/doctor/doctor-workspace.js");
  assert.ok(ws.includes("<WorkspaceQuickNav />") && ws.includes("pb-24") && ws.includes("lg:pb-7"));
});
