// Danh sách cho phép: số của tay kia chỉ được nhận khi xung quanh nhãn tay chỉ có thành phần đã biết.
// Gặp bất kỳ chữ lạ nào (tiền sử, đích, lời dặn...) thì coi là không chắc.

const END = "(?![\\p{L}])";
const SIDE = `(?:(?:tay|bên)\\s*)?(?:trái|phải|T|P)${END}`;
const NUM = "(?:\\d{1,3}(?:[.,]\\d{1,2})?|\\[\\d{1,3}(?:[.,]\\d{1,2})?\\?\\]|\\(trống\\)|‹.›)";
const HAND = "(?:\\(viết tay\\)\\s*)?";
// Số đơn không được là tâm thu của một cặp "112/72" (riêng "82 / 115/74" thì 82 vẫn là số đơn)
const SINGLE = `${NUM}(?!\\d)(?!(?!\\s+\\/\\s*\\d{2,3}\\/)\\s*\\/\\s*[\\d\\[])`;
const VALUE = `(?:${SIDE}\\s*)?[:=]?\\s*${HAND}${SINGLE}`;
const HR = `(?:nhịp\\s*tim|nhịp\\s*mạch|mạch|HR)${END}`;
// Nhiệt độ ghi theo vị trí; chỉ tính khi có số kèm °C
const PLACE = `(?:trán|(?:lòng\\s*)?bàn\\s*(?:tay|chân)|thân\\s*nhiệt)${END}`;
// Mỗi nhóm là một loại thành phần; thứ tự quan trọng (chỉ số kèm số đứng trước từ khóa trơ)
const TOKEN_RE = new RegExp(
  [
    `(?<normal>\\(\\s*(?:bình\\s*thường|BT)\\s*\\))`,
    `(?<list>(?:${HR}(?:\\s*chung)?|(?:PR|PI)${END})\\s*[:=]?\\s*${VALUE}(?:\\s*\\/?\\s*${SIDE}\\s*[:=]?\\s*${SINGLE})*)`,
    `(?<value>(?:SpO[2₂]|nhiệt\\s*độ|nhịp\\s*thở)\\s*${VALUE}|${PLACE}\\s*${VALUE}\\s*(?:°\\s*C|độ\\s*C|℃)|\\d{2,3}\\s*\\/\\s*(?:\\d{2,3}|\\[\\d{2,3}\\?\\]))`,
    `(?<unit>mm\\s*Hg|(?:lần|l)\\s*\\/\\s*(?:phút|ph|p)${END}|bpm|%|°\\s*C|độ\\s*C|°|℃)`,
    `(?<item>(?:trái|phải|T|P)\\s*[:=]\\s*${HAND}${SINGLE})`,
    `(?<word>${SIDE}|(?:HA|huyết\\s*áp|áp\\s*huyết|và)${END}|${HR}|\\(viết tay\\)|\\(trống\\))`,
    `(?<gap>[\\s:=+\\/\\-–•*>→]+)`,
  ].join("|"),
  "yiu",
);

// Mục phía sau nhãn chỉ đáng xét khi có huyết áp hoặc nhịp tim (thứ có thể bị ghi cho tay kia)
const READING_RE = /(?:[7-9]\d|[12]\d\d)\s*\/\s*[\d\[]|(?<![\p{L}])(?:nhịp\s*tim|nhịp\s*mạch|mạch|HR|HA|huyết\s*áp)(?![\p{L}])/iu;

// Chữ chỉ số cũ hoặc số đích nằm ở phần đuôi thì cũng không tin số của tay kia
export const TAIL_RE = /(?<![\p{L}])(?:(?:lần(?:\s*khám)?|đợt|hôm|tuần|tháng)\s*(?:trước|rồi)|số\s*cũ|trước\s*đây|hôm\s*qua|tiền\s*sử|ở\s*nhà|đích|mục\s*tiêu|chỉ\s*tiêu|mong\s*muốn|cần\s*đạt)(?![\p{L}])/iu;

// Một mục (giữa hai dấu ngăn) có gồm toàn thành phần đã biết không; state.list: đang trong danh sách nhịp tim T/P
function isKnownItem(item, state) {
  let [at, afterValue] = [0, false];
  while (at < item.length) {
    TOKEN_RE.lastIndex = at;
    const m = TOKEN_RE.exec(item);
    if (!m) return false;
    const g = m.groups;
    // "(bình thường)" chỉ là nhận xét khi đứng ngay sau một số đo
    if (g.normal && !afterValue) return false;
    // "P: 84" trơ chỉ hợp lệ khi nối tiếp danh sách nhịp tim/PR/PI
    if (g.item && !state.list) return false;
    if (g.list || g.item) state.list = true;
    else if (g.value) state.list = false;
    if (g.value || g.list || g.item || g.unit) afterValue = true;
    else if (g.word) afterValue = false;
    at = TOKEN_RE.lastIndex;
  }
  return true;
}

// rest: phần dòng sau nhãn đầu mục; markAt: vị trí nhãn tay kia đầu tiên trong rest.
// Từ đầu dòng đến hết mục chứa nhãn đó phải toàn thành phần đã biết; phía sau, mục nào có huyết áp/nhịp tim cũng vậy.
// Đuôi (từ sau mục đó tới hết dòng) chỉ bị chặn khi có chữ trong TAIL_RE.
export function isOtherArmClean(rest, markAt) {
  const state = { list: false };
  let [from, inTail] = [0, false];
  for (const end of rest.matchAll(/[|;]|[,.](?!\d)|$/g)) {
    const item = rest.slice(from, end.index);
    const beforeTail = from <= markAt;
    const isReading = /\d/.test(item) && READING_RE.test(item);
    if (!isKnownItem(item, state) && (beforeTail || isReading)) return false;
    if (inTail && TAIL_RE.test(item.normalize("NFC"))) return false;
    // Đuôi mở sau mục chứa nhãn tay kia và kéo tới hết dòng ("..., mạch 84, lần trước")
    if (beforeTail) inTail = end.index >= markAt;
    from = end.index + end[0].length;
    if (from >= rest.length) break;
  }
  return true;
}
