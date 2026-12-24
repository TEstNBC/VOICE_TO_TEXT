"use client";

// Khung xanh BẢN NHÁP trên tờ Word: bấm vào để sửa ngay tại chỗ, kèm lời nhắc "Nguồn đã đổi" của đúng ô đó.

import { useLayoutEffect, useRef } from "react";
import DraftOffer from "./draft-offer";
import { closeWithKeyboard, useCloseOnBlur, useLiveText, usePaper } from "./word-paper-editing";

const FIELD_CLASS = "[grid-area:1/1] w-full whitespace-pre-wrap break-words px-2 py-1.5 text-lg leading-relaxed";

// Phần nhập liệu phóng ngược lại khi tờ giấy bị thu nhỏ, để chữ trên màn hình thật không dưới 16px
export const counterZoom = (zoom) => ({ zoom: zoom < 1 ? 1 / zoom : 1 });

// Lời nhắc của một ô, đặt ngay cạnh khung hoặc bảng của ô đó
export function PaperOffer({ blockKey }) {
  const { offers, readOnly, zoom, onResolveOffer } = usePaper();
  if (readOnly || !offers[blockKey]) return null;
  return (
    <div className="clear-both py-1 font-sans" style={counterZoom(zoom)}>
      <DraftOffer blockKey={blockKey} offer={offers[blockKey]} onResolve={onResolveOffer} />
    </div>
  );
}

// Bảng số đo chỉ hiện lời nhắc khi ô đó không có khung nháp riêng, tránh hiện hai lần
export function TableOffer({ blockKey }) {
  return usePaper().places.drafts.has(blockKey) ? null : <PaperOffer blockKey={blockKey} />;
}

// Khung không có chữ in trên tờ Word: ô trống thật, hoặc ô 4d/4e mà số đo đã nằm trong bảng
function EmptyHint({ title, value = "", hiddenLines = [], canEdit }) {
  const action = value.trim() ? "Bấm để sửa toàn bộ chữ của mục này" : "Bấm để nhập";
  return (
    <div className="border-l-4 border-brand bg-brand-soft px-2 py-1 text-base text-muted">
      <p className="italic">{title}: {canEdit ? action : value.trim() ? "đang khóa" : "chưa có dữ liệu"}</p>
      {hiddenLines.length > 0 ? (
        <div className="mt-1 text-alert-ink">
          <p className="font-bold">Dòng không in ra, hoặc chỉ in một phần, trong file Word:</p>
          {hiddenLines.map((line, index) => <p key={index}>{line}</p>)}
        </div>
      ) : null}
    </div>
  );
}

function DraftEditor({ blockKey, title, openButtonId }) {
  const { blocks, zoom, writeBlock, close } = usePaper();
  const fieldRef = useRef(null);
  const [text, setText] = useLiveText(blocks[blockKey], (next) => writeBlock(blockKey, next));
  const closeThis = () => close(blockKey);
  const handleBlur = useCloseOnBlur(closeThis);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  return (
    <div className="my-1 border-l-4 border-brand bg-brand-soft p-2 text-ink" style={counterZoom(zoom)}>
      <label htmlFor={`word-block-${blockKey}`} className="mb-1 block text-sm font-bold text-brand-ink">
        {title} · đang sửa (Esc để đóng)
      </label>
      {/* Bản chữ ẩn nằm chung ô lưới với textarea nên khung tự giãn theo chữ, không cần đo bằng JavaScript */}
      <div className="grid">
        <div aria-hidden="true" className={`${FIELD_CLASS} invisible border border-transparent`}>{`${text}\n`}</div>
        <textarea
          ref={fieldRef}
          id={`word-block-${blockKey}`}
          value={text}
          rows={2}
          onChange={(event) => setText(event.target.value)}
          onBlur={handleBlur}
          onKeyDown={(event) => closeWithKeyboard(event, ["Escape"], closeThis, openButtonId)}
          className={`${FIELD_CLASS} resize-none overflow-hidden rounded border border-brand bg-paper focus:outline-none`}
        />
      </div>
    </div>
  );
}

// children là nội dung khung đã vẽ theo mẫu Word
export default function PaperDraftBox({ block, children }) {
  const { activeId, blocks, readOnly, zoom, open } = usePaper();
  const { key, isEmpty } = block;
  if (!key) return children;

  const title = block.title || "Bản nháp";
  const openButtonId = `word-open-${key}`;
  const canEdit = !readOnly && !block.viewOnly && blocks[key] !== undefined;
  if (canEdit && activeId === key) {
    return (
      <>
        <DraftEditor blockKey={key} title={title} openButtonId={openButtonId} />
        <PaperOffer blockKey={key} />
      </>
    );
  }

  // Bôi đen để chép chữ hoặc bấm liên kết thì không mở ô sửa
  function handleClick(event) {
    if (event.target.closest("a") || window.getSelection()?.toString()) return;
    open(key);
  }

  return (
    <>
      <div
        onClick={canEdit ? handleClick : undefined}
        className={`relative my-0.5 ${canEdit ? "cursor-text outline outline-1 outline-brand-soft-line hover:outline-2 hover:outline-brand" : ""}`}
      >
        {children}
        {isEmpty || block.hiddenLines?.length ? <EmptyHint title={title} value={blocks[key]} hiddenLines={block.hiddenLines} canEdit={canEdit} /> : null}
        {canEdit ? (
          <button
            type="button"
            id={openButtonId}
            aria-label={`Sửa ${title}`}
            style={counterZoom(zoom)}
            className="absolute right-0 top-0 rounded-bl bg-brand px-1.5 py-0.5 font-sans text-xs font-semibold text-paper"
          >
            Sửa
          </button>
        ) : null}
      </div>
      <PaperOffer blockKey={key} />
    </>
  );
}
