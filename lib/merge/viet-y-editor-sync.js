// Đồng bộ hai chiều giữa Tờ Mẫu Word trực quan và chuỗi văn bản mergedDraft chuẩn Phòng khám Việt Y.
// Chia khối theo tiêu đề mục và thay đúng phần thân bên dưới tiêu đề mục mà không làm hỏng các mục khác.

const MAJOR_HEADINGS = [
  { key: "sec1", group: "sec1", re: /^(?:[-*•#]\s*)?1\s*\/\s*/i },
  { key: "_sec2", group: "sec2", re: /^(?:[-*•#]\s*)?2\s*\/\s*/i },
  { key: "sec3", group: "sec3", re: /^(?:[-*•#]\s*)?3\s*\/\s*/i },
  { key: "_sec4", group: "sec4", re: /^(?:[-*•#]\s*)?4\s*\/\s*/i },
  { key: "sec5", group: "sec5", re: /^(?:[-*•#]\s*)?5\s*\/\s*/i },
  { key: "sec6", group: "sec6", re: /^(?:[-*•#]\s*)?6\s*\/\s*/i },
  { key: "appendixA", group: "appendixA", re: /^(?:[-*•#]\s*)?PHỤ\s+LỤC\s*A\b/i },
  { key: "appendixB", group: "appendixB", re: /^(?:[-*•#]\s*)?PHỤ\s+LỤC\s*B\b/i },
];

const SUB_HEADINGS = {
  sec2: [
    { key: "sec2a", re: /^(?:[-*•]\s*)?(?:\(a\)|2a\b|Nguyên nhân đến khám)/i },
    { key: "sec2b", re: /^(?:[-*•]\s*)?(?:\(b\)|2b\b|Đề nghị|Quý BN quan tâm)/i },
    { key: "sec2c", re: /^(?:[-*•]\s*)?(?:\(c\)|2c\b|Bảng\s*Stick)/i },
  ],
  sec4: [
    { key: "sec4a", re: /^(?:[-*•]\s*)?(?:\(a\)|4a\b|Áp huyết|Huyết áp)/i },
    { key: "sec4b", re: /^(?:[-*•]\s*)?(?:\(b\)|4b\b|pH\s+nước)/i },
    { key: "sec4c", re: /^(?:[-*•]\s*)?(?:\(c\)|4c\b|Glucose)/i },
    { key: "sec4d", re: /^(?:[-*•]\s*)?(?:\(d\)|4d\b|Nhiệt\s*lưu|Bảng\s*Nhiệt)/i },
    { key: "sec4e", re: /^(?:[-*•]\s*)?(?:\(e\)|4e\b|Lưu\s*lượng\s*thẩm\s*thấu|Bảng\s*PI)/i },
    { key: "sec4f", re: /^(?:[-*•]\s*)?(?:\(f\)|4f\b|Tiêm\s*chủng)/i },
    { key: "sec4fg", re: /^(?:[-*•]\s*)?(?:\(g\)|4g\b|Tiền\s*sử|Ưu\s*tiên)/i },
  ],
};

// Dòng dữ liệu có nhãn [Nguồn: ...] không bao giờ là tiêu đề, kể cả khi mở đầu bằng "Huyết áp" hay "1/2 viên"
const SOURCE_BULLET_RE = /^[-*•].*\[Nguồn:[^\]]*\]$/i;
// Tiêu đề mục lớn đúng chữ của mẫu; phân biệt với nội dung như "5/12 tái khám" hay "3/ mất ngủ"
const TEMPLATE_MAJOR_RE = /^(?:[-*•#]\s*)?(?:1\s*\/\s*THÔNG TIN|2\s*\/\s*HIỆN TRẠNG|3\s*\/\s*HIỆN TRẠNG|4\s*\/\s*TỔNG HỢP|5\s*\/\s*NỘI NĂNG|6\s*\/\s*ĐỊNH HƯỚNG|PHỤ\s+LỤC\s*[AB]\s*(?:[—–-]|$))/i;
// Tiêu đề con đúng chữ của mẫu; phân biệt với dòng bác sĩ gõ như "(d) xem lại"
const TEMPLATE_SUB_RES = {
  sec2a: /^\(a\)\s*Nguyên nhân/i, sec2b: /^\(b\)\s*Đề nghị/i, sec2c: /^\(c\)\s*Bảng\s*Stick/i,
  sec4a: /^\(a\)\s*Áp huyết/i, sec4b: /^\(b\)\s*pH/i, sec4c: /^\(c\)\s*Glucose/i, sec4d: /^\(d\)\s*Nhiệt\s*lưu/i,
  sec4e: /^\(e\)\s*Lưu\s*lượng/i, sec4f: /^\(f\)\s*Tiêm/i, sec4fg: /^\(g\)\s*Tiền\s*sử/i,
};
const DATE_LIKE_RE = /^(?:[-*•#]\s*)?\d\s*\/\s*\d/; // "4/12", "1/2 viên" không bao giờ là tiêu đề
const LETTER_HEADING_RE = /^\([a-g]\)/i;

const looseMajorHeading = (line) => (DATE_LIKE_RE.test(line) ? undefined : MAJOR_HEADINGS.find((item) => item.re.test(line)));

// Liệt kê các mục (lớn và con) đang có tiêu đề đúng chữ mẫu trong nháp
function findTemplateKeys(lines) {
  const keys = new Set();
  for (const line of lines) {
    if (TEMPLATE_MAJOR_RE.test(line)) keys.add(looseMajorHeading(line)?.key);
    for (const [key, re] of Object.entries(TEMPLATE_SUB_RES)) if (re.test(line)) keys.add(key);
  }
  return keys;
}

// Tìm tiêu đề mục lớn, xét riêng từng số mục: mục nào có tiêu đề đúng chữ mẫu thì chỉ dòng đó là tiêu đề,
// mục nào bác sĩ đã đổi tên (ví dụ "5/ MẠCH LÝ") thì vẫn nhận dòng "N/" đầu tiên
function findMajorHeading(line, templateKeys) {
  const major = looseMajorHeading(line);
  return major && templateKeys.has(major.key) && !TEMPLATE_MAJOR_RE.test(line) ? undefined : major;
}

// Tìm các mục lớn (sec2, sec4) đã đánh chữ (a), (b)...; trong các mục này không đoán tiêu đề theo từ khóa
function findLetteredGroups(lines, templateKeys) {
  const lettered = new Set();
  let group = "";
  for (const line of lines) {
    const major = findMajorHeading(line, templateKeys);
    if (major) group = major.group;
    else if (LETTER_HEADING_RE.test(line)) lettered.add(group);
  }
  return lettered;
}

// Nhận diện dòng tiêu đề theo ngữ cảnh mục lớn hiện tại; tiêu đề đã gặp rồi thì coi là nội dung
function matchHeadingKey(line, majorGroup, { templateKeys, letteredGroups, seenKeys }) {
  if (SOURCE_BULLET_RE.test(line)) return null;
  const major = findMajorHeading(line, templateKeys);
  if (major && !seenKeys.has(major.key)) return { key: major.key, nextGroup: major.group, isMajor: true };
  if (letteredGroups.has(majorGroup) && !LETTER_HEADING_RE.test(line)) return null;
  const sub = SUB_HEADINGS[majorGroup]?.find((item) => item.re.test(line));
  if (sub && templateKeys.has(sub.key) && !TEMPLATE_SUB_RES[sub.key].test(line)) return null;
  return sub && !seenKeys.has(sub.key) ? { key: sub.key, nextGroup: majorGroup, isMajor: false } : null;
}

// Tách mergedDraft thành danh sách đoạn có thứ tự để đọc hoặc thay thế từng mục an toàn
function splitDraftSegments(mergedDraft) {
  const lines = String(mergedDraft ?? "").replace(/\r\n/g, "\n").split("\n");
  const segments = [];
  let current = { key: "_preamble", headingLine: null, isMajor: false, bodyLines: [] };
  let majorGroup = "";
  const seenKeys = new Set();
  const trimmedLines = lines.map((line) => line.trim());
  const templateKeys = findTemplateKeys(trimmedLines);
  const letteredGroups = findLetteredGroups(trimmedLines, templateKeys);
  const context = { templateKeys, letteredGroups, seenKeys };

  for (const line of lines) {
    const hit = matchHeadingKey(line.trim(), majorGroup, context);
    if (hit) {
      seenKeys.add(hit.key);
      segments.push(current);
      majorGroup = hit.nextGroup;
      current = { key: hit.key, headingLine: line, isMajor: hit.isMajor, bodyLines: [] };
    } else {
      current.bodyLines.push(line);
    }
  }
  segments.push(current);
  return segments;
}

// Kiểm tra đoạn hiện tại có giữ 1 dòng trống ngăn cách trước tiêu đề mục lớn kế tiếp hay không
function hasMajorSeparator(segments, index) {
  const cur = segments[index];
  const next = segments[index + 1];
  return Boolean(next?.isMajor && cur.bodyLines.length > 0 && cur.bodyLines[cur.bodyLines.length - 1] === "");
}

// Liệt kê từng dòng nháp kèm ô chứa nó (key bắt đầu bằng "_" là chữ ngoài các ô)
export function listDraftLines(mergedDraft) {
  return splitDraftSegments(mergedDraft).flatMap((seg) => [
    ...(seg.headingLine !== null ? [{ line: seg.headingLine, key: seg.key, isHeading: true }] : []),
    ...seg.bodyLines.map((line) => ({ line, key: seg.key, isHeading: false })),
  ]);
}

// Trích phần thân các mục có thể chỉnh sửa từ mergedDraft; trả hasVietYBlocks=false nếu là văn bản tự do
export function extractEditableBlocksFromDraft(mergedDraft) {
  const segments = splitDraftSegments(mergedDraft);
  const hasVietYBlocks = segments.some((seg) => /^sec[1-6]/.test(seg.key));
  if (!hasVietYBlocks) return { hasVietYBlocks: false, blocks: {} };

  const blocks = {};
  segments.forEach((seg, idx) => {
    if (!seg.key || seg.key.startsWith("_")) return;
    const body = hasMajorSeparator(segments, idx) ? seg.bodyLines.slice(0, -1) : seg.bodyLines;
    blocks[seg.key] = body.join("\n");
  });
  return { hasVietYBlocks: true, blocks };
}

// Thay đúng phần thân bên dưới tiêu đề của blockKey trong mergedDraft, giữ nguyên mọi mục còn lại
export function replaceEditableBlockInDraft(mergedDraft, blockKey, newBlockContent) {
  if (!blockKey || String(blockKey).startsWith("_")) return String(mergedDraft ?? "");
  const segments = splitDraftSegments(mergedDraft);
  const targetIdx = segments.findIndex((seg) => seg.key === blockKey);
  if (targetIdx < 0) return String(mergedDraft ?? "");

  const nextLines = String(newBlockContent ?? "").replace(/\r\n/g, "\n").split("\n");
  const updatedBody = hasMajorSeparator(segments, targetIdx) ? [...nextLines, ""] : nextLines;
  segments[targetIdx] = { ...segments[targetIdx], bodyLines: updatedBody };

  return segments
    .flatMap((seg) => (seg.headingLine !== null ? [seg.headingLine, ...seg.bodyLines] : seg.bodyLines))
    .join("\n");
}
