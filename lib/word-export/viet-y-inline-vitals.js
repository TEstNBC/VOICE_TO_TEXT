// Hàm tách trị số hai tay (Trái/Phải) cho huyết áp và nhịp tim (dùng bởi badt-vitals-parse.js).

import { isPlaceholderText } from "./viet-y-placeholder.js";

// Tách trị số hai tay (Trái/Phải) cho huyết áp hoặc nhịp tim; thiếu nhãn tay thì không tự đoán
export function parseArmPair(raw, valuePattern) {
  const cleaned = raw.replace(/\b(?:mm\s*\/?\s*Hg|l\/p|lần\/phút|nh\/ph|bpm)\b/gi, "").trim();
  // Cùng một tay có hơn 1 số thì không biết chọn số nào: trả null để cả câu xuống đoạn dưới
  const find = (sideRe) =>
    [...cleaned.matchAll(new RegExp(`(?<=^|[\\s/,;|])${sideRe}\\s*[:=]?\\s*(\\[[^\\]]+\\]|${valuePattern})`, "gi"))]
      .map((m) => m[1].trim())
      .filter((v) => !isPlaceholderText(v));
  const [left, right] = [find("(?:Trái|T)"), find("(?:Phải|P)")];
  if (left.length > 1 || right.length > 1) return null;
  const rest = cleaned
    .replace(new RegExp(`(?:^|[\\s/,;|])(?:Trái|Phải|T|P)\\s*[:=]?\\s*(?:\\[[^\\]]+\\]|${valuePattern})`, "gi"), " ")
    .replace(/\bvà\b/gi, " ").replace(/[\s/,;:|–—-]+/g, "").trim();
  return rest ? null : { left: left[0] ?? "", right: right[0] ?? "" };
}
