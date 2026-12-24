// Test T46: tự ghép nháp theo từng ô, không ghi đè chữ bác sĩ đã sửa. Chỉ dùng dữ liệu giả.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { applyAiDraft, applyAutoDraft, isDraftStructureBroken, resolveOffer, restartDraft } from "../lib/auto-draft/draft-sync.js";
import { mergeCaseRecord } from "../lib/merge/merge-service.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft as edit } from "../lib/merge/viet-y-editor-sync.js";
import { SAMPLE_CASES } from "../lib/sample-cases.js";

const caseRecord = SAMPLE_CASES[0];
const compose = (sources) => composeLocalDraft({ caseRecord, ...sources });
const blocks = (draft) => extractEditableBlocksFromDraft(draft).blocks;
const S1 = { speechText: "Bệnh nhân ho 3 ngày.", handwritingText: "Áp huyết 140/90" };
const S2 = { speechText: "Bệnh nhân ho 5 ngày.", handwritingText: "Áp huyết 120/80" };
const start = (sources = S1) => applyAutoDraft({ draft: "", sync: null, fresh: compose(sources) });
const withAi = (sources, text) => edit(compose(sources).draft, "sec2a", text);

describe("T46: ghép ở trình duyệt", () => {
  test("cho kết quả giống hệt server ở chế độ Demo, kể cả xét nghiệm", async () => {
    for (const item of SAMPLE_CASES) {
      const { speech, handwriting, doctorNote, labs } = item.sampleSources;
      const sources = { speechText: speech, handwritingText: handwriting, doctorNote, labItems: labs };
      const res = await mergeCaseRecord({ user: { id: item.doctorId, role: "doctor" }, body: { caseId: item.id, ...sources }, env: { DEMO_MODE: "true" } });
      assert.equal(res.status, 200);
      assert.equal(composeLocalDraft({ caseRecord: item, ...sources }).draft, res.body.draft);
    }
  });

  test("toàn bộ file kéo theo không dùng API server, mạng hay gói ngoài", () => {
    const seen = new Set();
    const walk = (file) => {
      if (seen.has(file)) return;
      seen.add(file);
      const code = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(code, /process\.|\bfetch\(|\bBuffer\b|require\(/, file);
      for (const [, target] of code.matchAll(/from\s+["']([^"']+)["']/g)) {
        assert.ok(target.startsWith("."), `${file} import ${target}`);
        walk(path.resolve(path.dirname(file), target));
      }
    };
    walk(path.resolve("lib/auto-draft/compose-local-draft.js"));
    walk(path.resolve("lib/auto-draft/draft-sync.js"));
  });
});

describe("T46: nguồn đổi", () => {
  test("nháp trống và chưa có nguồn thì vẫn trống", () => {
    assert.deepEqual(start({}), { draft: "", sync: null });
    assert.deepEqual(applyAutoDraft({ ...start(), fresh: compose({}) }), { draft: "", sync: null });
  });

  test("chưa sửa gì thì nháp luôn bằng bản ghép mới nhất", () => {
    const fresh = compose(S2);
    const next = applyAutoDraft({ ...start(), fresh });
    assert.equal(next.draft, fresh.draft);
    assert.deepEqual(next.sync.offers, {});
  });

  test("ô bác sĩ đã sửa được giữ và có bản mới để chọn; ô khác vẫn cập nhật", () => {
    const first = start();
    const next = applyAutoDraft({ draft: edit(first.draft, "sec4a", "BS sửa 135/85"), sync: first.sync, fresh: compose(S2) });
    assert.equal(blocks(next.draft).sec4a, "BS sửa 135/85");
    assert.match(blocks(next.draft).sec2a, /ho 5 ngày/);
    assert.deepEqual(Object.keys(next.sync.offers), ["sec4a"]);
    assert.match(next.sync.offers.sec4a.text, /120\/80/);
  });

  test("Dùng bản mới: nhận chữ mới và lại được tự cập nhật; Giữ bản của tôi: không hỏi lại cho tới khi nguồn đổi tiếp", () => {
    const first = start();
    const conflict = applyAutoDraft({ draft: edit(first.draft, "sec4a", "BS sửa"), sync: first.sync, fresh: compose(S2) });

    const accepted = resolveOffer({ ...conflict, key: "sec4a", accept: true });
    assert.equal(accepted.draft, compose(S2).draft);
    assert.equal(applyAutoDraft({ ...accepted, fresh: compose(S1) }).draft, compose(S1).draft);

    const kept = resolveOffer({ ...conflict, key: "sec4a", accept: false });
    assert.equal(blocks(kept.draft).sec4a, "BS sửa");
    assert.deepEqual(applyAutoDraft({ ...kept, fresh: compose(S2) }), kept);
    assert.ok(applyAutoDraft({ ...kept, fresh: compose(S1) }).sync.offers.sec4a);
  });

  test("nguồn quay về như cũ thì bỏ lời nhắc", () => {
    const first = start();
    const conflict = applyAutoDraft({ draft: edit(first.draft, "sec4a", "BS sửa"), sync: first.sync, fresh: compose(S2) });
    assert.deepEqual(applyAutoDraft({ ...conflict, fresh: compose(S1) }).sync.offers, {});
  });

  test("bác sĩ xóa trắng một ô cũng là đã sửa", () => {
    const first = start();
    const next = applyAutoDraft({ draft: edit(first.draft, "sec4a", ""), sync: first.sync, fresh: compose(S2) });
    assert.equal(blocks(next.draft).sec4a, "");
  });

  test("mất tiêu đề mục thì dừng, không đổi chữ nào; ghép lại từ đầu thì chạy tiếp", () => {
    const first = start();
    const broken = first.draft.replace(/^5\/.*$/m, "");
    assert.equal(isDraftStructureBroken(broken), true);
    assert.equal(applyAutoDraft({ draft: broken, sync: first.sync, fresh: compose(S2) }).draft, broken);
    assert.equal(applyAutoDraft({ ...restartDraft(compose(S1).draft), fresh: compose(S2) }).draft, compose(S2).draft);
    assert.equal(applyAutoDraft({ draft: "BS tự gõ", sync: null, fresh: compose(S2) }).draft, "BS tự gõ");
  });
});

describe("T46: kết quả AI", () => {
  test("AI thay ô chưa sửa; ô bác sĩ đã sửa được giữ và có bản AI để chọn", () => {
    const first = start();
    const untouched = applyAiDraft({ ...first, aiDraft: withAi(S1, "- Tóm tắt AI"), fresh: compose(S1) });
    assert.equal(blocks(untouched.draft).sec2a, "- Tóm tắt AI");

    const edited = edit(first.draft, "sec2a", "BS viết");
    const kept = applyAiDraft({ draft: edited, sync: first.sync, aiDraft: withAi(S1, "- Tóm tắt AI"), fresh: compose(S1) });
    assert.equal(kept.draft, edited);
    assert.deepEqual(kept.sync.offers, { sec2a: { text: "- Tóm tắt AI", from: "ai" } });
  });

  test("chạy AI lần hai thay được chữ AI cũ; nguồn đổi thì không đè chữ AI", () => {
    const first = applyAiDraft({ ...start(), aiDraft: withAi(S1, "- AI 1"), fresh: compose(S1) });
    const changed = applyAutoDraft({ ...first, fresh: compose(S2) });
    assert.equal(blocks(changed.draft).sec2a, "- AI 1");
    assert.equal(changed.sync.offers.sec2a.from, "auto");
    assert.match(blocks(changed.draft).sec4a, /120\/80/);

    const second = applyAiDraft({ ...changed, aiDraft: withAi(S2, "- AI 2"), fresh: compose(S2) });
    assert.equal(blocks(second.draft).sec2a, "- AI 2");
    assert.deepEqual(second.sync.offers, {});
  });
});
