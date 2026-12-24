// T48: "tham khảo" đứng làm NHÃN của một con số được coi y hệt "tham chiếu" (người dùng đã chốt 24/12/2026).
// Đổi từ ngay trên bản văn dùng để đọc số, nên mọi luật sẵn có của "tham chiếu" tự áp dụng.
// Lời kể ("tham khảo ý kiến", "tham khảo thêm bác sĩ") giữ nguyên. Mọi cửa sổ xét đều ngắn để không chậm.

const WORD_RE = /(?<![\p{L}])(tham\s+)kh(ảo|ao)(?![\p{L}])/giu;
const NARRATIVE_RE = /^\s*(?:ý\s*kiến|thêm|bác|BS(?![\p{L}])|chuyên|tài\s*liệu|phác)/iu;
// Có chủ ngữ / động từ của người bệnh ngay trước ("BN muốn tham khảo ...") thì là lời kể
const SUBJECT_RE = /(?<![\p{L}])(?:BN|bệnh\s+nhân|người\s+(?:bệnh|nhà)|đến|tới|muốn|cần|xin|để|đã|đang|sẽ|nên|hỏi|hẹn|lý\s*do(?:\s+khám)?\s*:)[ \t]*(?:được[ \t]+)?$/iu;
// "WHO", năm và nhóm tuổi / giới tính đi liền sau nhãn ("tham khảo người lớn", "tham khảo: người lớn (WHO)")
const TAIL_BASE = "^(?:[ \\t]*WHO(?![\\p{L}]))?(?:[ \\t]*(?:19|20)\\d\\d(?!\\d))?";
const TAIL = `${TAIL_BASE}[ \\t]*`;
const GROUP = "(?:(?:cho|của|ở|với)[ \\t]{1,3})?(?:người[ \\t]{1,3}(?:lớn(?:[ \\t]{1,3}tuổi)?|già|cao[ \\t]{1,3}tuổi)|trẻ[ \\t]{1,3}(?:em|nhỏ)|phụ[ \\t]{1,3}nữ|(?:nam|nữ)(?:[ \\t]{1,3}giới)?)";
const WORD_GROUP = `(?:(?:[:\\-–][ \\t]{0,3}|[ \\t]{1,3})${GROUP}(?![\\p{L}])(?:[ \\t]{1,3}(?:19|20)\\d\\d(?!\\d)|[ \\t]{0,3}\\([ \\t]{0,3}WHO(?:[ \\t]{1,3}(?:19|20)\\d\\d)?[ \\t]{0,3}\\))?)`;
// Vị trí / bên chỉ tính khi sát sau đó là số hoặc dấu gán ("tham khảo trái cây" là lời kể)
const PLACE = "(?:nhiệt|trán|đầu|tay|chân|bàn|lòng|trái|phải|T|P)(?![\\p{L}])[\\p{L} \\t]{0,12}[:=\\d(]";
const KEY = "(?:HA|huyết\\s*áp|áp\\s*huyết|nhịp|mạch|HR|SpO[2₂]?|pH|glucose|đường\\s*huyết)(?![\\p{L}])";
// Ngay sau nhãn là số, ngoặc đóng, hoặc (dấu gán) tên chỉ số / vị trí rồi số
const BEFORE_NUMBER_RE = new RegExp(
  `${TAIL}(?:[:=][ \\t]*)?(?:[<>≤≥±\\[\\d|)]|\\([ \\t]*(?:WHO|\\d|viết)|(?:là|từ|khoảng|dưới|trên)[ \\t]*\\d|(?:cho|của|theo|ở|với|người[ \\t]{1,3}(?:lớn|già|cao[ \\t]{1,3}tuổi)|trẻ[ \\t]{1,3}(?:em|nhỏ)|phụ[ \\t]{1,3}nữ|nam|nữ)(?![\\p{L}])[^\\n:=|.;,()\\d]{0,30}(?:(?:[:=][ \\t]*)?[\\d<>≤≥\\[]|\\))|${KEY}[^\\n.;|]{0,25}?\\d|${PLACE})`,
  "iu",
);
// "giá trị tham khảo", "trị số tham khảo"... luôn là nhãn
const PREFIXED_RE = /(?<![\p{L}])(?:giá\s*trị|trị\s*số|chỉ\s*số|số)\s+$/iu;
// Nhãn đứng sau con số: "120/80 tham khảo", "75 l/p, tham khảo."
const AFTER_NUMBER_RE = /(?:\d|\]|\)|%|°\s*C|mm\s*Hg|l\/p|bpm)\s*(?:[,;.\-–:=|]\s*)?(?:\(\s*)?$/iu;
// Hết mục; sau ":" hay "-" phải là số ("tham khảo - hẹn tái khám" là lời kể)
const ITEM_END_RE = new RegExp(`${TAIL_BASE}(?:${WORD_GROUP})?[ \\t]*(?:$|[\\r\\n.,;|)]|[:\\-–][ \\t]*(?:$|[\\r\\n\\d<>≤≥\\[]))`, "iu");
// "(tham khảo, ...)" mở đầu ngoặc
const PAREN_HEAD_RE = /\(\s*$/u;
const PUNCT_RE = /^\s*[,;.\-–:]/u;

function isLabel(before, after) {
  if (NARRATIVE_RE.test(after) || SUBJECT_RE.test(before)) return false;
  if (PREFIXED_RE.test(before) || BEFORE_NUMBER_RE.test(after)) return true;
  if (PAREN_HEAD_RE.test(before) && PUNCT_RE.test(after)) return true;
  return AFTER_NUMBER_RE.test(before) && ITEM_END_RE.test(after);
}

// "HA T/P: a / b (tham chiếu)": nhãn nói về cả hai tay. Tách thành hai nhãn tay để không cặp nào bị ghi là số đo
// và cả hai cùng hiện ở dòng tham chiếu
// Số khoảng trắng có giới hạn để dòng toàn khoảng trắng không làm chậm
const GAP = "[ \\t]{0,3}";
const PAIR = `\\d{2,3}${GAP}\\/${GAP}(?:\\d{2,3}|\\[\\d{2,3}\\?\\])`;
const HAND = `(?:\\(viết tay\\)${GAP})?`;
const WORD = `(?:(?:số|giá trị|chỉ số|trị số)[ \\t]{1,3})?tham[ \\t]{1,3}chi[ếê]u(?:[ \\t]{1,3}WHO)?(?:[ \\t]{1,3}(?:19|20)\\d\\d)?(?:${WORD_GROUP})?`;
// Nhãn trong ngoặc hoặc viết trần. Nhãn trần đứng sau cặp số phải hết mục ngay đó: "tham chiếu HA: 120/80",
// "tham chiếu <120/80" có số của riêng nó, không nói về hai tay
const PAREN_LABEL = `\\(${GAP}${WORD}${GAP}\\)`;
const LABEL = `(?:${PAREN_LABEL}|(?<![\\p{L}])${WORD}(?![\\p{L}]))`;
const LABEL_AFTER = `(?:${PAREN_LABEL}(?!${GAP}[:=]?${GAP}[\\d<>≤≥])|(?<![\\p{L}])${WORD}(?=${GAP}(?:$|[\\r\\n.,;|])))`;
const BOTH_ARMS_RE = new RegExp(
  `(?<![\\p{L}])(HA|huyết${GAP}áp|áp${GAP}huyết)${GAP}(?:(?:(?:2|hai)${GAP})?tay${GAP})?\\(?${GAP}(T|P|trái|phải)${GAP}\\/${GAP}(T|P|trái|phải)(?![\\p{L}])${GAP}\\)?${GAP}(${LABEL})?${GAP}[:=→]?${GAP}${HAND}(${PAIR})(?:${GAP}mm${GAP}Hg)?${GAP}(?:[\\/\\-–,;|]|và)${GAP}${HAND}(${PAIR})(?!\\d|${GAP}\\/)(${GAP}mm${GAP}Hg)?(?:${GAP}[,.;\\-–]?${GAP}(${LABEL_AFTER}))?`,
  "giu",
);
const splitBothArms = (text) => text.replace(BOTH_ARMS_RE, (all, ha, one, two, before, a, b, unit, after) => {
  if (!(after ?? before) || one.toLowerCase() === two.toLowerCase()) return all;
  return `${ha} ${one}: ${a} (tham chiếu), ${ha} ${two}: ${b}${unit ?? ""} (tham chiếu)`;
});

// Câu chữ tự do trả ra phải đúng như người viết: đổi "tham chiếu" về "tham khảo" nếu nguồn ghi "tham khảo"
export function asWritten(text, source) {
  if (!text || source.includes(text)) return text;
  const back = text.replace(/(tham\s+)chi(ế)u/giu, "$1khảo");
  return source.includes(back) ? back : text;
}

// Không có nhãn tham chiếu / tham khảo cần đổi thì trả nguyên văn bản cũ
export function unifyReferenceWord(text) {
  const source = String(text ?? "");
  const nfc = source.normalize("NFC");
  let changed = false;
  const out = nfc.replace(WORD_RE, (match, head, tail, at) => {
    const end = at + match.length;
    if (!isLabel(nfc.slice(Math.max(0, at - 30), at), nfc.slice(end, end + 40))) return match;
    changed = true;
    return `${head}${tail.toLowerCase() === "ao" ? "chieu" : "chiếu"}`;
  });
  const split = splitBothArms(out);
  return changed || split !== out ? split : source;
}
