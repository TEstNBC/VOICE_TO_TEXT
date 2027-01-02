// Kiểm tĩnh giao diện và hook kho tạm 72 giờ (T68 PHẦN C, tiêu chí 13):
// Kiểm tra an toàn trình duyệt, chữ cố định, responsive 360px, gắn đúng vị trí trong sources-grid và giới hạn dưới 200 dòng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const HOOK_PATH = "hooks/use-temp-sources.js";
const BAR_PATH = "components/doctor/temp-source-bar.js";
const GRID_PATH = "components/doctor/sources-grid.js";
const HANDWRITING_PATH = "components/doctor/handwriting-source.js";
const LAB_PATH = "components/doctor/lab-source.js";

describe("Kiểm tĩnh PHẦN C — hook và thanh Lưu tạm cho Claude", () => {
  test("hook và thanh không chứa API trình duyệt bị cấm, bí mật hay console.*", () => {
    const hookSrc = read(HOOK_PATH);
    const barSrc = read(BAR_PATH);
    const forbidden = /\blocalStorage\b|\bsessionStorage\b|\bprocess\.env\b|\bwindow\.confirm\b|\bfile\.name\b|\bTEMP_SOURCE_KEY\b|\bconsole\./;

    assert.equal(forbidden.test(hookSrc), false);
    assert.equal(forbidden.test(barSrc), false);
    assert.equal(/\bAbortController\b|\.abort\(/.test(hookSrc), false);
  });

  test("hook gọi đúng hàm từ client-sync và source-summary", () => {
    const hookSrc = read(HOOK_PATH);
    for (const fn of ["fetchTempSources", "clearTempSources", "sendCaseSources", "summarizeTempSources", "useLeaveWarning"]) {
      assert.ok(hookSrc.includes(fn), `Thiếu lời gọi ${fn} trong ${HOOK_PATH}`);
    }
    assert.ok(hookSrc.includes("unmountedRef.current = false"), "Thiếu đặt lại cờ dừng cho StrictMode");
    // Dừng ngay lúc vừa gửi xong vẫn phải xoá bản lưu
    assert.match(hookSrc, /sendRes\.ok && stopByCaseRef\.current\[id\]\) \{\s*const delRes = await clearTempSources/);
    assert.ok(
      hookSrc.includes("Kho lưu tạm chưa dùng được. Thử lại sau; nếu vẫn lỗi, báo người quản trị kiểm tra cấu hình."),
      "Thiếu thông báo 503 cố định"
    );
  });

  test("thanh TempSourceBar đủ chữ cố định, nút min-h-11, responsive 360px và gọi đúng hàm thuần", () => {
    const barSrc = read(BAR_PATH);
    const requiredSnippets = [
      "Lưu tạm cho Claude",
      "Bấm lưu là đồng ý gửi ảnh, phiếu xét nghiệm và lời trao đổi của ca này lên máy chủ. Bản lưu được mã hoá, hết hạn sau tối đa 72 giờ. Lần lưu mới thay toàn bộ bản cũ.",
      "Claude chưa đọc được bản lưu này cho tới khi kết nối xong.",
      "Chỉ dùng dữ liệu giả. Lời trao đổi được tự che số điện thoại, CCCD, email; tên người, ngày sinh có thể không được che hết. Hãy tự xoá trước khi lưu.",
      "Nội dung đang mở khác bản lưu. Bản cũ vẫn còn trên máy chủ; hãy lưu lại hoặc xoá.",
      "Không so được bản lưu với nội dung đang mở; hãy lưu lại nếu đã sửa.",
      "Bản lưu chưa đủ tệp, hãy lưu lại.",
      "Chưa biết trên máy chủ có bản lưu tạm hay không.",
      "Thay bản cũ",
      "Giữ bản cũ",
      "Dừng và xoá",
      "Thử lại",
      "min-h-11",
      "w-full sm:w-auto",
      "min-w-0",
      "flex-wrap",
      "break-words",
      'role="status"',
      'role="alert"',
      "summarizeTempSources",
      "formatExpiry",
      "isSnapshotStale",
      "needsReplaceConfirm",
      "getSaveBlockReason",
    ];
    for (const snippet of requiredSnippets) {
      assert.ok(barSrc.includes(snippet), `Thiếu "${snippet}" trong ${BAR_PATH}`);
    }
  });

  test("mọi nút của thanh cao ít nhất 44px (min-h-11)", () => {
    const barSrc = read(BAR_PATH);
    const styles = [...barSrc.matchAll(/const (BTN_\w+) =\s*"([^"]+)"/g)];
    assert.equal(styles.length, 3);
    for (const [, name, classes] of styles) assert.match(classes, /(^| )min-h-11 /, name);
    const buttons = barSrc.match(/<button\b/g).length;
    assert.equal(barSrc.match(/className=\{(BTN_\w+|busy === "saving" \? BTN_\w+ : BTN_\w+)\}/g).length, buttons);
  });

  test("ca khoá: nút Lưu tắt, nút Xoá không phụ thuộc isLocked (tiêu chí 20)", () => {
    const barSrc = read(BAR_PATH).replace(/\r\n/g, "\n");
    const barProps = read(GRID_PATH).match(/<TempSourceBar[\s\S]*?\/>/)[0];
    assert.ok(barProps.includes("isLocked={isLocked}") && barProps.includes("onRemove={temp.remove}"));
    assert.match(barSrc, /getSaveBlockReason\(\{ \.\.\.current, isLocked, isRecordingBusy \}\)/);
    assert.match(barSrc, /const canSave = [^;]*&& !blockReason;/);
    assert.ok(barSrc.includes("disabled={!canSave}") && barSrc.includes("disabled={!canRemove}"));
    const canRemove = barSrc.match(/const canRemove =([^;]*);/)[1];
    assert.equal(/isLocked|blockReason|canSave/.test(canRemove), false);
  });

  test("sources-grid gắn đúng vị trí TempSourceBar và khóa đúng 2 khối nguồn tệp khi đang gửi", () => {
    const gridSrc = read(GRID_PATH);
    const labPos = gridSrc.indexOf("<LabSource");
    const barPos = gridSrc.indexOf("<TempSourceBar");
    const doctorNotePos = gridSrc.indexOf("<DoctorNoteSource");

    assert.ok(gridSrc.includes("useTempSources({ caseId })"));
    // T161: 4 nguồn đánh số 1–4 liền nhau, thanh Lưu tạm đứng sau ghi chú bác sĩ
    assert.ok(labPos > -1 && doctorNotePos > labPos && barPos > doctorNotePos);
    assert.match(gridSrc, /<TempSourceBar\s+key=\{caseId\}/);
    for (const tag of ["HandwritingSource", "LabSource"]) {
      assert.match(gridSrc.match(new RegExp(`<${tag}\\s[\\s\\S]*?/>`))[0], /isLocked=\{isSourceFileLocked\}/, tag);
    }
    assert.ok(gridSrc.includes("isLocked || Boolean(temp.busy)"));
    assert.ok(gridSrc.includes("isLocked={isLocked}"), "Phải giữ nguyên isLocked cho HandwritingNoteBar và các khối khác");
  });

  test("hai câu 'không lưu tệp trên máy chủ' ở handwriting-source và lab-source đã được thay đúng", () => {
    const hwSrc = read(HANDWRITING_PATH);
    const labSrc = read(LAB_PATH);
    const newPhrase = "chỉ lưu trên máy chủ khi bạn bấm Lưu tạm cho Claude";

    assert.equal(hwSrc.includes("không lưu tệp trên máy chủ"), false);
    assert.equal(labSrc.includes("không lưu tệp trên máy chủ"), false);
    assert.ok(hwSrc.includes(newPhrase));
    assert.ok(labSrc.includes(newPhrase));
  });

  test("mọi tệp code PHẦN C đều dưới 200 dòng và không chứa console.*", () => {
    for (const path of [HOOK_PATH, "hooks/use-leave-warning.js", BAR_PATH, GRID_PATH, HANDWRITING_PATH, LAB_PATH]) {
      const src = read(path);
      assert.equal(/\bconsole\./.test(src), false, `${path} không được chứa console.*`);
      assert.ok(src.split(/\r?\n/).length < 200, `${path} vượt quá giới hạn 200 dòng`);
    }
  });
});
