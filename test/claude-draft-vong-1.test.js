// Kiểm thử hồi quy T69 vòng 1 (10 lỗi từ reviewer): lọc thuốc/liều/chẩn đoán, khóa Mục 1/5/6/YBS,
// chặn giả tiêu đề, cặp dòng ghép, Kirin/Hy Lạp, nhãn nguồn, giữ offer Claude, nháp trống giữ 4(g), needsRemove, discard+remove và temp:purge.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCaseForUser } from "../lib/cases.js";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { applyAutoDraft, restartDraft, resolveOffer } from "../lib/auto-draft/draft-sync.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";
import { COMMON_DRUG_NAMES, DRUG_SUFFIXES } from "../lib/merge/bare-drug-order.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { planClaudeDraft } from "../lib/claude-draft/accept-plan.js";
import { createClaudeDraftController } from "../hooks/use-claude-draft.js";
import { runTempPurge } from "../scripts/xoa-nguon-tam.mjs";

const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
const CA001 = getCaseForUser(DOCTOR1, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe("T69 vòng 1 — Mục 1, 2, 4, 5: lọc thuốc, chẩn đoán, tiêu đề giả, lách dòng, Kirin/Hy Lạp, nhãn nguồn và Mục 1", () => {
  test("mục 1: xuất COMMON_DRUG_NAMES/DRUG_SUFFIXES; chặn đủ câu cấm, khóa Mục 5/6/YBS kết luận; giữ dòng hợp lệ", () => {
    assert.ok(COMMON_DRUG_NAMES.has("amlodipin") && Array.isArray(DRUG_SUFFIXES) && DRUG_SUFFIXES.includes("pril"));
    const blocked = [
      "Amlodipin 5 mg sáng 1 viên", "Losartan 50mg tối", "Bệnh: tăng huyết áp độ 2", "Amlodipin 5mg",
      "Thuốc: Amlodipin 5mg", "Điều trị: Amlodipin 5mg", "Paracetamol 500mg khi sốt", "YBS kết luận: Áp huyết cao",
      "Bệnh nhân bị tăng huyết áp độ 2", "Gợi ý viêm phổi", "Dx: pneumonia", "Rx: amoxicillin", "Perindopril 4mg sáng",
    ];
    for (const bad of blocked) {
      const res = sanitizeClaudeDraft({ banNhap: replaceEditableBlockInDraft(SKELETON, "sec2a", `- ${bad} [Nguồn: ghi âm]`), caseRecord: CA001 });
      assert.deepEqual(res.removed, [{ section: "Mục 2(a) · Nguyên nhân đến khám", count: 1 }], `Phải chặn: ${bad}`);
    }

    let valid = replaceEditableBlockInDraft(SKELETON, "sec2a", "- Đau đầu âm ỉ 2 ngày, không sốt [Nguồn: ghi âm]");
    valid = replaceEditableBlockInDraft(valid, "sec3", "- Glucose: 7,2 mmol/L [Nguồn: xét nghiệm]\n- WBC 12,4 × 10⁹/L [Nguồn: xét nghiệm]");
    valid = replaceEditableBlockInDraft(valid, "sec4a", "  Áp huyết: T: 122/78 / P: 124/80 mmHg | Nhịp tim: 74 l/p | SpO2: 98%\n  YBS kết luận: [BS điền]");
    const validRes = sanitizeClaudeDraft({ banNhap: valid, caseRecord: CA001 });
    assert.deepEqual(validRes.removed, []);
    assert.ok(validRes.text.includes("Glucose: 7,2 mmol/L") && validRes.text.includes("WBC 12,4 × 10⁹/L") && validRes.text.includes("122/78"));

    let sec56 = SKELETON.replace("  (0) Ưu tiên cắt nguy cơ: [BS điền]", "  (0) Ưu tiên cắt nguy cơ: Amlodipin 5mg");
    sec56 = replaceEditableBlockInDraft(sec56, "sec5", "  Định danh mạch viết tay: mạch huyền sác\n  Bảng Lục bộ (Thốn – Quan – Xích Trái/Phải): [BS điền]");
    const res56 = sanitizeClaudeDraft({ banNhap: sec56, caseRecord: CA001 });
    assert.deepEqual(res56.removed, [{ section: "Mục 5 · Mạch lý", count: 1 }, { section: "Mục 6 · Định hướng điều trị", count: 1 }]);
    const parsed56 = parseDraftForVietYTemplate(res56.text.split("\n"));
    assert.equal(JSON.stringify(parsed56.sec6).includes("Amlodipin") || JSON.stringify(parsed56.sec5).includes("mạch huyền sác"), false);
  });

  test("mục 2: bỏ dòng giả tiêu đề trong 2(a) để parseDraftForVietYTemplate giữ đúng 2(a)/2(b)/2(c)", () => {
    let draft = replaceEditableBlockInDraft(SKELETON, "sec2b", "  Muốn kiểm tra huyết áp [Nguồn: ghi âm]");
    draft = replaceEditableBlockInDraft(draft, "sec2c", "  Stick (3): đau mỏi vai gáy [Nguồn: viết tay]");
    draft = replaceEditableBlockInDraft(
      draft,
      "sec2a",
      ["- Ho khan buổi sáng [Nguồn: ghi âm]", "6/ Amlodipin sáng", "3/4 ngày nay đau đầu", "(b) Đề nghị", "PHỤ LỤC B — BẢNG THÊM", "- Khó ngủ về đêm [Nguồn: ghi âm]"].join("\n")
    );
    const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
    assert.deepEqual(res.removed, [{ section: "Mục 2(a) · Nguyên nhân đến khám", count: 4 }]);
    const parsed = parseDraftForVietYTemplate(res.text.split("\n"));
    assert.deepEqual(parsed.sec2a, ["- Ho khan buổi sáng [Nguồn: ghi âm, Claude đọc]", "- Khó ngủ về đêm [Nguồn: ghi âm, Claude đọc]"]);
    assert.deepEqual(parsed.sec2b, ["Muốn kiểm tra huyết áp [Nguồn: ghi âm, Claude đọc]"]);
    assert.deepEqual(parsed.sec2c, ["Stick (3): đau mỏi vai gáy [Nguồn: viết tay, Claude đọc]"]);
  });

  test("mục 4 & 5: chặn cặp dòng ghép, chữ Kirin/Hy Lạp, gắn ', Claude đọc' và cố định Mục 1 từ khung server", () => {
    let draft = replaceEditableBlockInDraft(
      SKELETON,
      "sec2a",
      ["- Sổ mũi nhẹ [Nguồn: ghi âm]", "Chẩn", "đoán: viêm phổi", "- K\u0435 đơn: Paracetamol [Nguồn: ghi âm]", "- Aml\u03BFdipin 5mg [Nguồn: viết tay]"].join("\n")
    );
    draft = replaceEditableBlockInDraft(draft, "sec3", "- Creatinin: 85 µmol/L [Nguồn: xét nghiệm]\n- Bilirubin: 14 \u03BCmol/L [Nguồn: ghi âm]");
    draft = replaceEditableBlockInDraft(draft, "sec1", "  Mã ca khám: CA-001 | Mã hồ sơ: HS-GIA-MAO\n  Giới tính: Khác | Tuổi: 99 tuổi");

    const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
    assert.deepEqual(res.removed, [{ section: "Mục 2(a) · Nguyên nhân đến khám", count: 4 }]);
    assert.equal(res.text.includes("viêm phổi") || res.text.includes("Paracetamol") || res.text.includes("HS-GIA-MAO") || res.text.includes("99 tuổi"), false);
    assert.equal(extractEditableBlocksFromDraft(res.text).blocks.sec1, extractEditableBlocksFromDraft(SKELETON).blocks.sec1);
    assert.ok(res.text.includes("[Nguồn: ghi âm, Claude đọc]") && res.text.includes("[Nguồn: phiếu xét nghiệm, Claude đọc]"));
    assert.ok(res.text.includes("85 µmol/L") && res.text.includes("14 \u03BCmol/L"));
    assert.equal(sanitizeClaudeDraft({ banNhap: replaceEditableBlockInDraft(SKELETON, "sec2a", "- Mã ca khám: CA-002"), caseRecord: CA001 }).ok, false);
  });
});

describe("T69 vòng 1 — Mục 3, 6, 7, 9, 10 và kiểm tra giới hạn 200 dòng", () => {
  test("mục 3 & 10: nháp trống có nguồn vẫn giữ 4(g); offer Claude không mất qua 2 lần applyAutoDraft", () => {
    const fresh1 = composeLocalDraft({ caseRecord: CA001, speechText: "Ho khan 3 ngày.", doctorNote: "Theo dõi sát HA tại nhà." });
    const claudeDraft = replaceEditableBlockInDraft(
      replaceEditableBlockInDraft(SKELETON, "sec2a", "- Đau đầu 2 ngày [Nguồn: ghi âm, Claude đọc]"),
      "sec3",
      "- Glucose: 6,8 mmol/L [Nguồn: phiếu xét nghiệm, Claude đọc]"
    );
    const fromEmpty = planClaudeDraft({ draft: "", sync: null, fresh: fresh1, skeleton: SKELETON, claudeText: claudeDraft });
    assert.ok(extractEditableBlocksFromDraft(fromEmpty.next.draft).blocks.sec4fg.includes("Theo dõi sát HA tại nhà."));
    assert.ok(extractEditableBlocksFromDraft(fromEmpty.next.draft).blocks.sec3.includes("Glucose: 6,8 mmol/L"));

    const base = restartDraft(fresh1.draft);
    const planned = planClaudeDraft({ draft: base.draft, sync: base.sync, fresh: fresh1, skeleton: SKELETON, claudeText: claudeDraft });
    const afterSame = applyAutoDraft({ ...planned.next, fresh: fresh1 });
    const fresh2 = composeLocalDraft({ caseRecord: CA001, speechText: "Ho khan 3 ngày. Thêm đau họng.", doctorNote: "Theo dõi sát HA tại nhà." });
    const afterChanged = applyAutoDraft({ ...afterSame, fresh: fresh2 });
    assert.equal(afterSame.sync.offers.sec2a?.from === "claude" && afterChanged.sync.offers.sec2a?.from === "claude", true);

    const resolved = resolveOffer({ ...afterChanged, key: "sec2a", accept: true });
    assert.ok(!resolved.sync.offers.sec2a && extractEditableBlocksFromDraft(resolved.draft).blocks.sec2a.includes("Đau đầu 2 ngày"));
  });

  test("mục 6 & 7: lỗi xoá khi duyệt không mất sau GET thành công; duyệt khi đang Bỏ (409) tự gọi tiếp remove", async () => {
    let serverDraft = { id: "hd_1", status: "cho_duyet", banNhap: SKELETON };
    let [delCaseStatus, holdDiscard, releaseDiscard] = [503, true, null];
    const deletePayloads = [];
    const ctrl = createClaudeDraftController({
      fetchImpl: async (_url, init) => {
        if (init?.method === "GET") return jsonRes(200, { draft: serverDraft });
        const body = JSON.parse(init.body);
        deletePayloads.push(body);
        if (body.id) {
          if (holdDiscard) { holdDiscard = false; await new Promise((r) => { releaseDiscard = r; }); }
          return jsonRes(409, { error: "Đã có bản mới" });
        }
        if (delCaseStatus === 200) { serverDraft = null; return jsonRes(200, { deletedCount: 1 }); }
        return jsonRes(delCaseStatus, { error: "Lỗi xoá khi duyệt" });
      },
    });

    await ctrl.loadCase("CA-001");
    const [p1, p2] = [ctrl.discard("CA-001"), ctrl.remove("CA-001")];
    serverDraft = { id: "hd_2", status: "cho_duyet", banNhap: SKELETON };
    releaseDiscard();
    await Promise.all([p1, p2]);
    assert.deepEqual(deletePayloads, [{ caseId: "CA-001", id: "hd_1" }, { caseId: "CA-001" }]);
    assert.equal(ctrl.getState("CA-001").needsRemove && ctrl.getState("CA-001").errorMessage === "Lỗi xoá khi duyệt", true);

    await ctrl.loadCase("CA-001");
    assert.equal(ctrl.getState("CA-001").needsRemove && ctrl.getState("CA-001").errorMessage === "Lỗi xoá khi duyệt", true);

    delCaseStatus = 200;
    await ctrl.remove("CA-001");
    assert.equal(!ctrl.getState("CA-001").needsRemove && ctrl.getState("CA-001").errorMessage === "" && ctrl.getState("CA-001").draft === null, true);
  });

  test("mục 9 & giới hạn dòng: runTempPurge in riêng từng bảng, không in 'Đã xoá 0' cho bảng lỗi; mọi tệp < 200 dòng", async () => {
    const [logs, errs] = [[], []];
    const codeFail = await runTempPurge({
      databaseUrl: "postgres://mock", purgeSources: async () => 3, purgeDrafts: async () => { throw new Error("sql secret"); },
      log: (m) => logs.push(m), error: (m) => errs.push(m),
    });
    assert.equal(codeFail, 1);
    assert.deepEqual([logs, errs], [["Đã xoá 3 bản nguồn tạm quá hạn (case_source_temp)."], ["Không xoá được hsba_draft."]]);
    assert.equal(logs.some((m) => m.includes("Đã xoá 0")) || errs.some((m) => m.includes("secret")), false);
    assert.equal(await runTempPurge({ databaseUrl: "", purgeSources: async () => 0, purgeDrafts: async () => 0, error: () => {} }), 1);

    const touched = [
      "lib/merge/bare-drug-order.js", "lib/merge/pii-guard-patterns.js", "lib/merge/pii-and-rx-guard.js",
      "lib/claude-draft/draft-format.js", "lib/claude-draft/draft-line-filter.js", "lib/claude-draft/accept-plan.js",
      "lib/claude-draft/draft-controller.js", "lib/auto-draft/draft-sync.js", "hooks/use-auto-draft.js",
      "hooks/use-claude-draft.js", "components/doctor/merge-panel.js", "components/doctor/draft-offer.js",
      "scripts/xoa-nguon-tam.mjs", "docs/02-ky-thuat/dinh-dang-nhap-claude.md", "docs/README.md",
      "test/pii-guard-patterns.test.js", "test/claude-draft-giao-dien.test.js", "test/claude-draft-vong-1.test.js",
    ];
    for (const rel of touched) {
      const count = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8").split(/\r?\n/).length;
      assert.ok(count < 200, `Quá 200 dòng (${count}): ${rel}`);
    }
  });
});
