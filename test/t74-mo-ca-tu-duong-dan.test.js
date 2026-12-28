import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  pickInitialCaseId,
  pickInitialDraftMode,
  pickInitialView,
} from "../lib/doctor-initial-view.js";
import { modeForCase, nextModeState } from "../lib/auto-draft/draft-mode.js";

const visibleCases = [{ id: "CA-001" }, { id: "CA-002" }, { id: "CA-123456" }];

test("pickInitialView: ca hợp lệ có trong danh sách của bác sĩ thì nhận", () => {
  assert.deepEqual(
    pickInitialView({ ca: "CA-002", tab: "claude" }, visibleCases),
    { caseId: "CA-002", tab: "claude" }
  );
  assert.deepEqual(
    pickInitialView({ ca: "CA-123456" }, visibleCases),
    { caseId: "CA-123456", tab: "" }
  );
});

test("pickInitialView: ca của bác sĩ khác hoặc không có trong danh sách thì bỏ qua âm thầm", () => {
  assert.deepEqual(
    pickInitialView({ ca: "CA-999", tab: "claude" }, visibleCases),
    { caseId: "", tab: "claude" }
  );
  assert.deepEqual(
    pickInitialView({ ca: "CA-001", tab: "claude" }, []),
    { caseId: "", tab: "claude" }
  );
});

test("pickInitialView: sai mẫu mã ca thì bỏ qua kể cả khi trùng phần tử lạ trong danh sách", () => {
  const pollutedCases = [
    ...visibleCases,
    { id: "CA-1" },
    { id: "ca-001" },
    { id: "CA-001x" },
    { id: "../" },
    { id: "CA-1234567" },
  ];
  const invalidValues = [
    "CA-1",
    "CA-12",
    "ca-001",
    "CA-001x",
    "../",
    "CA-001/../CA-002",
    "CA-1234567",
    `CA-${"1".repeat(200)}`,
    "x".repeat(500),
    "",
    123,
    null,
    "__proto__",
    "constructor",
    { toString: () => "CA-001" },
  ];
  for (const ca of invalidValues) {
    assert.equal(
      pickInitialView({ ca, tab: "claude" }, pollutedCases).caseId,
      "",
      `phải từ chối ca=${String(ca)}`
    );
  }
});

test("pickInitialView: tham số dạng mảng thì chỉ lấy phần tử đầu", () => {
  assert.deepEqual(
    pickInitialView({ ca: ["CA-002", "CA-001"], tab: ["claude", "auto"] }, visibleCases),
    { caseId: "CA-002", tab: "claude" }
  );
  // Phần tử đầu không thuộc danh sách thì bỏ, không lùi sang phần tử sau
  assert.deepEqual(
    pickInitialView({ ca: ["CA-999", "CA-001"], tab: ["word", "claude"] }, visibleCases),
    { caseId: "", tab: "" }
  );
});

test("pickInitialView: tab khác claude hoặc thiếu tham số", () => {
  for (const tab of ["auto", "word", "plain", "CLAUDE", "", null, 1]) {
    assert.equal(pickInitialView({ ca: "CA-001", tab }, visibleCases).tab, "");
  }
  assert.deepEqual(pickInitialView({}, visibleCases), { caseId: "", tab: "" });
  assert.deepEqual(pickInitialView(undefined, visibleCases), { caseId: "", tab: "" });
  assert.deepEqual(pickInitialView(null, null), { caseId: "", tab: "" });
});

test("pickInitialCaseId và pickInitialDraftMode: chỉ mở tab Claude cho đúng ca ban đầu, đổi ca về auto", () => {
  assert.equal(pickInitialCaseId(visibleCases, "CA-002"), "CA-002");
  assert.equal(pickInitialCaseId(visibleCases, "CA-999"), "CA-001");
  assert.equal(pickInitialCaseId(visibleCases, ""), "CA-001");
  assert.equal(pickInitialCaseId([], "CA-001"), "");

  assert.equal(
    pickInitialDraftMode({ caseId: "CA-002", initialCaseId: "CA-002", initialTab: "claude" }),
    "claude"
  );
  // Khi ca bị từ chối (initialCaseId rỗng) dù URL có tab=claude, ca mặc định CA-001 vẫn mở ở chế độ auto
  assert.equal(
    pickInitialDraftMode({ caseId: "CA-001", initialCaseId: "", initialTab: "claude" }),
    "auto"
  );
  assert.equal(
    pickInitialDraftMode({ caseId: "CA-002", initialCaseId: "CA-002", initialTab: "" }),
    "auto"
  );

  let modeState = { caseId: "CA-002", mode: "claude" };
  assert.equal(modeForCase(modeState, "CA-002"), "claude");
  modeState = nextModeState(modeState, "CA-001");
  assert.deepEqual(modeState, { caseId: "CA-001", mode: "auto" });
  modeState = nextModeState(modeState, "CA-002");
  assert.deepEqual(modeState, { caseId: "CA-002", mode: "auto" });
});

test("kiểm tĩnh giới hạn dưới 200 dòng và quy tắc an toàn trên các tệp T74", () => {
  const clientFiles = [
    "lib/doctor-initial-view.js",
    "components/doctor/doctor-workspace.js",
    "components/doctor/merge-panel.js",
    "hooks/use-case-drafts.js",
  ];
  for (const relPath of clientFiles) {
    const content = readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");
    const lineCount = content.split(/\r?\n/).length;
    assert.ok(lineCount < 200, `${relPath} vượt giới hạn < 200 dòng (${lineCount})`);
    assert.ok(!content.includes("process.env"), `${relPath} không được đọc process.env`);
    assert.ok(!/\bconsole\./.test(content), `${relPath} không được gọi console.*`);
  }

  const pageContent = readFileSync(new URL("../app/page.js", import.meta.url), "utf8");
  assert.ok(pageContent.includes("await searchParams"), "app/page.js phải await searchParams trong HomeContent");
  assert.ok(pageContent.includes("pickInitialView("), "app/page.js phải lọc qua pickInitialView");
});
