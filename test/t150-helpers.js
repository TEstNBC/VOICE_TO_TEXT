// T150: phần dùng chung cho hai tệp test (khung nháp CA-001 giả, hàm đếm dòng còn lại, bản logic như main).

import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../lib/merge/viet-y-editor-sync.js";

// Nạp bản thứ hai của lib với hàm nhận ý kê thêm ĐÚNG như main (soát NEW_ORDER_PATTERN thẳng, không nới dòng nào)
const MAIN_INTENT_SOURCE = `
import { NEW_ORDER_PATTERN } from "./pii-guard-patterns.js";
export const TANG_DISEASE_LINE_START_RE = /(?!)/;
export const hasStrictNewOrderIntent = (clause) => NEW_ORDER_PATTERN.test(String(clause ?? ""));
export const hasNewOrderIntent = hasStrictNewOrderIntent;
export const hasOnlyAllowedAccents = () => true;
`;
// module.registerHooks cần Node 22.15 trở lên: bản cũ hơn thì mainLogic = null, test so với main được bỏ qua
const { registerHooks } = await import("node:module");

async function loadMainLogic() {
  if (typeof registerHooks !== "function") return null;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context);
      const fromMain = context.parentURL?.endsWith("?main") && result.url.startsWith("file:") && !result.url.includes("?");
      return fromMain ? { ...result, url: `${result.url}?main` } : result;
    },
    load(url, context, nextLoad) {
      if (!url.endsWith("/new-order-intent.js?main")) return nextLoad(url, context);
      return { format: "module", source: MAIN_INTENT_SOURCE, shortCircuit: true };
    },
  });
  return {
    sanitize: (await import("../lib/claude-draft/draft-format.js?main")).sanitizeClaudeDraft,
    guard: (await import("../lib/merge/pii-and-rx-guard.js?main")).containsUnauthorisedDiagnosisOrRx,
  };
}
export const mainLogic = await loadMainLogic();
export const SKIP_NO_MAIN = mainLogic ? false : "Cần module.registerHooks (Node 22.15+) để so với main";
const CA001 = getCaseForUser({ id: "user_bacsi1_demo", role: "doctor" }, "CA-001").body.case;
const SKELETON = buildDraftSkeleton(CA001);
const bullet = (line) => `- ${line} [Nguồn: ghi chú]`;

// Trả mảng true/false: dòng nào còn trong ô (mặc định 4(g)) sau sanitizeClaudeDraft
export function kept(lines, key = "sec4fg", logic = { sanitize: sanitizeClaudeDraft }) {
  const draft = replaceEditableBlockInDraft(SKELETON, key, lines.map(bullet).join("\n"));
  const res = logic.sanitize({ banNhap: draft, caseRecord: CA001 });
  assert.equal(res.ok, true, res.error);
  const block = extractEditableBlocksFromDraft(res.text).blocks[key] || "";
  // So theo NFC vì bộ lọc chuẩn hóa văn bản
  return lines.map((line) => block.includes(`- ${line.normalize("NFC")} [`));
}

// Danh sách viết độc lập với regex trong code
export const DISEASES = [
  "huyet ap", "men gan", "duong huyet", "mo mau", "lipid mau", "cholesterol", "triglycerid",
  "acid uric", "axit uric", "nhan ap", "tieu cau", "bach cau", "men tim", "ap luc dong mach phoi",
];

