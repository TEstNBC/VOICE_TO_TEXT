// Ghi chữ của một khung xanh trên tờ Word về nháp mà không làm vỡ các mục khác.

import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "../merge/viet-y-editor-sync.js";

// Ghi chữ của một khung vào nháp. Trả về nháp mới và chữ mà nháp thật sự giữ cho khung đó.
// Dòng gõ trùng tiêu đề mẫu (ví dụ "(c) Bảng Stick") sẽ cắt khung làm đôi và nhân bản chữ ở lần gõ sau,
// nên thêm dấu "–" đầu dòng đó để nó vẫn là nội dung.
export function writeDraftBlock(draft, key, text) {
  const lines = String(text ?? "").replace(/\r\n/g, "\n").split("\n");
  for (let attempt = 0; ; attempt += 1) {
    const content = lines.join("\n");
    const nextDraft = replaceEditableBlockInDraft(draft, key, content);
    const stored = extractEditableBlocksFromDraft(nextDraft).blocks[key] ?? "";
    // Dòng trống ngay trước tiêu đề bị bộ tách coi là dấu ngăn mục, nên bỏ qua dòng trống để tới đúng dòng gây cắt
    const from = stored === "" && lines[0] !== "" ? 0 : stored.split("\n").length;
    const cutAt = lines.findIndex((line, i) => i >= from && line.trim());
    if (stored === content || cutAt < 0 || attempt >= lines.length) return { nextDraft, stored };
    lines[cutAt] = `– ${lines[cutAt].trimStart()}`;
  }
}
