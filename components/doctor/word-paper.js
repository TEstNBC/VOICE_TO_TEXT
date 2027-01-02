"use client";

// Tờ Word mẫu của phòng khám trên màn hình, dựng từ đúng file mẫu và sửa trực tiếp được.
// Chữ trên tờ và chữ trong file tải về cùng đi qua fillBadtTemplateXml nên không lệch nhau.

import { useMemo } from "react";
import { usePaperZoom } from "@/hooks/use-paper-zoom";
import { useWordTemplate } from "@/hooks/use-word-template";
import { getPaperHint } from "@/lib/word-preview/paper-hint";
import DraftOffer from "./draft-offer";
import PaperBlocks from "./word-paper-blocks";
import { PaperProvider, usePaperEditing } from "./word-paper-editing";
import { buildPaperModel } from "./word-paper-model";
import WordPaperToolbar from "./word-paper-toolbar";

const A4_WIDTH = 794;
const A4_HEIGHT = 1123;
const WATERMARK_PAGES = 30; // dư số trang; phần thừa bị cắt theo chiều cao tờ giấy
const PAPER_FONT = '"Times New Roman", Tinos, "Liberation Serif", serif';

// Hình mờ lặp lại ở giữa mỗi trang A4, nằm sau chữ
function Watermark({ watermark }) {
  if (!watermark?.src) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" style={{ opacity: watermark.opacity ?? 0.2 }}>
      {Array.from({ length: WATERMARK_PAGES }, (_, page) => (
        <div
          key={page}
          className="bg-center bg-no-repeat"
          style={{ height: A4_HEIGHT, backgroundImage: `url("${watermark.src}")`, backgroundSize: `${watermark.width}px ${watermark.height}px` }}
        />
      ))}
    </div>
  );
}

function PaperMessage({ children, role = "status" }) {
  return <div role={role} className="mx-auto max-w-md rounded-lg border border-line bg-paper p-4 text-center text-sm leading-relaxed text-ink">{children}</div>;
}

function Paper({ mergedDraft, currentCase, labItems, readOnly, onChangeMergedDraft, offers, onResolveOffer, onFillSample }) {
  const { status, template, error, retry } = useWordTemplate();
  const editing = usePaperEditing({ mergedDraft, readOnly, onChangeMergedDraft });
  const { activeId, blocks, open, close, writeBlock, paperDraft } = editing;
  const model = useMemo(
    () => buildPaperModel({ template, mergedDraft: paperDraft, currentCase, labItems }),
    [template, paperDraft, currentCase, labItems]
  );
  const page = model?.page;
  const zoomState = usePaperZoom(page?.width ?? A4_WIDTH);
  const { zoom, frameRef } = zoomState;

  const context = useMemo(
    () => ({ activeId, blocks, open, close, writeBlock, zoom, page, readOnly, offers, onResolveOffer }),
    [activeId, blocks, open, close, writeBlock, zoom, page, readOnly, offers, onResolveOffer]
  );
  // Giữ nguyên phần tử khi model không đổi để React bỏ qua cả tờ giấy trong lúc gõ
  const paperBody = useMemo(() => (model ? <PaperBlocks blocks={model.blocks} images={template.images} /> : null), [model, template]);

  const hasBlocks = Object.keys(blocks).length > 0;
  // Chỉ hướng dẫn bấm khung xanh khi có khung; ca trống và sửa được thì hiện nút điền mẫu
  const hint = getPaperHint({ readOnly, hasBlocks, hasDraft: Boolean(mergedDraft.trim()), canFillSample: Boolean(onFillSample) });
  const unplacedOffers = readOnly ? [] : Object.entries(offers).filter(([key]) => !model?.places.drafts.has(key));

  return (
    <div className="flex min-w-0 flex-col gap-2 lg:min-h-64 lg:flex-1">
      <WordPaperToolbar zoomState={zoomState} hint={hint.toolbarText} />
      {hint.showEmptyNote ? (
        <div className="rounded-lg border border-alert-line bg-alert-soft p-2.5 text-sm leading-relaxed text-alert-ink">
          <p>
            Chưa có nháp theo mẫu nên chưa sửa được trên tờ này. Nhập mục <strong>1, 2, 3 hoặc 4</strong>, nháp sẽ tự ghép vào đây.
          </p>
          {hint.showFillButton ? (
            <button
              type="button"
              id="word-paper-fill-sample"
              onClick={() => onFillSample()}
              className="mt-2 min-h-11 rounded-lg border border-line bg-paper px-3 py-2 font-semibold text-ink hover:border-brand"
            >
              Điền mẫu lời trao đổi
            </button>
          ) : null}
        </div>
      ) : null}
      {unplacedOffers.map(([key, offer]) => <DraftOffer key={key} blockKey={key} offer={offer} onResolve={onResolveOffer} />)}

      {/* Nháp vượt giới hạn bị cắt: báo rõ để bác sĩ không mất chữ mà không biết */}
      {model?.isTooLong ? (
        <p role="alert" className="rounded-lg border border-alert-line bg-alert-soft p-2.5 text-sm leading-relaxed text-alert-ink">
          Bản nháp dài hơn 12.000 ký tự. Phần cuối không hiện trên tờ này và không có trong file Word tải về. Hãy rút bớt chữ.
        </p>
      ) : null}

      {/* Khung cuộn riêng của tờ giấy: phóng to chỉ cuộn trong khung, trang web không tràn ngang */}
      <div
        ref={frameRef}
        id="word-paper-frame"
        role="region"
        aria-label="Tờ Word bệnh án"
        tabIndex={0}
        className="max-h-[85dvh] min-w-0 overflow-auto rounded-lg border border-line bg-frame p-2 [scrollbar-gutter:stable] sm:p-3 lg:max-h-none lg:min-h-0 lg:flex-1"
      >
        {status === "loading" ? <PaperMessage>Đang tải tờ mẫu Word…</PaperMessage> : null}
        {status === "error" || (status === "ready" && !model) ? (
          <PaperMessage role="alert">
            <p className="font-bold">Chưa mở được tờ mẫu Word</p>
            <p className="mt-1">{error || "Không dựng được tờ mẫu từ bản nháp này."} Bản nháp vẫn còn nguyên, bạn vẫn sửa được ở tab Văn bản.</p>
            {status === "error" ? (
              <button type="button" id="word-paper-retry" onClick={retry} className="mt-3 min-h-11 rounded-lg border border-brand bg-brand px-4 font-semibold text-paper">Thử lại</button>
            ) : null}
          </PaperMessage>
        ) : null}
        {model ? (
          <PaperProvider value={context}>
            <article
              id="word-paper"
              className="relative isolate mx-auto whitespace-pre-wrap break-words bg-sheet text-sheet-ink shadow-lg"
              style={{
                zoom, width: page.width, minHeight: A4_HEIGHT, fontFamily: PAPER_FONT, lineHeight: 1.15, tabSize: "48px",
                paddingTop: page.paddingTop, paddingRight: page.paddingRight, paddingBottom: page.paddingBottom, paddingLeft: page.paddingLeft,
              }}
            >
              <Watermark watermark={template.watermark} />
              {paperBody}
            </article>
          </PaperProvider>
        ) : null}
      </div>
    </div>
  );
}

const NO_OFFERS = {};
const NO_ITEMS = [];

// key theo mã ca: đổi ca thì đóng ô đang sửa và dựng lại, không lẫn dữ liệu hai ca
export default function WordPaper({ mergedDraft = "", currentCase = null, labItems = NO_ITEMS, readOnly = false, onChangeMergedDraft, offers = NO_OFFERS, onResolveOffer, onFillSample }) {
  return (
    <Paper
      key={currentCase?.id ?? ""}
      mergedDraft={mergedDraft}
      currentCase={currentCase}
      labItems={labItems}
      readOnly={readOnly}
      onChangeMergedDraft={onChangeMergedDraft}
      offers={offers}
      onResolveOffer={onResolveOffer}
      onFillSample={onFillSample}
    />
  );
}
