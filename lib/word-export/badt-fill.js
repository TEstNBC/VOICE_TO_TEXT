// T131/T132: hàm thuần bơm dữ liệu bản nháp vào word/document.xml của form BADT mới.
// Chế độ "final" (mặc định) giữ nguyên từng ký tự T131; "draft" dùng cho màn hình xem trước với khung xanh draftBox.

import { listDraftLines } from "../merge/viet-y-editor-sync.js";
import { appendBeforeFinalSectPr, insertAfterPara, insertBeforePara } from "./ooxml-edit.js";
import { draftBox } from "./ooxml-xml.js";
import { closingBlock } from "./viet-y-appendix.js";
import { parseDraftForVietYTemplate } from "./viet-y-draft-parser.js";
import { fillBadtDraftMeta, fillBadtHistory } from "./badt-history.js";
import { fillBadtVitals } from "./badt-vitals.js";

// Điểm neo khung draftBox trên form BADT mới: [paraId, vị trí, [[khóa ô, tiêu đề khung], ...]]
export const BADT_BOX_GROUPS = [
  ["76CA717E", "before", [["sec1", "MỤC 1 · THÔNG TIN CÁ NHÂN"]]],
  ["0676DC9A", "before", [["sec2a", "MỤC 2a · NGUYÊN NHÂN ĐẾN KHÁM"], ["sec2b", "MỤC 2b · ĐỀ NGHỊ CỦA BỆNH NHÂN"]]],
  ["18F9BBAA", "before", [["sec2c", "MỤC 2c · BẢNG STICK"]]],
  ["17FCC876", "before", [["sec4f", "MỤC 4f · TIÊM CHỦNG / F0"], ["sec4fg", "MỤC 4g · TIỀN SỬ, ƯU TIÊN CẮT NGUY CƠ, GHI CHÚ BÁC SĨ"]]],
  ["7E594522", "before", [["sec4a", "MỤC 4a · ÁP HUYẾT"]]],
  ["41BE27C1", "after", [["sec4c", "MỤC 4c · GLUCOSE HUYẾT"]]],
  ["37080170", "after", [["sec4d", "MỤC 4d · NHIỆT LƯU"]]],
  ["3683E066", "before", [["sec4e", "MỤC 4e · PI 8 KINH"]]],
  ["63403DEE", "before", [["sec3", "MỤC 3 · GHI CHÚ XÉT NGHIỆM / THẺ MÁY"]]],
  ["4A8FE6F9", "before", [["sec5", "MỤC 5 · MẠCH LÝ"]]],
  ["5A48A45C", "after", [["sec4b", "MỤC 4b · pH NƯỚC TIỂU / NƯỚC BỌT"]]],
  ["79BD1DF8", "before", [["sec6", "MỤC 6 · ĐỊNH HƯỚNG ĐIỀU TRỊ (0)"]]],
];

// Tách các dòng gộp trong parsedDraft.sec4fg về hai khung riêng sec4f và sec4fg theo tiêu đề trong draftLines.
// Không cắt theo số dòng: bác sĩ có thể viết (g) trước (f), nên nhận từng dòng theo nội dung của riêng ô 4f.
// Chia theo thứ tự ô trong nháp: ô nào đứng trước thì lấy dòng trước, nên dòng trùng chữ vẫn về đúng ô
function splitSec4fg(data) {
  const all = data.parsedDraft.sec4fg ?? [];
  const tagged = listDraftLines((data.draftLines ?? []).join("\n"));
  if (!tagged.some((item) => item.key === "sec4f")) return [[], all];
  const onlyFLines = tagged.filter((item) => item.key !== "sec4fg").map((item) => item.line);
  // Đếm số lần mỗi dòng của (f) xuất hiện để dòng trùng chữ vẫn chia đúng số lượng
  const left = new Map();
  for (const line of parseDraftForVietYTemplate(onlyFLines).sec4fg) left.set(line, (left.get(line) ?? 0) + 1);
  // (g) đứng trước (f) thì dòng của (f) nằm cuối: duyệt từ cuối lên rồi đảo lại
  const gFirst = tagged.find((item) => item.key === "sec4f" || item.key === "sec4fg")?.key === "sec4fg";
  const sec4f = [];
  const sec4fg = [];
  for (const line of gFirst ? [...all].reverse() : all) {
    if ((left.get(line) ?? 0) > 0) {
      left.set(line, left.get(line) - 1);
      sec4f.push(line);
    } else {
      sec4fg.push(line);
    }
  }
  return gFirst ? [sec4f.reverse(), sec4fg.reverse()] : [sec4f, sec4fg];
}

// Điền toàn bộ form BADT mới; mode="final" cho file tải về, mode="draft" gắn khung xanh để sửa trên màn hình
export function fillBadtTemplateXml(templateXml, data, { mode = "final" } = {}) {
  if (mode !== "draft") {
    let xml = fillBadtVitals(templateXml, data);
    xml = fillBadtHistory(xml, data);
    return appendBeforeFinalSectPr(xml, closingBlock(data));
  }

  let xml = fillBadtVitals(templateXml, data);
  xml = fillBadtDraftMeta(xml, data);
  const [sec4f, sec4fg] = splitSec4fg(data);
  const p = data.parsedDraft;
  const linesByKey = {
    sec1: p.sec1, sec2a: p.sec2a, sec2b: p.sec2b, sec2c: p.sec2c, sec3: p.sec3Notes,
    sec4a: p.sec4a, sec4b: p.sec4b, sec4c: p.sec4c, sec4d: p.sec4dLines, sec4e: p.sec4eLines,
    sec4f, sec4fg, sec5: p.sec5, sec6: p.sec6,
  };
  for (const [paraId, where, items] of BADT_BOX_GROUPS) {
    const fragment = items
      .map(([key, title]) => ((linesByKey[key] ?? []).length > 0 ? draftBox(title, linesByKey[key]) : ""))
      .join("");
    if (fragment) xml = where === "before" ? insertBeforePara(xml, paraId, fragment) : insertAfterPara(xml, paraId, fragment);
  }
  return appendBeforeFinalSectPr(xml, closingBlock(data));
}
