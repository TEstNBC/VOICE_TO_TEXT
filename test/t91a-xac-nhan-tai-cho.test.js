// Kiểm thử T91a: hỏi xác nhận ngay trên trang (bỏ window.confirm), chế độ nháp về "auto" khi đổi ca,
// và đọc mẫu Word bằng đường dẫn cố định để build không theo dõi cả thư mục dự án. Chỉ dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getConfirmQuestion, isConfirmed, mustAsk, visibleFor } from "../lib/review/confirm-questions.js";
import { modeForCase, nextModeState } from "../lib/auto-draft/draft-mode.js";
import { TEMPLATE_RELATIVE_PATH, readTemplateFile } from "../lib/word-export/docx-builder.js";
import { BADT_TEMPLATE_RELATIVE_PATH } from "../lib/word-export/badt-docx-builder.js";
import nextConfig from "../next.config.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
// Bỏ comment để chữ "window.confirm" trong chú thích không bị bắt nhầm
const readCode = (rel) => read(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

function listJs(dir) {
  return fs.readdirSync(path.join(ROOT_DIR, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return listJs(rel);
    return entry.name.endsWith(".js") ? [rel] : [];
  });
}

const MERGE_Q = "Gộp lại sẽ thay thế bản nháp hiện có (kể cả phần bạn đã sửa). Tiếp tục?";
const RESTART_Q = "Ghép lại từ đầu sẽ thay toàn bộ bản nháp hiện có, kể cả phần bạn đã sửa. Tiếp tục?";

describe("T91a — hàm quyết định có cần hỏi xác nhận", () => {
  test("gộp lại (nút AI và chuỗi agent): chỉ hỏi khi nháp mất cấu trúc mục, giữ nguyên chữ câu hỏi", () => {
    assert.equal(getConfirmQuestion("merge", { isPaused: true }), MERGE_Q);
    assert.equal(getConfirmQuestion("agent", { isPaused: true }), MERGE_Q);
    assert.equal(getConfirmQuestion("merge", { isPaused: false }), null);
    assert.equal(getConfirmQuestion("agent", {}), null);
  });

  test("chốt để duyệt: chỉ hỏi khi còn mục có bản mới chưa chọn, câu hỏi có đúng số mục", () => {
    assert.equal(
      getConfirmQuestion("submit", { pendingCount: 2 }),
      "Còn 2 mục có bản mới từ nguồn mà bạn chưa chọn. Vẫn chốt và giữ chữ hiện có?",
    );
    assert.equal(getConfirmQuestion("submit", { pendingCount: 0 }), null);
    assert.equal(getConfirmQuestion("submit", {}), null);
  });

  test("ghép lại từ đầu: luôn hỏi; hành động lạ thì không hỏi", () => {
    assert.equal(getConfirmQuestion("restart"), RESTART_Q);
    assert.equal(getConfirmQuestion("khong-co"), null);
  });
});

describe("T91a — chế độ nháp về auto khi đổi mã ca", () => {
  test("cùng ca giữ chế độ đã chọn, khác ca hoặc chưa chọn thì về auto", () => {
    assert.equal(modeForCase({ caseId: "CA-001", mode: "plain" }, "CA-001"), "plain");
    assert.equal(modeForCase({ caseId: "CA-001", mode: "plain" }, "CA-002"), "auto");
    assert.equal(modeForCase({ caseId: "CA-001", mode: "claude" }, "CA-002"), "auto");
    assert.equal(modeForCase(null, "CA-001"), "auto");
  });

  test("CA-001 chọn plain → CA-002 → quay lại CA-001: về auto, không hiện lại plain", () => {
    // Mô phỏng MergePanel: mỗi lần render đặt lại state nếu mã ca đổi, rồi đọc chế độ
    let state = { caseId: "CA-001", mode: "auto" };
    const render = (caseId) => { if (state.caseId !== caseId) state = nextModeState(state, caseId); return modeForCase(state, caseId); };
    state = { caseId: "CA-001", mode: "plain" };
    assert.equal(render("CA-001"), "plain");
    assert.equal(render("CA-002"), "auto");
    assert.equal(render("CA-001"), "auto");
    const same = { caseId: "CA-003", mode: "word" };
    assert.equal(nextModeState(same, "CA-003"), same);
  });

  test("MergePanel lưu chế độ kèm mã ca và đọc qua modeForCase", () => {
    const code = readCode("components/doctor/merge-panel.js");
    assert.match(code, /useState\(\(\)\s*=>\s*\(\{\s*caseId,\s*mode:\s*pickInitialDraftMode\(/);
    assert.match(code, /modeForCase\(/);
    assert.match(code, /if \(modeState\.caseId !== caseId\) setModeState\(nextModeState\(modeState, caseId\)\)/);
    assert.equal(/useState\("auto"\)/.test(code), false);
  });
});

describe("T91a — hàm thuần của hộp xác nhận", () => {
  test("isConfirmed chỉ nhận đúng true; event hay object giống event là false", () => {
    assert.equal(isConfirmed(true), true);
    for (const value of [undefined, null, false, 1, "true", {}, { type: "click", target: {} }]) assert.equal(isConfirmed(value), false);
  });

  test("visibleFor chỉ trả câu hỏi của đúng ca", () => {
    const pending = { caseId: "CA-001", action: "merge", question: "Q" };
    assert.equal(visibleFor(pending, "CA-001"), pending);
    assert.equal(visibleFor(pending, "CA-002"), null);
    assert.equal(visibleFor(null, "CA-001"), null);
  });

  test("mustAsk: câu tính lại khác câu đã đồng ý thì hỏi lại", () => {
    const q2 = getConfirmQuestion("submit", { pendingCount: 2 });
    const q3 = getConfirmQuestion("submit", { pendingCount: 3 });
    assert.equal(mustAsk({ question: null, confirmed: false }), false);
    assert.equal(mustAsk({ question: q2, confirmed: { type: "click" } }), true);
    assert.equal(mustAsk({ question: q2, confirmed: true, agreedQuestion: q2 }), false);
    assert.equal(mustAsk({ question: q3, confirmed: true, agreedQuestion: q2 }), true);
  });
});

describe("T91a — hộp xác nhận nằm ngay trên trang", () => {
  test("không còn window.confirm trong components/doctor/** và hooks/**", () => {
    for (const rel of [...listJs("components/doctor"), ...listJs("hooks")]) {
      assert.equal(/window\.confirm|\bconfirm\s*\(/.test(readCode(rel)), false, rel);
    }
  });

  test("InlineConfirm có alertdialog, 2 nút Tiếp tục / Giữ nguyên cao tối thiểu 44px", () => {
    const code = readCode("components/doctor/inline-confirm.js");
    assert.ok(code.includes('role="alertdialog"'));
    assert.ok(code.includes("Tiếp tục") && code.includes("Giữ nguyên"));
    const buttons = code.match(/<button[\s\S]*?<\/button>/g) ?? [];
    assert.equal(buttons.length, 2);
    // Cả 2 nút dùng chung buttonClass, và buttonClass có min-h-11
    for (const btn of buttons) assert.ok(btn.includes("${buttonClass}"), btn);
    assert.match(code, /const buttonClass = "[^"]*\bmin-h-11\b/);
    assert.equal(/\bconsole\.|process\.env/.test(code), false);
  });

  test("DoctorWorkspace hỏi qua useInlineConfirm (dùng getConfirmQuestion), MergePanel vẽ InlineConfirm", () => {
    const ws = readCode("components/doctor/doctor-workspace.js");
    assert.ok(ws.includes("useInlineConfirm(") && ws.includes("confirm.shouldAsk("));
    assert.ok(readCode("hooks/use-inline-confirm.js").includes("getConfirmQuestion("));
    assert.match(ws, /function handleSelectCase[\s\S]*?confirm\.clear\(\)/);
    assert.match(ws, /onReturnForRevision=\{[^}]*confirm\.clear\(\)/);
    assert.match(ws, /!drafts\.submitForReview\(\)\) return;\s*confirm\.clear\(\)/);
    // Mỗi dòng một câu lệnh if
    assert.equal(/\);[ \t]*if \(/.test(ws), false);
    const box = readCode("components/doctor/inline-confirm.js");
    assert.ok(box.includes("document.activeElement") && box.includes("opener.focus()"));
    const panel = readCode("components/doctor/merge-panel.js");
    assert.ok(panel.includes("<InlineConfirm"));
    const hook = readCode("hooks/use-auto-draft.js");
    assert.match(hook, /const handleRestart = useCallback\(\(\) => \{\s*applySyncedDraft/);
  });

  test("tệp mới và tệp sửa đều dưới 200 dòng, không console, không process.env ở components/hooks", () => {
    const files = [
      "components/doctor/doctor-workspace.js", "components/doctor/merge-panel.js", "components/doctor/inline-confirm.js",
      "hooks/use-inline-confirm.js", "hooks/use-toast-message.js", "hooks/use-auto-draft.js", "lib/review/confirm-questions.js",
      "lib/auto-draft/draft-mode.js", "test/t91a-xac-nhan-tai-cho.test.js",
    ];
    for (const rel of files) {
      const src = read(rel);
      assert.ok(src.split(/\r?\n/).length < 200, `Quá 200 dòng: ${rel}`);
      if (!rel.startsWith("test/")) assert.equal(/\bconsole\./.test(src), false, rel);
      if (/^(components|hooks)\//.test(rel)) assert.equal(/process\.env/.test(src), false, rel);
    }
  });
});

describe("T91a — đọc mẫu Word bằng đường dẫn cố định, vẫn đóng gói mẫu", () => {
  test("hai nơi đọc mẫu dùng chung readTemplateFile, không còn path.join với biến", () => {
    for (const rel of ["lib/word-export/docx-builder.js", "lib/word-preview/template-parts.js"]) {
      assert.equal(/path\.join\(process\.cwd\(\),\s*TEMPLATE_RELATIVE_PATH\)/.test(readCode(rel)), false, rel);
    }
    assert.ok(readCode("lib/word-preview/template-parts.js").includes("readTemplateFile()"));
    assert.match(readCode("lib/word-export/docx-builder.js"), /path\.join\(process\.cwd\(\), "assets", "templates", "viet-y-benh-an-mau\.docx"\)/);
  });

  test("readTemplateFile đọc đúng tệp mẫu (ZIP OOXML) và trùng hằng TEMPLATE_RELATIVE_PATH", async () => {
    assert.equal(TEMPLATE_RELATIVE_PATH, "assets/templates/viet-y-benh-an-mau.docx");
    const literal = readCode("lib/word-export/docx-builder.js").match(/path\.join\(process\.cwd\(\), ((?:"[^"]+",? ?)+)\)/)?.[1] ?? "";
    assert.equal([...literal.matchAll(/"([^"]+)"/g)].map((m) => m[1]).join("/"), TEMPLATE_RELATIVE_PATH);
    const buffer = await readTemplateFile();
    assert.deepEqual([...buffer.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
    assert.ok(buffer.equals(fs.readFileSync(path.join(ROOT_DIR, TEMPLATE_RELATIVE_PATH))));
  });

  test("next.config khai báo outputFileTracingIncludes đúng tệp mẫu cho 2 route dùng mẫu", () => {
    const includes = nextConfig.outputFileTracingIncludes ?? {};
    assert.deepEqual(includes["/api/mau-word"], [`./${TEMPLATE_RELATIVE_PATH}`, `./${BADT_TEMPLATE_RELATIVE_PATH}`], "/api/mau-word");
    assert.deepEqual(includes["/api/xuat-word"], [`./${TEMPLATE_RELATIVE_PATH}`, `./${BADT_TEMPLATE_RELATIVE_PATH}`], "/api/xuat-word");
    assert.ok(fs.existsSync(path.join(ROOT_DIR, "app/api/mau-word/route.js")));
    assert.ok(fs.existsSync(path.join(ROOT_DIR, "app/api/xuat-word/route.js")));
  });
});
