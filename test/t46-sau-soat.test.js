// Test T46 sau soát: câu nguồn giống tiêu đề, xóa hết nguồn, kết quả AI hỏng và xuất Word. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { applyAiDraft, applyAutoDraft, isDraftStructureBroken } from "../lib/auto-draft/draft-sync.js";
import { toWordSafeDraft } from "../lib/auto-draft/word-safe-draft.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft as edit } from "../lib/merge/viet-y-editor-sync.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";

const compose = (sources) => composeLocalDraft({ caseRecord: SAMPLE_CASES[0], ...sources });
const start = (sources) => applyAutoDraft({ draft: "", sync: null, fresh: compose(sources) });
const blocks = (draft) => extractEditableBlocksFromDraft(draft).blocks;
const wordParse = (draft) => parseDraftForVietYTemplate(toWordSafeDraft(draft).split("\n"));
const BASE = { speechText: "Bệnh nhân ho 3 ngày." };

describe("T46 sau soát: tự ghép", () => {
  for (const concern of ["3/ mất ngủ", "5/12 tái khám được không", "6/ hỏi thuốc", "(c) hỏi thêm"]) {
    test(`câu quan tâm "${concern}" không làm hỏng cấu trúc nháp`, () => {
      const first = start(BASE);
      const fresh = compose({ ...BASE, handwritingText: `Quý BN quan tâm: ${concern}` });
      assert.equal(isDraftStructureBroken(fresh.draft), false);
      const next = applyAutoDraft({ draft: edit(first.draft, "sec2c", "BS sửa"), sync: first.sync, fresh });
      assert.equal(blocks(next.draft).sec2c, "BS sửa");
      for (const offer of Object.values(next.sync.offers)) assert.equal(typeof offer.text, "string");
    });
  }

  test("xóa hết nguồn không làm mất chữ bác sĩ thêm ngoài các ô", () => {
    const first = start(BASE);
    const places = [
      `GHI THÊM\n${first.draft}`,
      first.draft.replace(/^4\/.*$/m, "$&\nGHI THÊM"),
      first.draft.replace(/^2\/.*$/m, "$&\nGHI THÊM"),
      `${first.draft}\nPHỤ LỤC B\nGHI THÊM`,
      first.draft.replace(/^\(b\) Đề nghị/m, "GHI THÊM\n$&"),
    ];
    for (const draft of places) {
      assert.notEqual(draft, first.draft);
      assert.match(applyAutoDraft({ draft, sync: first.sync, fresh: compose({}) }).draft, /GHI THÊM/);
    }
  });

  test("kết quả AI rỗng hoặc sai mẫu thì giữ nguyên nháp", () => {
    const first = start(BASE);
    for (const aiDraft of ["", "chữ tự do"]) assert.deepEqual(applyAiDraft({ ...first, aiDraft, fresh: compose(BASE) }), first);
  });
});

describe("T46 sau soát: xuất Word giữ đủ dòng, đúng mục", () => {
  // T126d: dòng cùng mục mở đầu bằng từ khóa ("Huyết áp ...") được bộ đọc giữ nguyên văn, không cần thêm "– ";
  // dòng có nguy cơ đổi mục lớn / tiểu mục khác vẫn được toWordSafeDraft gắn "– " để giữ đúng mục.
  const cases = [
    ["sec6", "sec6", "5/12 tái khám", true],
    ["sec5", "sec5", "Phụ lục A xem thêm", true],
    ["sec4fg", "sec4fg", "Huyết áp ở nhà 130/80", true],
    ["sec4a", "sec4a", "Huyết áp ổn định", false],
    ["sec4a", "sec4a", "Huyết áp ở nhà cao [BS xem lại]", false],
    ["sec2a", "sec2a", "- 1/2 viên mỗi sáng [Nguồn: viết tay]", true],
    ["sec2a", "sec2a", "Đề nghị nghỉ ngơi", true],
  ];
  for (const [key, bucket, line, needsDash] of cases) {
    test(`ô ${key}: "${line}"`, () => {
      const parsed = wordParse(edit(start(BASE).draft, key, `Dòng trước\n${line}\nDòng sau`));
      const text = line.replace(/^- /, "");
      const kept = parsed[bucket].filter((l) => !l.startsWith("[BS")); // 4(f) chờ điền nằm chung với 4(g)
      assert.deepEqual(kept.slice(0, 3), ["Dòng trước", needsDash ? `– ${text}` : text, "Dòng sau"]);
    });
  }

  test("nháp của mọi ca mẫu xuất ra không đổi dữ liệu các bảng và số đo", () => {
    for (const item of SAMPLE_CASES) {
      const { speech, handwriting, doctorNote, labs } = item.sampleSources;
      const { draft } = composeLocalDraft({ caseRecord: item, speechText: speech, handwritingText: handwriting, doctorNote, labItems: labs });
      const before = parseDraftForVietYTemplate(draft.split("\n"));
      const after = wordParse(draft);
      for (const key of ["sec1", "metrics", "sec4a", "sec4b", "sec4c", "tempRows", "piRows", "sec5", "sec6", "uncertainItems"]) {
        assert.deepEqual(after[key], before[key], `${item.id} ${key}`);
      }
    }
  });

  const MEASURED = compose({ handwritingText: "Áp huyết 120/80\nTrán: 36,7\nLòng bàn tay: 36,2\nLòng bàn chân: 35,8\nPI Phổi T: 4,2 | P: 5,1\nMạch: huyền sác" }).draft;
  const TABLES = ["sec4a", "tempRows", "piRows", "sec5", "sec6", "metrics"];
  const assertSameTables = (draft) => {
    const before = parseDraftForVietYTemplate(draft.split("\n"));
    const after = wordParse(draft);
    assert.ok(before.tempRows.some((row) => !row.isEmpty), "dữ liệu thử phải có số đo nhiệt");
    for (const key of TABLES) assert.deepEqual(after[key], before[key], key);
  };

  test("bác sĩ đổi tên tiêu đề mục thì bảng số đo trong Word không đổi", () => {
    for (const [re, title] of [[/^4\/.*$/m, "4/ BỘ TỨ CHUẨN"], [/^5\/.*$/m, "5/ MẠCH LÝ"], [/^6\/.*$/m, "6/ ĐIỀU TRỊ"]]) {
      const draft = MEASURED.replace(re, title);
      assert.notEqual(draft, MEASURED);
      assertSameTables(draft);
    }
  });

  test("nháp bác sĩ tự soạn với tiêu đề khác mẫu vẫn giữ đủ bảng", () => {
    assertSameTables([
      "1/ Thông tin cá nhân", "Cân nặng: 60 kg", "2/ Bệnh sử", "Ho 3 ngày", "3/ Xét nghiệm", "Chưa có", "4/ Bộ tứ chuẩn", "(a) Áp huyết", "Trái 120/80",
      "(d) Nhiệt lưu", "Trán: 36,7", "Lòng bàn tay: 36,2", "(e) Bảng PI", "Phổi: PI(T): 4,2 | PI(P): 5,1", "5/ Mạch lý", "huyền sác", "6/ Điều trị", "Nghỉ ngơi",
    ].join("\n"));
  });

  test("dòng ghi chú trong 4(d) không che số đo nhiệt", () => {
    for (const note of ["Nhiệt lưu trán hơi ấm", "Bảng nhiệt đo lại, bàn tay lạnh"]) {
      assertSameTables(edit(MEASURED, "sec4d", `${note}\n${blocks(MEASURED).sec4d}`));
    }
  });

  test("gõ thêm dòng (d), (e)... ở ô khác: chữ ở nguyên ô, bảng nhiệt và PI không đổi", () => {
    const before = blocks(MEASURED);
    for (const key of ["sec2a", "sec4a", "sec4b", "sec4c", "sec4d", "sec4fg"]) {
      for (const line of ["(b) ghi thêm", "(d) xem", "(e) đo lại", "(g) hỏi thêm"]) {
        const text = `${before[key]}\n${line}`;
        const draft = edit(MEASURED, key, text);
        assert.deepEqual(blocks(draft), { ...before, [key]: text }, `${key} ${line}`);
        const after = wordParse(draft);
        const expected = parseDraftForVietYTemplate(MEASURED.split("\n"));
        for (const table of ["tempRows", "piRows", "sec5"]) assert.deepEqual(after[table], expected[table], `${key} ${line} ${table}`);
      }
    }
  });

  test("đổi tên mục 4 và có dòng 4/... phía trước vẫn không mất số đo", () => {
    for (const line of ["4/12 bắt đầu sốt", "4/ mất ngủ"]) {
      const draft = edit(MEASURED, "sec2a", line).replace(/^4\/ TỔNG HỢP.*$/m, "4/ BỘ TỨ CHUẨN");
      const after = wordParse(draft);
      assert.equal(after.tempRows[0].tempRaw, "36,7°C");
      assert.equal(after.piRows[0].piLeft, "4,2");
    }
  });
});
