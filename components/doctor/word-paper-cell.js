"use client";

// Ô số đo trong bảng Nhiệt lưu (4d) và PI (4e): bấm vào ô để sửa đúng một số ngay trên tờ Word.

import { useLayoutEffect, useRef } from "react";
import { readMeasureCell } from "@/lib/word-preview/measure-cells";
import { counterZoom } from "./word-paper-draft-box";
import { closeWithKeyboard, useCloseOnBlur, useLiveText, usePaper } from "./word-paper-editing";

// Coi "36.5" và "36,5" là một; dùng để biết số vừa gõ đã vào nháp chưa
const normalize = (value) => value.replace(/\s*°\s*C$/i, "").trim().replace(/\s+/g, " ").replace(/\./g, ",").toLowerCase();

function CellEditor({ paraId, cell, openButtonId }) {
  const { mergedDraft, zoom, writeCell, close } = usePaper();
  const fieldRef = useRef(null);
  const stored = readMeasureCell(mergedDraft, cell);
  const [text, setText] = useLiveText(stored, (next) => writeCell(cell, next));
  const closeThis = () => close(paraId);
  const handleBlur = useCloseOnBlur(closeThis);
  const isRejected = normalize(text) !== normalize(stored);

  useLayoutEffect(() => {
    fieldRef.current.focus();
    fieldRef.current.select();
  }, []);

  return (
    <div className="absolute left-1/2 top-1/2 z-20 w-24 -translate-x-1/2 -translate-y-1/2 font-sans" style={counterZoom(zoom)}>
      <input
        ref={fieldRef}
        id={`word-cell-${paraId}`}
        type="text"
        autoComplete="off"
        aria-label={cell.label}
        aria-invalid={isRejected}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={handleBlur}
        onKeyDown={(event) => closeWithKeyboard(event, ["Escape", "Enter"], closeThis, openButtonId)}
        className={`w-full rounded border-2 bg-paper px-1.5 py-1 text-center text-base text-ink shadow-lg focus:outline-none ${isRejected ? "border-danger" : "border-brand"}`}
      />
      {isRejected ? (
        <p role="status" className="absolute inset-x-0 top-full mt-0.5 rounded bg-alert-soft px-1 text-center text-xs text-alert-ink">
          {stored ? `Nháp chỉ ghi: ${stored}` : "Chưa ghi được giá trị này"}
        </p>
      ) : null}
    </div>
  );
}

// children là chữ của ô đã vẽ theo mẫu; vẫn giữ phía sau khi đang sửa để hàng bảng không đổi chiều cao
export default function PaperMeasureCell({ paraId, cell, style, children }) {
  const { activeId, blocks, readOnly, zoom, open } = usePaper();
  const canEdit = !readOnly && blocks[cell.blockKey] !== undefined;
  if (!canEdit) return <div style={style}>{children}</div>;

  const openButtonId = `word-open-${paraId}`;
  const valueId = `word-value-${paraId}`;
  const scale = Math.min(zoom, 1);
  function handleKeyDown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    open(paraId);
  }

  return (
    <div className="relative">
      <div
        id={openButtonId}
        role="button"
        tabIndex={0}
        aria-label={`Sửa ${cell.label}`}
        aria-describedby={valueId}
        onClick={() => open(paraId)}
        onKeyDown={handleKeyDown}
        // Màn cảm ứng: tờ thu nhỏ làm ô số đo rất hẹp; nới chiều cao tối thiểu 28px và bù vùng chạm ngang ~10px mỗi bên mà không làm giãn cột
        style={{
          "--cell-touch": `${Math.round(28 / scale)}px`,
          "--cell-touch-x": `${Math.round(10 / scale)}px`,
        }}
        className="relative min-h-6 cursor-text outline-1 outline-dashed outline-brand hover:bg-brand-soft hover:outline-2 [@media(pointer:coarse)]:min-h-[var(--cell-touch)]"
      >
        {/* Vùng chạm ngang ẩn: chỉ bật trên màn cảm ứng để tránh bấm nhầm ô bên cạnh, không đổi bố cục bảng */}
        <span
          aria-hidden="true"
          className="hidden [@media(pointer:coarse)]:block [@media(pointer:coarse)]:absolute [@media(pointer:coarse)]:inset-y-0 [@media(pointer:coarse)]:inset-x-[calc(-1*var(--cell-touch-x))]"
        />
        <div id={valueId} style={style}>{children}</div>
      </div>
      {activeId === paraId ? <CellEditor paraId={paraId} cell={cell} openButtonId={openButtonId} /> : null}
    </div>
  );
}
