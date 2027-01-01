// Ghép 4 nguồn thành nháp mẫu Việt Y ngay trong trình duyệt bằng code: không gọi mạng, không gọi AI.
// Dùng lại đúng hàm ghép của server để nháp tự ghép và nháp gộp có cùng cấu trúc.

import { attachComputedLabFlags } from "../labs/computed-flags.js";
import { buildDemoMergedBullets } from "../merge/bullet-sanitizer.js";
import { hasAnyMeasure } from "../measures/measures-state.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";
import { getKeptSymptoms } from "../symptoms/symptom-selection.js";

const toText = (value) => (typeof value === "string" ? value : "");

// Trả về { draft, hasSources }; khi đã lọc triệu chứng thì chỉ đưa các dòng giữ vào Mục 2(a), sinh hiệu vẫn đọc từ speechText gốc
export function composeLocalDraft({ caseRecord, speechText, handwritingText, labItems, doctorNote, symptoms, keptSymptoms, measures } = {}) {
  const sources = { speechText: toText(speechText), handwritingText: toText(handwritingText), doctorNote: toText(doctorNote) };
  const resolvedKept = keptSymptoms !== undefined ? keptSymptoms : getKeptSymptoms({ symptoms, speechText: sources.speechText });
  const computedLabs = attachComputedLabFlags(labItems).filter((item) => item.name && item.value);
  const bullets = buildDemoMergedBullets({ ...sources, computedLabs, keptSymptoms: resolvedKept });
  return {
    draft: composeVietYDraft({ caseRecord, ...sources, bulletDraft: bullets.draft, computedLabs, measures }),
    hasSources: bullets.bulletCount > 0 || hasAnyMeasure(measures) || (Array.isArray(resolvedKept) && Boolean(sources.speechText.trim())),
  };
}
