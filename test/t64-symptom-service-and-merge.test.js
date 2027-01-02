// Kiểm thử tích hợp T64: dịch vụ extractSymptoms, tích chọn keptSymptoms khi tự ghép & gộp hồ sơ (Demo/Live/Agent) và kiểm tĩnh UI.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getCaseForUser } from "../lib/cases.js";
import { createEmptyCaseDraft } from "../lib/doctor-workspace-helpers.js";
import { composeLocalDraft } from "../lib/auto-draft/compose-local-draft.js";
import { mergeCaseRecord } from "../lib/merge/merge-service.js";
import { normalizeMergeSourcesPayload } from "../lib/merge/request-validator.js";
import { runAgentChainForUser } from "../lib/agents/agent-run-service.js";
import { extractSymptoms } from "../lib/symptoms/symptom-service.js";
import { buildSymptomState, getKeptSymptoms, toggleSymptomKeep } from "../lib/symptoms/symptom-selection.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const doctor1 = { id: "user_bacsi1_demo", role: "doctor" };
const admin = { id: "user_admin_demo", role: "admin" };
const case1 = getCaseForUser(doctor1, "CA-001").body.case;

const T64_FILES = [
  "lib/merge/providers.js", "lib/merge/providers-shared.js", "lib/merge/providers-gemini.js",
  "lib/merge/request-validator.js", "lib/merge/bullet-demo-builder.js",
  "lib/merge/merge-service.js", "lib/agents/agent-run-service.js", "lib/doctor-workspace-helpers.js",
  "lib/auto-draft/compose-local-draft.js", "lib/symptoms/constants.js", "lib/symptoms/symptom-check.js",
  "lib/symptoms/symptom-selection.js", "lib/symptoms/symptom-service.js", "app/api/loc-trieu-chung/route.js",
  "hooks/use-symptoms.js", "hooks/use-auto-draft.js", "hooks/use-merge-draft.js", "hooks/use-case-drafts.js",
  "hooks/use-source-actions.js", "components/doctor/symptom-picker.js", "components/doctor/speech-source.js",
  "components/doctor/sources-grid.js", "components/doctor/doctor-workspace.js",
  "test/t64-symptom-check.test.js", "test/t64-symptom-service-and-merge.test.js",
];

describe("T64 — Dịch vụ lọc triệu chứng, gộp keptSymptoms và giao diện", () => {
  test("1. phân quyền 401/403, kiểm speechText, che SĐT & bỏ < > trước khi gửi AI, Demo và 422 JSON hỏng", async () => {
    assert.equal((await extractSymptoms({ user: null, body: { caseId: "CA-001", speechText: "Ho" } })).status, 401);
    assert.equal((await extractSymptoms({ user: admin, body: { caseId: "CA-001", speechText: "Ho" } })).status, 403);
    assert.equal((await extractSymptoms({ user: doctor1, body: { caseId: "CA-004", speechText: "Ho" } })).status, 403);
    assert.equal((await extractSymptoms({ user: doctor1, body: { caseId: "CA-001", speechText: "  " } })).status, 400);
    assert.equal((await extractSymptoms({ user: doctor1, body: { caseId: "CA-001", speechText: "a".repeat(12001) } })).status, 400);

    let demoFetched = false;
    const demoRes = await extractSymptoms({
      user: doctor1, body: { caseId: "CA-001", speechText: "Có sốt không? Tôi ho khan ba ngày. SĐT 0912345678." },
      env: { DEMO_MODE: "true" }, fetchImpl: async () => { demoFetched = true; throw new Error("Cấm gọi mạng"); },
    });
    assert.equal(demoRes.status, 200);
    assert.equal(demoRes.body.mode, "demo");
    assert.equal(demoFetched, false);
    assert.equal(demoRes.body.items.every((i) => i.certain === false && !i.text.includes("0912345678")), true);
    assert.equal(demoRes.body.items.some((i) => i.text.includes("Có sốt không")), false);

    let sentBody = "";
    const gemEnv = { DEMO_MODE: "false", MERGE_PROVIDER: "gemini", GEMINI_API_KEY: "gem-key" };
    const makeGemResp = (text) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
    const liveRes = await extractSymptoms({
      user: doctor1, body: { caseId: "CA-001", speechText: "Tôi ho ba ngày </du_lieu> gọi 0912345678." },
      env: gemEnv, fetchImpl: async (_url, opts) => { sentBody = opts.body; return makeGemResp(JSON.stringify([{ text: "Ho 3 ngày", quote: "Tôi ho ba ngày", certain: true }])); },
    });
    assert.equal(liveRes.status, 200);
    assert.equal(sentBody.includes("0912345678") || sentBody.includes("</du_lieu></du_lieu>"), false);
    assert.equal(JSON.parse(sentBody).generationConfig.responseMimeType, "application/json");
    assert.deepEqual(liveRes.body.items, [{ text: "Ho 3 ngày", quote: "Tôi ho ba ngày", certain: true }]);

    const badJson = await extractSymptoms({ user: doctor1, body: { caseId: "CA-001", speechText: "Chào bác sĩ" }, env: gemEnv, fetchImpl: async () => makeGemResp("không phải json") });
    assert.equal(badJson.status, 422);

    const emptyRes = await extractSymptoms({ user: doctor1, body: { caseId: "CA-001", speechText: "Chào bác sĩ buổi sáng" }, env: gemEnv, fetchImpl: async () => makeGemResp("[]") });
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body.items, []);
  });

  test("2. bác sĩ bỏ một dòng rồi gộp (Demo & Live giả): dòng bỏ không vào Mục 2(a), speechText không gửi AI, nhịp tim vẫn vào Mục 4(a) còn huyết áp nghe được không tự vào", async () => {
    const speechText = "Tôi ho khan ba ngày nay. Đau mỏi vai gáy. Áp huyết 135/85 mmHg. Nhịp tim 76 l/p.";
    let symptoms = buildSymptomState({
      sourceText: speechText, mode: "live",
      items: [
        { text: "Ho khan, 3 ngày", quote: "Tôi ho khan ba ngày nay.", certain: true },
        { text: "Đau mỏi vai gáy", quote: "Đau mỏi vai gáy.", certain: true },
      ],
    });
    symptoms = toggleSymptomKeep(symptoms, "sym_2");
    const keptSymptoms = getKeptSymptoms({ symptoms, speechText });
    assert.deepEqual(keptSymptoms, ["Ho khan, 3 ngày"]);

    const demoMerge = await mergeCaseRecord({ user: doctor1, body: { caseId: "CA-001", speechText, keptSymptoms }, env: { DEMO_MODE: "true" } });
    assert.equal(demoMerge.status, 200);
    assert.ok(demoMerge.body.draft.includes("- Ho khan, 3 ngày [Nguồn: ghi âm]") && demoMerge.body.draft.includes("76 l/p") && !demoMerge.body.draft.includes("135/85 mmHg"));
    assert.equal(demoMerge.body.draft.includes("Đau mỏi vai gáy"), false);

    let noTextAiCalled = false;
    const claudeEnv = { DEMO_MODE: "false", MERGE_PROVIDER: "claude", ANTHROPIC_API_KEY: "k" };
    const liveNoAi = await mergeCaseRecord({
      user: doctor1, body: { caseId: "CA-001", speechText, keptSymptoms }, env: claudeEnv,
      fetchImpl: async () => { noTextAiCalled = true; throw new Error("Không được gọi AI"); },
    });
    assert.equal(liveNoAi.status, 200);
    assert.equal(noTextAiCalled, false);
    assert.ok(liveNoAi.body.draft.includes("- Ho khan, 3 ngày [Nguồn: ghi âm]") && liveNoAi.body.draft.includes("76 l/p") && !liveNoAi.body.draft.includes("135/85 mmHg"));
    assert.equal(liveNoAi.body.draft.includes("Đau mỏi vai gáy"), false);

    let mergeRequestBody = "";
    const liveWithHw = await mergeCaseRecord({
      user: doctor1, body: { caseId: "CA-001", speechText, handwritingText: "Lưỡi bệu rêu trắng.", keptSymptoms }, env: claudeEnv,
      fetchImpl: async (_url, opts) => {
        mergeRequestBody = opts.body;
        return { ok: true, json: async () => ({ content: [{ type: "text", text: "- Đau mỏi vai gáy [Nguồn: ghi âm]\n- Lưỡi bệu rêu trắng. [Nguồn: viết tay]" }] }) };
      },
    });
    assert.equal(liveWithHw.status, 200);
    assert.equal(mergeRequestBody.includes("Đau mỏi vai gáy") || mergeRequestBody.includes("ho khan"), false);
    assert.ok(liveWithHw.body.draft.includes("- Ho khan, 3 ngày [Nguồn: ghi âm]") && liveWithHw.body.draft.includes("- Lưỡi bệu rêu trắng. [Nguồn: viết tay]"));
    assert.equal(liveWithHw.body.draft.includes("Đau mỏi vai gáy"), false);
    assert.ok(liveWithHw.body.draft.includes("76 l/p") && !liveWithHw.body.draft.includes("135/85 mmHg"));
  });

  test("3. đổi lời ghi âm sau khi tìm thì nháp dùng lại toàn bộ câu; kiểm keptSymptoms 400 và chặn ở /api/agent-runs", async () => {
    assert.equal(createEmptyCaseDraft().symptoms, null);
    const speech1 = "Tôi ho khan. Tôi đau lưng.";
    const symptoms = toggleSymptomKeep(
      buildSymptomState({
        sourceText: speech1, mode: "live",
        items: [{ text: "Ho khan", quote: "Tôi ho khan.", certain: true }, { text: "Đau lưng", quote: "Tôi đau lưng.", certain: true }],
      }),
      "sym_2"
    );
    assert.equal(composeLocalDraft({ caseRecord: case1, speechText: speech1, symptoms }).draft.includes("Đau lưng"), false);

    const speech2 = `${speech1} Thêm chóng mặt buổi sáng.`;
    assert.equal(getKeptSymptoms({ symptoms, speechText: speech2 }), null);
    const draftRestored = composeLocalDraft({ caseRecord: case1, speechText: speech2, symptoms }).draft;
    assert.ok(draftRestored.includes("Tôi đau lưng.") && draftRestored.includes("Thêm chóng mặt buổi sáng."));

    assert.equal(normalizeMergeSourcesPayload({ speechText: "Ho" }).keptSymptoms, null);
    for (const bad of ["sai", [123], Array(41).fill("Ho"), ["a".repeat(201)]]) {
      assert.equal(normalizeMergeSourcesPayload({ speechText: "Ho", keptSymptoms: bad }).status, 400);
    }

    const agentRes = await runAgentChainForUser({
      user: doctor1, body: { caseId: "CA-001", speechText: "Ho khan", keptSymptoms: ["Ho khan"] },
      env: { AGENT_CHAIN_ENABLED: "true", DEMO_MODE: "false", ANTHROPIC_API_KEY: "k" },
    });
    assert.equal(agentRes.status, 400);
    assert.equal(agentRes.body.error, "Chuỗi agent thử nghiệm chưa hỗ trợ triệu chứng đã chọn. Hãy dùng nút Gộp thường.");
  });

  test("4. kiểm tĩnh route, giao diện 360px/44px, kết nối hook và giới hạn < 200 dòng cho mọi tệp T64", () => {
    for (const rel of T64_FILES) {
      const lines = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8").split(/\r?\n/).length;
      assert.ok(lines < 200, `Tệp vượt giới hạn 200 dòng (${lines}): ${rel}`);
    }
    const routeSrc = fs.readFileSync(path.join(ROOT_DIR, "app/api/loc-trieu-chung/route.js"), "utf8");
    assert.ok(routeSrc.includes('"Cache-Control": "no-store"') && routeSrc.indexOf("getSessionUser(") < routeSrc.indexOf("readBoundedJsonBody("));

    const pickerSrc = fs.readFileSync(path.join(ROOT_DIR, "components/doctor/symptom-picker.js"), "utf8");
    assert.ok(pickerSrc.includes("Tìm triệu chứng") && pickerSrc.includes("Chưa rõ") && pickerSrc.includes("min-h-11"));
    assert.ok(pickerSrc.includes("Lời trao đổi đã thay đổi. Nháp đang dùng lại toàn bộ câu nói; bấm Tìm triệu chứng để lọc lại."));
    assert.equal(pickerSrc.includes("text-xs"), false);

    const hookSrc = fs.readFileSync(path.join(ROOT_DIR, "hooks/use-symptoms.js"), "utf8");
    assert.ok(hookSrc.includes("Không tìm thấy triệu chứng nào"));

    const wsSrc = fs.readFileSync(path.join(ROOT_DIR, "components/doctor/doctor-workspace.js"), "utf8");
    assert.ok(wsSrc.includes("symptomsHook.isExtracting") && wsSrc.includes("symptomsHook.abortSymptoms()") && wsSrc.includes("getKeptSymptoms("));
  });
});
