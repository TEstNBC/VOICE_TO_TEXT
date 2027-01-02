"use client";

// Trạng thái sửa trên tờ Word: ô nào đang mở, khi nào vẽ lại tờ giấy, ghi chữ lên nháp ngay khi gõ.

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { extractEditableBlocksFromDraft } from "@/lib/merge/viet-y-editor-sync";
import { startCellTyping, typeCell } from "@/lib/word-preview/cell-typing";
import { readMeasureCell } from "@/lib/word-preview/measure-cells";
import { writeDraftBlock } from "@/lib/word-preview/write-draft-block";

const REPAINT_DELAY_MS = 400; // đang gõ thì đợi ngừng tay mới dựng lại cả tờ giấy
// Khung 4(f) đổi chỗ trên tờ giấy khi từ trống thành có chữ; dời ô đang gõ sẽ mất focus và chữ của bộ gõ đang ghép,
// nên chỉ dựng lại sau khi đóng ô này
const MOVING_KEY = "sec4f";

const PaperContext = createContext(null);
export const PaperProvider = PaperContext.Provider;
export const usePaper = () => useContext(PaperContext);

// activeId là khóa khung nháp hoặc paraId của ô số đo đang mở
export function usePaperEditing({ mergedDraft, readOnly, onChangeMergedDraft }) {
  const [openedId, setOpenedId] = useState(null);
  const [settledDraft, setSettledDraft] = useState(mergedDraft);
  // Giữ bản nháp lúc mở ô để mỗi phím ghi đè từ nháp gốc, tránh chồng ý sau
  const cellSessionRef = useRef(null);

  // Hồ sơ vừa bị khóa thì đóng hẳn ô đang mở, mở khóa lại không tự bật lên
  if (readOnly && openedId) setOpenedId(null);
  const activeId = readOnly ? null : openedId;

  useEffect(() => {
    if (!activeId || activeId === MOVING_KEY) return undefined;
    const timer = setTimeout(() => startTransition(() => setSettledDraft(mergedDraft)), REPAINT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [activeId, mergedDraft]);

  const { blocks } = useMemo(() => extractEditableBlocksFromDraft(mergedDraft), [mergedDraft]);

  const open = useCallback((id) => {
    cellSessionRef.current = startCellTyping(mergedDraft);
    setSettledDraft(mergedDraft);
    setOpenedId(id);
  }, [mergedDraft]);

  // Chỉ đóng đúng ô vừa rời; ô khác có thể đã được mở trong cùng lần bấm
  const close = useCallback((id) => setOpenedId((current) => (current === id ? null : current)), []);

  const writeBlock = useCallback((key, text) => {
    const { nextDraft, stored } = writeDraftBlock(mergedDraft, key, text);
    if (nextDraft !== mergedDraft) onChangeMergedDraft?.(nextDraft);
    return stored;
  }, [mergedDraft, onChangeMergedDraft]);

  const writeCell = useCallback((cell, text) => {
    const { session, nextDraft } = typeCell(cellSessionRef.current, mergedDraft, cell, text);
    cellSessionRef.current = session;
    if (nextDraft !== mergedDraft) onChangeMergedDraft?.(nextDraft);
    return readMeasureCell(nextDraft, cell);
  }, [mergedDraft, onChangeMergedDraft]);

  return { activeId, blocks, mergedDraft, paperDraft: activeId ? settledDraft : mergedDraft, open, close, writeBlock, writeCell };
}

// Ô nhập hiện chữ bác sĩ vừa gõ (state cục bộ) chừng nào nháp còn giữ đúng lần ghi đó.
// Nếu nguồn tự ghép đổi chính ô này thì hiện chữ mới, để lần gõ sau không đè mất nó.
export function useLiveText(value, write) {
  const [typed, setTyped] = useState(null);
  const text = typed && typed.stored === value ? typed.text : value;
  const change = (nextText) => setTyped({ text: nextText, stored: write(nextText) });
  return [text, change];
}

// Rời ô thì đóng, nhưng đợi nhả chuột: đóng ngay sẽ làm trang co lại và cú bấm vào "Lưu nháp" bị trượt
export function useCloseOnBlur(onClose) {
  const isPressedRef = useRef(false);
  useEffect(() => {
    const press = () => { isPressedRef.current = true; };
    const release = () => { isPressedRef.current = false; };
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
    };
  }, []);

  return (event) => {
    const field = event.currentTarget;
    // Chuyển sang cửa sổ khác cũng gây blur nhưng ô vẫn đang được chọn: giữ nguyên
    if (document.activeElement === field) return;
    const finish = () => setTimeout(() => {
      if (field.isConnected && document.activeElement !== field) onClose();
    }, 80);
    if (!isPressedRef.current) return void finish();
    const controller = new AbortController();
    const onRelease = () => { controller.abort(); finish(); };
    window.addEventListener("pointerup", onRelease, { signal: controller.signal });
    window.addEventListener("pointercancel", onRelease, { signal: controller.signal });
  };
}

// Đóng ô bằng bàn phím rồi trả focus về nút mở. Bỏ qua phím của bộ gõ tiếng Việt đang ghép chữ
export function closeWithKeyboard(event, keys, onClose, openButtonId) {
  if (event.nativeEvent.isComposing || !keys.includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  onClose();
  setTimeout(() => document.getElementById(openButtonId)?.focus({ preventScroll: true }), 0);
}
