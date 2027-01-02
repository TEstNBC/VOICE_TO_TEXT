import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it, test } from "node:test";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { getMeasure, makeMeasure, setMeasure } from "../lib/measures/measures-state.js";
import {
  buildSpokenSuggestions,
  buildSuggestionsFromVitals,
  dismissSuggestion,
  filterVisibleSuggestions,
} from "../lib/measures/spoken-suggestions.js";

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const extractSection = (draft, startMarker, endMarker) => {
  const from = draft.indexOf(startMarker);
  const to = endMarker ? draft.indexOf(endMarker, from) : draft.length;
  return from >= 0 ? draft.slice(from, to >= 0 ? to : draft.length) : "";
};

describe("T135 — bác sĩ xác nhận số đo nghe được từ lời nói", () => {
  it("1. Mỗi vị trí đo ra đúng thứ tự, đúng entries; ghi bằng setMeasure thì số vào đúng 4a, 4d và không đụng nhịp tim", () => {
    const speechText = "trán 36,5, lòng bàn tay 36,2, lòng bàn chân 35,8, huyết áp tay trái 128/82, huyết áp tay phải 124/80";
    const list = buildSpokenSuggestions(speechText, null);

    assert.deepEqual(list.map((x) => x.key), ["bpLeft", "bpRight", "forehead", "palm", "sole"]);
    assert.deepEqual(list.map((x) => x.label), ["Huyết áp Trái", "Huyết áp Phải", "Trán", "Lòng bàn tay", "Lòng bàn chân"]);
    assert.deepEqual(list.map((x) => x.display), ["128/82 mmHg", "124/80 mmHg", "36,5 °C", "36,2 °C", "35,8 °C"]);
    assert.deepEqual(list[0].entries, [[["bp", "left", "sys"], 128], [["bp", "left", "dia"], 82]]);
    assert.deepEqual(list[2].entries, [[["thermals", "forehead"], 36.5]]);

    let measures = null;
    for (const item of list) {
      for (const [entryPath, value] of item.entries) {
        measures = setMeasure(measures, entryPath, makeMeasure(value, "ghi_am"));
      }
    }
    assert.equal(getMeasure(measures, ["bp", "left", "hr"]), null);
    assert.equal(getMeasure(measures, ["bp", "right", "hr"]), null);
    assert.equal(getMeasure(measures, ["thermals", "forehead"]).source, "ghi_am");

    const { draft } = composeLocalDraft({ speechText: "", measures });
    const sec4a = extractSection(draft, "(a) Áp huyết", "(b) pH");
    const sec4d = extractSection(draft, "(d) Nhiệt lưu", "(e) Lưu lượng");
    assert.match(sec4a, /T: 128\/82 \/ P: 124\/80 mmHg/);
    assert.match(sec4d, /Trán \(36,50–36,90°C\): 36,5°C/);
    assert.match(sec4d, /Lòng bàn tay \(36,00–36,40°C\): 36,2°C/);
    assert.match(sec4d, /Lòng bàn chân \(35,70–36,00°C\): 35,8°C/);
  });

  it("2. Chưa xác nhận: nháp dựng từ speechText không có nhiệt độ nghe được ở 4d", () => {
    const speechText = "trán 36,5, lòng bàn tay 36,2, lòng bàn chân 35,8";
    assert.equal(buildSpokenSuggestions(speechText, null).length, 3);

    const { draft } = composeLocalDraft({ speechText });
    const sec4d = extractSection(draft, "(d) Nhiệt lưu", "(e) Lưu lượng");
    assert.ok(sec4d.includes("Trán (36,50–36,90°C): [chưa có trong nguồn]"));
    assert.ok(sec4d.includes("Lòng bàn tay (36,00–36,40°C): [chưa có trong nguồn]"));
    assert.ok(sec4d.includes("Lòng bàn chân (35,70–36,00°C): [chưa có trong nguồn]"));
    assert.ok(!sec4d.includes("36,5°C") && !sec4d.includes("36,2°C") && !sec4d.includes("35,8°C"));
  });

  test("2b. Chưa xác nhận: nháp dựng từ speechText không có huyết áp 128/82 ở 4a", { todo: "T136: bộ đọc cũ còn tự đưa huyết áp từ lời nói vào 4a" }, () => {
    const speechText = "huyết áp tay trái 128/82";
    assert.equal(buildSpokenSuggestions(speechText, null).length, 1);

    const { draft } = composeLocalDraft({ speechText });
    const sec4a = extractSection(draft, "(a) Áp huyết", "(b) pH");
    assert.ok(sec4a.includes("Áp huyết: [chưa có trong nguồn]"));
    assert.ok(!sec4a.includes("128/82"));
  });

  it("3. Trùng số không đề xuất; khác số có current đúng nguồn; huyết áp mới có một nửa; loại số ngoài khoảng", () => {
    let sameMeasures = setMeasure(null, ["thermals", "forehead"], makeMeasure(36.5, "nhap_tay"));
    sameMeasures = setMeasure(sameMeasures, ["bp", "left", "sys"], makeMeasure(128, "may_do"));
    sameMeasures = setMeasure(sameMeasures, ["bp", "left", "dia"], makeMeasure(82, "may_do"));
    assert.deepEqual(buildSpokenSuggestions("trán 36,5, huyết áp tay trái 128/82", sameMeasures), []);

    let diffMeasures = setMeasure(null, ["thermals", "forehead"], makeMeasure(36.8, "nhap_tay"));
    diffMeasures = setMeasure(diffMeasures, ["bp", "left", "sys"], makeMeasure(130, "may_do"));
    diffMeasures = setMeasure(diffMeasures, ["bp", "left", "dia"], makeMeasure(85, "may_do"));
    const diffList = buildSpokenSuggestions("trán 36,5, huyết áp tay trái 128/82", diffMeasures);
    assert.equal(diffList.find((x) => x.key === "forehead")?.current, "36,8 (gõ tay)");
    assert.equal(diffList.find((x) => x.key === "bpLeft")?.current, "130/85 (máy đo)");

    let halfMeasures = setMeasure(null, ["bp", "left", "sys"], makeMeasure(128, "nhap_tay"));
    halfMeasures = setMeasure(halfMeasures, ["bp", "right", "dia"], makeMeasure(80, "may_do"));
    const halfList = buildSpokenSuggestions("huyết áp tay trái 128/82, huyết áp tay phải 124/80", halfMeasures);
    assert.equal(halfList.find((x) => x.key === "bpLeft")?.current, "tâm thu 128 (gõ tay)");
    assert.equal(halfList.find((x) => x.key === "bpRight")?.current, "tâm trương 80 (máy đo)");

    const bad = buildSuggestionsFromVitals({
      bpLeft: { sys: 80, dia: 120, display: "80/120" },
      bpRight: { sys: 350, dia: 80, display: "350/80" },
      forehead: { value: 50, display: "50" },
      palm: { value: 20, display: "20" },
      sole: null,
    }, null);
    assert.deepEqual(bad, []);
  });

  it("4. Nói lại có changedFrom là số trước đó", () => {
    const list = buildSpokenSuggestions("trán 36,2, trán 36,5, huyết áp tay trái 130/85, huyết áp tay trái 128/82", null);
    assert.equal(list.find((x) => x.key === "forehead")?.changedFrom, "36,2");
    assert.equal(list.find((x) => x.key === "bpLeft")?.changedFrom, "130/85");
  });

  it("5. Chỉ lấy từ speechText; rỗng hoặc measures null trả mảng rỗng, không lỗi", () => {
    assert.deepEqual(buildSpokenSuggestions("", null), []);
    assert.deepEqual(buildSpokenSuggestions("   ", undefined), []);
    assert.deepEqual(buildSpokenSuggestions(null, null), []);
    const panelSrc = readSrc("components/doctor/measures-panel.js");
    assert.match(panelSrc, /buildSpokenSuggestions\(speechText,\s*measures\)/);
    assert.doesNotMatch(panelSrc, /buildSpokenSuggestions\([^)]*handwritingText/);
  });

  it("6. Phần nhớ Bỏ qua và đề xuất đã nhận: sửa/xoá ô không hiện lại số cũ; nói số mới thì hiện", () => {
    const speech = "trán 36,5, lòng bàn tay 36,5, huyết áp tay trái 128/82";
    const s1 = buildSpokenSuggestions(speech, null);
    let dismissed = dismissSuggestion({}, s1.find((x) => x.key === "forehead"));
    const bpItem = s1.find((x) => x.key === "bpLeft");
    // Nhận 128/82: ghi vào measures và đánh dấu đã xử lý qua dismissSuggestion
    let measures = null;
    for (const [p, v] of bpItem.entries) measures = setMeasure(measures, p, makeMeasure(v, "ghi_am"));
    dismissed = dismissSuggestion(dismissed, bpItem);
    assert.deepEqual(filterVisibleSuggestions(buildSpokenSuggestions(speech, measures), dismissed).map((x) => x.key), ["palm"]);

    // Sửa ô Tâm thu hoặc xoá ô: đề xuất cũ 128/82 không hiện lại
    const edited = setMeasure(measures, ["bp", "left", "sys"], makeMeasure(135, "nhap_tay"));
    assert.deepEqual(filterVisibleSuggestions(buildSpokenSuggestions(speech, edited), dismissed).map((x) => x.key), ["palm"]);
    const cleared = setMeasure(setMeasure(edited, ["bp", "left", "sys"], null), ["bp", "left", "dia"], null);
    assert.deepEqual(filterVisibleSuggestions(buildSpokenSuggestions(speech, cleared), dismissed).map((x) => x.key), ["palm"]);

    // Bác sĩ nói số mới thì đề xuất mới hiện lại
    const s2 = buildSpokenSuggestions("trán 36,8, huyết áp tay trái 140/90", cleared);
    assert.deepEqual(filterVisibleSuggestions(s2, dismissed).map((x) => x.key), ["bpLeft", "forehead"]);
  });

  it("7. Kiểm tra giao diện Vòng 1 & Vòng 2: khoá nút khi ghi âm, role=status ở tiêu đề, chuyển tiêu điểm, dưới 200 dòng", () => {
    const uiSrc = readSrc("components/doctor/spoken-suggestions.js");
    const panelSrc = readSrc("components/doctor/measures-panel.js");
    const gridSrc = readSrc("components/doctor/sources-grid.js");

    assert.ok(uiSrc.includes("min-h-11") && uiSrc.includes("aria-label") && uiSrc.includes("isLocked"));
    assert.ok(uiSrc.includes("Dùng số này") && uiSrc.includes("Thay bằng số này") && uiSrc.includes("Bỏ qua"));
    assert.doesNotMatch(uiSrc, /dùng tất cả/i);
    // role="status" chỉ ở dòng tiêu đề, không ở thẻ div bọc ngoài
    assert.match(uiSrc, /<p\s+role="status"[^>]*>\s*Số nghe được, chờ bác sĩ xác nhận/);
    assert.doesNotMatch(uiSrc, /<div[^>]*role="status"/);
    // Khoá cả hai nút khi đang ghi âm và đổi key của <li> theo chữ ký số
    assert.ok(uiSrc.includes("Dừng ghi âm để xác nhận số."));
    assert.equal((uiSrc.match(/disabled=\{isRecording\}/g) ?? []).length, 2);
    assert.ok(uiSrc.includes("disabled:opacity-50") && uiSrc.includes("getSuggestionSignature"));
    assert.ok(uiSrc.includes("key={`${item.key}:${signature}`}"));

    // MeasuresPanel nhận isRecording từ SourcesGrid; cắt riêng thân handleAcceptSuggestion để tránh khớp nhầm sang handleDismissSuggestion
    assert.match(gridSrc, /<MeasuresPanel[^>]*isRecording=\{recorder\.isBusy\}/);
    const acceptStart = panelSrc.indexOf("function handleAcceptSuggestion");
    const dismissStart = panelSrc.indexOf("function handleDismissSuggestion", acceptStart);
    assert.ok(acceptStart >= 0 && dismissStart > acceptStart);
    const acceptBody = panelSrc.slice(acceptStart, dismissStart);
    assert.match(acceptBody, /dismissSuggestion\(prev,\s*item\)/);
    assert.ok(acceptBody.includes('pendingFocusRef.current = { type: "field"'));
    assert.match(panelSrc, /if\s*\(isLocked\s*\|\|\s*isRecording/);
    assert.ok(panelSrc.includes("data-measure-path") && panelSrc.includes("data-suggestion-action"));

    for (const rel of [
      "lib/measures/spoken-suggestions.js",
      "components/doctor/spoken-suggestions.js",
      "components/doctor/measures-panel.js",
      "components/doctor/measure-field.js",
      "components/doctor/sources-grid.js",
      "test/t135-xac-nhan-so-nghe.test.js",
    ]) {
      const lines = readSrc(rel).split(/\r?\n/).length;
      assert.ok(lines < 200, `${rel} vượt 200 dòng (${lines})`);
    }
  });
});
