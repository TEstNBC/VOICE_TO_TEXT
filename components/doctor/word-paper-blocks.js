"use client";

// Vẽ các khối của tờ Word (đoạn, bảng, ảnh, khung chữ) từ model bằng React, không dùng HTML thô.
// Mỗi khối được memo: gõ chữ chỉ vẽ lại ô đang sửa, không vẽ lại cả tờ giấy.

import { memo } from "react";
import { MEASURE_CELLS } from "@/lib/word-preview/edit-regions";
import PaperMeasureCell from "./word-paper-cell";
import PaperDraftBox, { TableOffer } from "./word-paper-draft-box";
import { measureKeysOfTable } from "./word-paper-model";

const SAFE_LINK_RE = /^(?:https?:|mailto:|tel:)/i;
const isFloating = (inline) => Boolean(inline.anchor);
// Ảnh, khung chữ có neo nằm tuyệt đối theo đoạn chứa nó
const placeOf = ({ anchor }) => (anchor ? { position: "absolute", left: anchor.left, top: anchor.top } : { display: "inline-block", verticalAlign: "bottom" });

function PaperInline({ inline, images }) {
  if (inline.type === "br") return <br />;
  if (inline.type === "tab") return inline.width ? <span className="inline-block" style={{ width: inline.width }} /> : <span className="whitespace-pre">{"\t"}</span>;
  if (inline.type === "image") {
    const src = images?.[inline.relId];
    if (!src) return null;
    return (
      // eslint-disable-next-line @next/next/no-img-element -- ảnh data URL lấy từ file mẫu, next/image không tối ưu được
      <img src={src} alt="" className="max-w-none" style={{ ...inline.style, ...placeOf(inline), width: inline.width, height: inline.height }} />
    );
  }
  if (inline.type === "textbox") {
    return (
      <div style={{ ...inline.style, ...placeOf(inline), width: inline.width, minHeight: inline.height }}>
        <PaperBlocks blocks={inline.blocks} images={images} />
      </div>
    );
  }
  if (inline.href && SAFE_LINK_RE.test(inline.href)) {
    return <a href={inline.href} target="_blank" rel="noopener noreferrer" style={inline.style}>{inline.text}</a>;
  }
  return <span style={inline.style}>{inline.text}</span>;
}

// Dùng div thay cho p vì đoạn Word có thể chứa khung chữ, mà p không được chứa div
function PaperParagraph({ block, images }) {
  const inlines = block.inlines ?? [];
  // Đoạn trống trong Word vẫn cao một dòng
  const isBlankLine = inlines.every((inline) => isFloating(inline) || (inline.type === "text" && !inline.text));
  const content = (
    <>
      {inlines.map((inline, index) => <PaperInline key={index} inline={inline} images={images} />)}
      {isBlankLine ? <br /> : null}
    </>
  );
  const style = { position: "relative", ...block.style };
  const cell = MEASURE_CELLS[block.paraId];
  if (cell) return <PaperMeasureCell paraId={block.paraId} cell={cell} style={style}>{content}</PaperMeasureCell>;
  return <div style={style}>{content}</div>;
}

function PaperTable({ block, images }) {
  const width = block.columns.reduce((sum, column) => sum + column, 0) || undefined;
  return (
    <>
      <table style={{ borderCollapse: "collapse", tableLayout: "fixed", width, ...block.style }}>
        <colgroup>{block.columns.map((column, index) => <col key={index} style={{ width: column }} />)}</colgroup>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex} style={{ height: row.height || undefined }}>
              {row.cells.map((cell, cellIndex) => (
                <td key={cellIndex} colSpan={cell.colSpan} rowSpan={cell.rowSpan} style={{ verticalAlign: "top", ...cell.style }}>
                  <PaperBlocks blocks={cell.blocks} images={images} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {measureKeysOfTable(block).map((key) => <TableOffer key={key} blockKey={key} />)}
    </>
  );
}

const PaperBlock = memo(function PaperBlock({ block, images }) {
  if (block.type === "table") return <PaperTable block={block} images={images} />;
  if (block.type === "draft") {
    return (
      <PaperDraftBox block={block}>
        <PaperBlocks blocks={block.blocks ?? []} images={images} />
      </PaperDraftBox>
    );
  }
  return <PaperParagraph block={block} images={images} />;
});

// Tên cố định của khối: theo khóa ô hoặc paraId của mẫu. Nhờ vậy khi nháp thêm bớt dòng,
// khung và bảng đang sửa vẫn là phần tử cũ nên không mất focus
function anchorOf(block) {
  if (block.type === "draft") return block.key ? `draft-${block.key}` : "draft";
  if (block.type === "p") return block.paraId ? `p-${block.paraId}` : "p";
  for (const { cells } of block.rows) {
    for (const cell of cells) {
      const paraId = cell.blocks.find((item) => item.paraId)?.paraId;
      if (paraId) return `table-${paraId}`;
    }
  }
  return "table";
}

function keyedBlocks(blocks) {
  const seen = new Map();
  return blocks.map((block) => {
    const anchor = anchorOf(block);
    const count = seen.get(anchor) ?? 0;
    seen.set(anchor, count + 1);
    return { block, key: `${anchor}-${count}` };
  });
}

export default function PaperBlocks({ blocks, images }) {
  return keyedBlocks(blocks).map(({ block, key }) => <PaperBlock key={key} block={block} images={images} />);
}
