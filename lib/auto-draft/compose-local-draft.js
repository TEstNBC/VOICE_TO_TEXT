// Ghép 4 nguồn thành nháp mẫu Việt Y ngay trong trình duyệt bằng code: không gọi mạng, không gọi AI.
// Dùng lại đúng hàm ghép của server để nháp tự ghép và nháp gộp có cùng cấu trúc.

import { attachComputedLabFlags } from "../labs/computed-flags.js";
import { buildDemoMergedBullets } from "../merge/bullet-sanitizer.js";
import { composeVietYDraft } from "../merge/viet-y-draft-composer.js";

const toText = (value) => (typeof value === "string" ? value : "");

// Trả về { draft, hasSources }; hasSources = false khi cả 4 nguồn đều trống
export function composeLocalDraft({ caseRecord, speechText, handwritingText, labItems, doctorNote } = {}) {
  const sources = { speechText: toText(speechText), handwritingText: toText(handwritingText), doctorNote: toText(doctorNote) };
  const computedLabs = attachComputedLabFlags(labItems).filter((item) => item.name && item.value);
  const bullets = buildDemoMergedBullets({ ...sources, computedLabs });
  return {
    draft: composeVietYDraft({ caseRecord, ...sources, bulletDraft: bullets.draft, computedLabs }),
    hasSources: bullets.bulletCount > 0,
  };
}
