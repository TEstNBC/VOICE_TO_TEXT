// Kiểm tĩnh giao diện PHẦN C (T69): kích thước tệp, quy chuẩn an toàn và đầy đủ các luồng/nhãn theo kế hoạch.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PART_C_FILES = [
  "components/doctor/sources-grid.js",
  "components/doctor/draft-actions.js",
  "components/doctor/draft-offer.js",
  "components/doctor/merge-panel.js",
  "components/doctor/draft-mode-tabs.js",
  "components/doctor/claude-draft-panel.js",
  "components/doctor/doctor-workspace.js",
];

function readSource(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
}

describe("T69 — Kiểm tĩnh giao diện PHẦN C", () => {
  test("1. Mọi tệp PHẦN C dưới 200 dòng và không chứa mẫu cấm", () => {
    const forbiddenConfirm = new RegExp("window\\.con" + "firm");
    const forbiddenHtml = new RegExp("dangerouslySet" + "InnerHTML");
    const forbiddenStorage = new RegExp("\\b(?:local" + "Storage|session" + "Storage)\\b");

    for (const rel of PART_C_FILES) {
      const src = readSource(rel);
      const lineCount = src.split(/\r?\n/).length;
      assert.ok(lineCount < 200, `Tệp vượt quá 200 dòng (${lineCount}): ${rel}`);
      assert.equal(forbiddenHtml.test(src), false, `Không được dùng HTML thô trong ${rel}`);
      assert.equal(forbiddenStorage.test(src), false, `Không được dùng web storage trong ${rel}`);
      assert.equal(/\bconsole\.(?:log|error|warn)\s*\(/.test(src), false, `Không được log trong ${rel}`);
      if (rel !== "components/doctor/doctor-workspace.js") {
        assert.equal(forbiddenConfirm.test(src), false, `Không được dùng hộp thoại trình duyệt trong ${rel}`);
      }
    }
  });

  test("2. Nối useJustApproved ở SourcesGrid và truyền onAcceptClaudeDraft ở DoctorWorkspace", () => {
    const sourcesGrid = readSource("components/doctor/sources-grid.js");
    assert.ok(sourcesGrid.includes("useJustApproved("));
    assert.ok(sourcesGrid.includes("workflowStatus: currentDraft.workflowStatus"));
    assert.ok(sourcesGrid.includes("onApproved: temp.remove"));

    const workspace = readSource("components/doctor/doctor-workspace.js");
    assert.ok(workspace.includes("onAcceptClaudeDraft={autoDraft.acceptClaudeDraft}"));
  });

  test("3. DraftModeTabs, DraftActions và MergePanel đúng chữ ký và trạng thái", () => {
    const tabs = readSource("components/doctor/draft-mode-tabs.js");
    assert.ok(tabs.includes("showClaude"));
    assert.ok(tabs.includes("🤖 Nháp từ Claude"));
    assert.ok(tabs.includes("min-h-11"));

    const actions = readSource("components/doctor/draft-actions.js");
    assert.ok(actions.includes("Lưu nháp trên phiên"));
    assert.ok(actions.includes("Chốt bản nháp để duyệt →"));
    assert.ok(actions.includes("min-h-11"));

    const mergePanel = readSource("components/doctor/merge-panel.js");
    assert.ok(mergePanel.includes("useClaudeDraft({ caseId: currentCase?.id, workflowStatus })"));
    assert.ok(mergePanel.includes("onAcceptClaudeDraft"));
    assert.ok(mergePanel.includes("if (res === \"applied\") setPreferredMode(\"auto\")"));
    assert.ok(mergePanel.includes("onAcceptClaudeDraft={handleAcceptClaude}"));
    assert.ok(mergePanel.includes("claude.needsRemove ? claude.remove"));
    assert.ok(mergePanel.includes("!claude.draft ? \"auto\""));
    assert.ok(mergePanel.includes("key={claude.draft.id}"));
    assert.ok(mergePanel.includes("Xoá nháp Claude"));
    assert.ok(mergePanel.includes("<DraftActions"));

    const draftOffer = readSource("components/doctor/draft-offer.js");
    assert.ok(draftOffer.includes("offer.from === \"claude\" ? \"Claude có bản khác\""));
  });

  test("4. ClaudeDraftPanel đủ trạng thái da_nhan, Bỏ, cảnh báo và giải thích", () => {
    const panel = readSource("components/doctor/claude-draft-panel.js");
    assert.ok(panel.includes("splitUncertainParts("));
    assert.ok(panel.includes("formatExpiry("));
    assert.ok(panel.includes("<mark"));
    assert.ok(panel.includes("Đã đưa vào bản nháp."));
    assert.ok(panel.includes("Đưa vào lần nữa"));
    assert.ok(panel.includes("Xoá hẳn bản nháp này khỏi máy chủ?"));
    assert.ok(panel.includes("Xoá hẳn"));
    assert.ok(panel.includes("Giữ lại"));
    assert.ok(panel.includes("Ô trống sẽ được điền. Ô đã có chữ được giữ nguyên, bản của Claude hiện bên cạnh để bạn chọn."));
    assert.ok(panel.includes("Bản nháp hiện có thiếu tiêu đề mục nên không ghép từng ô được. Tiếp tục sẽ thay toàn bộ chữ hiện có."));
    assert.ok(panel.includes("Thay toàn bộ"));
    assert.ok(panel.includes("Giữ bản hiện có"));
    assert.ok(panel.includes("Còn ô đang chờ chọn bản mới. Hãy chọn xong rồi đưa nháp Claude vào."));
    assert.ok(panel.includes("Bản nháp từ Claude sai mẫu nên chưa đưa vào."));
    assert.ok(panel.includes("disableAccept = isLocked || isSourceBusy || isBusyMerging || Boolean(busy)"));
    assert.ok(panel.includes("disableDiscard = Boolean(busy)"));
  });
});
