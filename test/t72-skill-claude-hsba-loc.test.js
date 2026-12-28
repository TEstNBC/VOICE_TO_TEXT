// Chạy mọi ví dụ trong skill T72 qua code thật: khung CA-001 -> chèn đúng ô -> bộ lọc máy chủ -> trình đọc Word.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildDraftSkeleton,
  sanitizeClaudeDraft,
  sanitizeClaudeListItem,
} from "../lib/claude-draft/draft-format.js";
import { MAX_CLEAN_LEN, MAX_LIST_ITEMS, MAX_LIST_ITEM_LEN } from "../lib/claude-draft/draft-service.js";
import {
  extractEditableBlocksFromDraft,
  replaceEditableBlockInDraft,
} from "../lib/merge/viet-y-editor-sync.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { MSG } from "../lib/mcp/guard.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const skill = read("docs/05-mau/skill-claude-hsba.md");
const caseRecord = SAMPLE_CASES.find((item) => item.id === "CA-001");
const skeleton = buildDraftSkeleton(caseRecord);

const BLOCK_OF = {
  "2(a)": "sec2a", "2(b)": "sec2b", "2(c)": "sec2c", 3: "sec3", "4(a)": "sec4a", "4(b)": "sec4b",
  "4(c)": "sec4c", "4(d)": "sec4d", "4(e)": "sec4e", "4(f)": "sec4f", "4(g)": "sec4fg", "Phụ lục A": "appendixA",
};

// Lấy các ví dụ dạng `- ...` (ô X) trong một mục "### <tiêu đề>"
function examples(heading) {
  const section = skill.split(`\n### ${heading}`)[1]?.split(/\n##/)[0];
  assert.ok(section, `Thiếu mục ${heading}`);
  return [...section.matchAll(/`(- [^`]+)` \(ô ([^)]*\)?|Phụ lục A)\)/g)].map(([, line, cell]) => {
    assert.ok(BLOCK_OF[cell], `Ô lạ: ${cell}`);
    return { line, key: BLOCK_OF[cell] };
  });
}

// Thay dòng giữ chỗ của một ô bằng các dòng mới, giữ lại dòng YBS
function fill(draft, key, lines) {
  const body = extractEditableBlocksFromDraft(draft).blocks[key].split("\n");
  const ybs = body.filter((line) => line.includes("YBS kết luận"));
  return replaceEditableBlockInDraft(draft, key, [...lines, ...ybs].join("\n"));
}

// Chèn mọi ví dụ vào một bản nháp, mỗi ô theo đúng thứ tự xuất hiện trong skill
function sanitizeAll(items) {
  let draft = skeleton;
  for (const key of new Set(items.map((item) => item.key))) {
    draft = fill(draft, key, items.filter((item) => item.key === key).map((item) => item.line));
  }
  return sanitizeClaudeDraft({ banNhap: draft, caseRecord });
}

const run = (key, lines) => sanitizeAll(lines.map((line) => ({ key, line })));
const kept = (text, line) => text.includes(line.replace(/\[Nguồn:.*$/, "").trim());
const tagged = (line) => `${line} [Nguồn: lời thoại]`;

describe("T72: ví dụ trong skill chạy qua bộ lọc và trình đọc Word", () => {
  test("ví dụ đúng: từng dòng và cả bản nháp đều được giữ", () => {
    const good = examples("Ví dụ đúng");
    assert.ok(good.length >= 6);
    for (const { line } of good) assert.doesNotMatch(line, /\d\s*(?:mg|viên)/iu);
    for (const item of [...good, ...examples("Số đo Mục 4")]) {
      const result = sanitizeAll([item]);
      assert.deepEqual(result.removed, [], item.line);
      assert.ok(kept(result.text, item.line), item.line);
    }
    assert.deepEqual(sanitizeAll([...good, ...examples("Số đo Mục 4")]).removed, []);
  });

  test("ví dụ sai: dòng nào cũng bị bỏ", () => {
    const bad = examples("Ví dụ sai");
    assert.ok(bad.length >= 9);
    for (const item of bad) {
      const result = sanitizeAll([item]);
      assert.equal(result.removed.length, 1, item.line);
      assert.ok(!kept(result.text, item.line), item.line);
    }
  });

  test("số đo Mục 4 được Word đọc đúng", () => {
    const result = sanitizeAll(examples("Số đo Mục 4"));
    const parsed = parseDraftForVietYTemplate(result.text.split("\n"));
    assert.deepEqual(parsed.tempRows.map((row) => row.tempRaw), ["36,7°C", "36,2°C", "35,9°C"]);
    const pi = Object.fromEntries(parsed.piRows.map((row) => [row.key, [row.piLeft, row.piRight]]));
    assert.deepEqual(pi.phoi, ["4,2", "4,5"]);
    assert.deepEqual(pi.canty, ["3,1", "[trống]"]);
    assert.match(parsed.sec4a.join("\n"), /T: 130\/85 \/ P: 128\/82 mmHg \| Nhịp tim: 78 l\/p \| SpO2: 98%/);
    assert.match(parsed.sec4b.join("\n"), /pH nước tiểu: 6,5 \| pH nước bọt: 7,0/);
    assert.match(parsed.sec4c.join("\n"), /5,6 mmol\/L/);
    assert.doesNotMatch([...parsed.sec4a, ...parsed.sec4b, ...parsed.sec4c].join("\n"), /chưa có trong nguồn/);
  });

  test("8 tên kinh và phần PR, Sóng trong skill được Word đọc đúng cột", () => {
    const names = ["Phổi", "Tâm bào", "Đại tràng", "Cơ tim", "Can tỳ", "Dạ dày", "Thận", "Mật"];
    for (const name of names) assert.ok(skill.includes(name), name);
    const extra = skill.match(/`(\| PR\(T\)[^`]+)`/)[1];
    const lines = names.map((name, i) => `- ${name} (${i < 4 ? "Tay >3,5–<9" : "Chân >2,5–<7"}): PI(T): 4,${i} | PI(P): 5,${i} ${extra} [Nguồn: ghi chú]`);
    const result = run("sec4e", lines);
    assert.deepEqual(result.removed, []);
    parseDraftForVietYTemplate(result.text.split("\n")).piRows.forEach((row, i) => {
      assert.deepEqual([row.piLeft, row.piRight, row.prLeft, row.prRight, row.wave], [`4,${i}`, `5,${i}`, "70", "72", "đều"], row.key);
    });
  });

  test("giữ cả dòng giữ chỗ thì Word mất số đo, thay dòng giữ chỗ thì còn", () => {
    const line = "- Trán (36,50–36,90°C): 36,7°C [Nguồn: ghi chú]";
    const body = extractEditableBlocksFromDraft(skeleton).blocks.sec4d;
    const both = sanitizeClaudeDraft({ banNhap: replaceEditableBlockInDraft(skeleton, "sec4d", `${body}\n${line}`), caseRecord });
    assert.match(parseDraftForVietYTemplate(both.text.split("\n")).tempRows[0].tempRaw, /chưa có/);
  });

  test("cách viết thuốc và bệnh nền skill khuyên dùng đều qua bộ lọc", () => {
    for (const line of [
      "- Đang dùng amlodipin, metformin.", "- BN có tự dùng thuốc hạ sốt, thấy đỡ.",
      "- Tiền sử đái tháo đường 3 năm.", "- 3 năm nay bị đái tháo đường.", "- Tiền sử đái tháo đường từ năm 2023.",
    ]) assert.deepEqual(run("sec4fg", [tagged(line)]).removed, [], line);
  });

  test("thứ tự dòng: thuốc cuối ô, dấu chấm, 'BN theo dõi' như skill dặn", () => {
    const count = (lines) => run("sec4fg", lines.map(tagged)).removed[0]?.count ?? 0;
    const drug = "- Đang dùng metformin.";
    assert.equal(count(["- Ho khan.", "- BN nhập viện 3 lần.", "- BN theo dõi huyết áp tại nhà.", "- Dị ứng thuốc: penicillin.", drug]), 0);
    // T105: dòng sau mở đầu "Đang dùng" không bị soát bản nối sát nữa.
    assert.equal(count(["- Ho khan", drug.slice(0, -1)]), 0);
    // Vẫn cần dấu chấm: chữ "tăng" của "tăng huyết áp" bị coi là chỉ định thuốc cho dòng sau.
    const history = "- Tiền sử tăng huyết áp 5 năm";
    assert.equal(count([history, drug]), 2);
    assert.equal(count([`${history}.`, drug]), 0);
    assert.equal(count([drug, "- 3 lần nhập viện."]), 2);
    assert.equal(count(["- Dị ứng thuốc: penicillin.", "- 3 lần nhập viện."]), 2);
    assert.equal(count(["- Theo dõi huyết áp tại nhà.", "- Ho khan."]), 2);
  });

  test("bảng đầu dòng sai ô khớp bộ lọc", () => {
    const rows = [...skill.matchAll(/^\| (`[^|]+) \| ([^|]+) \|$/gm)];
    assert.equal(rows.length, 9);
    for (const [, starts, cells] of rows) {
      const home = BLOCK_OF[cells.match(/[24]\([a-g]\)/)[0]];
      const wrong = home.startsWith("sec2") ? (home === "sec2a" ? "sec2b" : "sec2a") : home.startsWith("sec4a") ? "sec4b" : "sec4a";
      for (const [, start] of starts.matchAll(/`([^`]+)`/g)) {
        const line = tagged(`- ${start} ghi nhận.`);
        assert.deepEqual(run(home, [line]).removed, [], `${start} đúng ô`);
        assert.equal(run(wrong, [line]).removed.length, 1, `${start} sai ô`);
      }
    }
    for (const start of ["5/12", "(a)", "2a", "4g", "Chuẩn I", "PHỤ LỤC"]) {
      assert.equal(run("sec3", [tagged(`- ${start} ghi nhận.`)]).removed.length, 1, start);
    }
  });

  test("ví dụ cho canh_bao: câu khuyên dùng được giữ, câu chép kết luận bị bỏ", () => {
    assert.ok(sanitizeClaudeListItem("Phiếu xét nghiệm có dòng kết luận, BS xem bản gốc"));
    const bad = skill.match(/`([^`]+)` \(canh_bao\): chép/)[1];
    assert.equal(sanitizeClaudeListItem(bad), null);
  });

  test("nhãn xét nghiệm được đổi đúng và dấu [không rõ] vào Phụ lục A của Word", () => {
    const result = run("sec3", ["- Ure: 5,1 mmol/L [Nguồn: xét nghiệm]"]);
    assert.ok(result.text.includes("- Ure: 5,1 mmol/L [Nguồn: phiếu xét nghiệm, Claude đọc]"));
    const unsure = run("sec2a", ["- Ho khan [không rõ] ngày. [Nguồn: ghi chú]"]);
    assert.equal(parseDraftForVietYTemplate(unsure.text.split("\n")).uncertainItems.length, 1);
  });

  test("giới hạn, nhãn nguồn và câu lỗi khớp code", () => {
    assert.ok(skill.includes(`dưới **${MAX_CLEAN_LEN.toLocaleString("vi-VN").replace(".", " ")} ký tự**`));
    assert.equal(skill.split(`tối đa ${MAX_LIST_ITEMS} mục, mỗi mục ≤ ${MAX_LIST_ITEM_LEN} ký tự`).length - 1, 2);
    const rules = read("lib/mcp/tools/lay-khung-hsba.js");
    const labels = rules.match(/\[Nguồn: [^\]]+\]/g);
    assert.equal(labels.length, 3);
    for (const label of labels) assert.ok(skill.includes(label), label);
    assert.deepEqual([...new Set(skill.match(/\[Nguồn: [^\]]+\]/g))].sort(), [...labels].sort());
    for (const key of ["rate", "caseId", "caseDenied"]) assert.ok(skill.includes(MSG[key]), key);
    const service = read("lib/claude-draft/draft-service.js") + read("lib/claude-draft/draft-format.js");
    for (const message of [
      "Bản nháp ghi mã ca khác với ca đang lưu.", "Bản nháp quá dài, hãy rút gọn dưới 11.000 ký tự.",
      "Danh sách chỗ chưa chắc hoặc cảnh báo không hợp lệ.", "Bản nháp đang trống.",
    ]) assert.ok(skill.includes(message) && service.includes(message), message);
    assert.ok(skill.includes("🤖 Nháp từ Claude") && read("components/doctor/draft-mode-tabs.js").includes("🤖 Nháp từ Claude"));
  });
});
