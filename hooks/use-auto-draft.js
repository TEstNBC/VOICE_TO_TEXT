"use client";

// Hook tự ghép 4 nguồn vào nháp mẫu Word ngay trong trình duyệt khi bác sĩ ngừng nhập; không gọi mạng, không gọi AI.
// Luật giữ chữ bác sĩ đã sửa nằm ở lib/auto-draft/draft-sync.js; hồ sơ đang khóa thì không chạy.

import { useCallback, useEffect, useRef } from "react";
import { composeLocalDraft } from "@/lib/auto-draft/compose-local-draft";
import { applyAiDraft, applyAutoDraft, isDraftStructureBroken, resolveOffer, restartDraft } from "@/lib/auto-draft/draft-sync";
import { planClaudeDraft } from "@/lib/claude-draft/accept-plan";
import { overlayMeasureBlocks } from "@/lib/measures/overlay";
import { composeVietYDraft } from "@/lib/merge/viet-y-draft-composer";

const IDLE_DELAY_MS = 600;
const PLAIN_EDITOR_ID = "merged-draft";
const MAX_WAIT_MS = 3000; // ghi âm liên tục vẫn cập nhật ít nhất mỗi 3 giây

export function useAutoDraft({ currentCase, currentDraft, isLocked, applySyncedDraft }) {
  const caseId = currentCase?.id ?? "";
  const { speechText, handwritingText, labItems, doctorNote, symptoms, mergedDraft, draftSync, measures } = currentDraft;
  const firstChangeAtRef = useRef(0);
  const aiSourcesRef = useRef(null);

  // Ghép ngay theo nguồn mới nhất; trả về nháp và trạng thái sau khi ghép
  const syncNow = useCallback(() => {
    firstChangeAtRef.current = 0;
    return applySyncedDraft(caseId, (latest) =>
      applyAutoDraft({ draft: latest.mergedDraft, sync: latest.draftSync, fresh: composeLocalDraft({ caseRecord: currentCase, ...latest }) })
    );
  }, [applySyncedDraft, caseId, currentCase]);

  // Đổi ca thì đếm lại thời gian chờ từ đầu
  useEffect(() => { firstChangeAtRef.current = 0; }, [caseId]);

  useEffect(() => {
    if (!caseId || isLocked) return undefined;
    const now = Date.now();
    if (!firstChangeAtRef.current) firstChangeAtRef.current = now;
    const maxLeft = Math.max(0, firstChangeAtRef.current + MAX_WAIT_MS - now);
    // Đang gõ ở ô Văn bản thuần thì hoãn để con trỏ không nhảy; rời ô sẽ ghép tiếp (onBlur gọi syncNow)
    const runWhenNotTyping = () => { if (document.activeElement?.id !== PLAIN_EDITOR_ID) syncNow(); };
    const timer = setTimeout(runWhenNotTyping, Math.min(IDLE_DELAY_MS, maxLeft));
    return () => clearTimeout(timer);
  }, [caseId, isLocked, speechText, handwritingText, labItems, doctorNote, symptoms, measures, syncNow]);

  // Ghi nhớ đúng các nguồn đã gửi đi gộp để khi có kết quả thì so sánh cho đúng
  const rememberAiSources = useCallback((sources) => { aiSourcesRef.current = sources; }, []);

  // Nhận kết quả gộp, rồi ghép tiếp phần nguồn đã đổi trong lúc chờ
  const handleAiMerged = useCallback((targetCaseId, aiDraft) => {
    applySyncedDraft(targetCaseId, (latest) => {
      const freshOf = (sources) => composeLocalDraft({ caseRecord: currentCase, ...sources });
      // Số đo không gửi cho AI nên đặt lại 4a, 4d, 4e từ bản có số đo trước khi nhận
      const keptAi = overlayMeasureBlocks(aiDraft, freshOf(latest).draft, latest.measures);
      const merged = applyAiDraft({ draft: latest.mergedDraft, sync: latest.draftSync, aiDraft: keptAi, fresh: freshOf(aiSourcesRef.current ?? latest) });
      return applyAutoDraft({ ...merged, fresh: freshOf(latest) });
    });
  }, [applySyncedDraft, currentCase]);

  // Ghép từng ô bản nháp từ Claude: điền ô trống, giữ nguyên mọi ô đã có chữ và đưa bản khác của Claude sang offers
  const acceptClaudeDraft = useCallback((targetCaseId, text, { allowReplace = false } = {}) => {
    // Chỉ ghép vào đúng ca đang mở để khung mẫu (mã ca, giới tính, tuổi) không lấy nhầm của ca khác
    if (!targetCaseId || currentCase?.id !== targetCaseId) return "locked";
    let result = "locked";
    const caseRecord = currentCase;
    const updated = applySyncedDraft(targetCaseId, (latest) => {
      const fresh = composeLocalDraft({ caseRecord, ...latest });
      const hasOffers = Object.keys(latest.draftSync?.offers ?? {}).length > 0;
      const current = (!latest.mergedDraft?.trim() || firstChangeAtRef.current) && !hasOffers
        ? applyAutoDraft({ draft: latest.mergedDraft, sync: latest.draftSync, fresh })
        : { draft: latest.mergedDraft, sync: latest.draftSync };
      const plan = planClaudeDraft({
        draft: current.draft,
        sync: current.sync,
        fresh,
        skeleton: composeVietYDraft({ caseRecord }),
        claudeText: text,
        allowReplace,
        measures: latest.measures,
      });
      result = plan.result;
      if (plan.result === "applied") {
        firstChangeAtRef.current = 0;
        return plan.next;
      }
      return { draft: latest.mergedDraft, sync: latest.draftSync };
    });
    return updated ? result : "locked";
  }, [applySyncedDraft, currentCase]);

  const handleResolveOffer = useCallback((key, accept) => {
    applySyncedDraft(caseId, (latest) => resolveOffer({ draft: latest.mergedDraft, sync: latest.draftSync, key, accept }));
  }, [applySyncedDraft, caseId]);

  // Bỏ phần đã sửa và ghép lại từ nguồn. Câu hỏi xác nhận nằm ở DoctorWorkspace (hộp ngay trên trang),
  // hàm này chỉ được gọi sau khi bác sĩ đã bấm "Tiếp tục"
  const handleRestart = useCallback(() => {
    applySyncedDraft(caseId, (latest) => restartDraft(composeLocalDraft({ caseRecord: currentCase, ...latest }).draft));
  }, [applySyncedDraft, caseId, currentCase]);

  return {
    offers: draftSync?.offers ?? {},
    isPaused: isDraftStructureBroken(mergedDraft),
    syncNow, rememberAiSources, handleAiMerged, acceptClaudeDraft, handleResolveOffer, handleRestart,
  };
}
