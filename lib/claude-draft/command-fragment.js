// T152: nhận ra dòng chỉ mang y lệnh bị tách rời ("Ngưng", "Tự ngưng", "Ngưng thuốc sau:", "Hoãn", "D/c").
// Chỉ dùng để bỏ dòng ĐƯỢC CỨU (chỉ còn nhờ phần nới "tăng <tên bệnh>") đứng cách dòng đó tối đa 2 dòng.
// Đây là danh sách cấm nên không bao giờ kín: cách viết y lệnh lạ vẫn có thể lọt.

import { COMMON_DRUG_NAMES } from "../merge/bare-drug-order-data.js";
import { RELAXED_DRUG_NAMES } from "../merge/relaxed-drug-names.js";
import { stripBulletAndSource } from "./draft-line-filter.js";

const words = (text) => new Set(text.split(" "));
// Gồm cả dạng gõ không dấu. "không" KHÔNG nằm đây (chỉ tính theo NOT_TAKING_RE). duytri, gapdoi, chongchidinh: xem PHRASES
const COMMANDS = words(
  "ngưng ngừng ngung dừng dung dùng stop thôi thoi cắt cat bỏ bo giảm giam tăng tang đổi doi chuyển chuyen " +
    "thay thêm them bớt bot hạ ha phối phoi kết ket hoãn hoan hold dc discontinue start restart continue kê ke " +
    "tiêm tiem truyền truyen tránh tranh cấm cam đừng chỉnh chinh duytri gapdoi chongchidinh",
);
// Từ đi kèm y lệnh: dòng chỉ gồm COMMANDS + FILLERS (và có ít nhất một COMMANDS) là mảnh y lệnh
const FILLERS = words(
  "tự tu tạm tam điều dieu liều lieu thuốc thuoc uống uong hẳn han ngay hết het toàn toan bộ bo các cac " +
    "này nay đó do sau đây day trên tren từ mai hôm hom ngày bằng bang sang với voi hợp hop lại lai tiếp tiep " +
    "bn bệnh benh nhân nhan bác bac sĩ si bs dặn dan khuyên khuyen đã da sẽ se cần can nên nen hãy y lệnh lenh " +
    "cho yêu yeu cầu cau đề de nghị nghi now",
);
// T154: từ đệm chỉ tính khi dòng có ngưng/dừng ("Tối nay dừng", "Thuốc hạ áp ngưng"). Không gộp vào FILLERS
// để "Hạ huyết áp" (triệu chứng) không thành y lệnh.
const STOP_VERBS = words("ngưng ngừng ngung dừng stop dc");
const STOP_FILLERS = words(
  "thời tối toi sáng mai nay trước truoc mổ mo huyết huyet áp ap khi thì thi nữa nua tuyệt tuyet đối doi " +
    "đến den tái tai khám kham tuần tuan ngày nhé nhe luôn luon chiều chieu trưa trua phẫu phau thuật thuat " +
    "tư vấn van báo bao",
);
const isStopOnlyLine = (tokens) =>
  tokens.some((t) => STOP_VERBS.has(t)) &&
  // "Đã ngưng 1 tuần" là câu kể; "Đã dặn ngừng", "... ngưng, đã báo" vẫn là y lệnh
  !tokens.some((t, i) => (t === "đã" || t === "da") && STOP_VERBS.has(tokens[i + 1])) &&
  tokens.every((t) => COMMANDS.has(t) || FILLERS.has(t) || STOP_FILLERS.has(t) || /^\d+$/.test(t));
// Gộp cụm nhiều tiếng thành một token trước khi so với COMMANDS
const PHRASES = [
  [/(?<![^ ])(?:duy trì|duy tri)(?![^ ])/g, "duytri"],
  [/(?<![^ ])(?:gấp đôi|gap doi)(?![^ ])/g, "gapdoi"],
  [/(?<![^ ])(?:chống chỉ định|chong chi dinh)(?![^ ])/g, "chongchidinh"],
];

const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
const STOP = "(?:ngưng|ngừng|ngung|dừng|(?<!đang |dang )dung)";
// "Không dùng" chỉ là y lệnh khi CẢ dòng đúng như vậy, được kèm vài tiền tố dặn dò, mốc thời gian và "nữa"
// ("Rượu bia không dùng", "Không", "Chưa dùng" là câu kể). Các tiền tố không được trùng nhau (tránh quét lùi).
const NOT_TAKING_RE = new RegExp(
  "^(?:(?:bn|bệnh nhân|benh nhan|bs|bác sĩ|bac si|(?:(?:đã|da) )?(?:dặn|dan|tư vấn|tu van|báo|bao)|" +
    "từ|tu|tối|toi|sáng|sang|trưa|trua|chiều|chieu|mai|nay|tuyệt đối|tuyet doi|thôi|thoi) )*" +
    "(?:không|khong) (?:dùng|dung|uống|uong|sử dụng|su dung)(?: (?:thuốc|thuoc))?(?: (?:nữa|nua))?" +
    "(?: (?:từ|tu) (?:(?:tối|toi|sáng|sang|trưa|trua|chiều|chieu) )?(?:mai|nay))?$",
  "u",
);
// Kể lại việc đã xảy ra ("Ho đã ngưng", "Đau nhẹ thế thôi"): không phải y lệnh
const PAST_END_RE = new RegExp(
  `${START}(?:(?:đã|da) (?:(?:tự|tu) )?(?:ngưng|ngừng|ngung|dừng|dung|thôi|thoi|tiêm|tiem|truyền|truyen)` +
    "(?: (?:hẳn|han|rồi|roi))?|thế thôi|the thoi)$",
  "u",
);
// Dòng KẾT THÚC bằng ngưng/dừng: là y lệnh khi có "nên/cần/hãy/dặn" đứng trước, "tự" ở đầu dòng / sau bn,
// hoặc mở đầu "khi ... thì", "nếu ...". "tự ngưng" ở giữa dòng: xem hasSelfStopOrder.
const STOP_TAIL = "(?: (?:hẳn|han|thuốc|thuoc|uống|uong|ngay|lại|lai))?$";
const ORDERED_STOP_END_RE = new RegExp(
  `(?:${START}(?:nên|nen|cần|can|hãy|hay|dặn|dan) (?:[\\p{L}\\p{N}]+ ){0,3}?|` +
    "^(?:(?:bn|bệnh nhân|benh nhan) )?(?:tự|tu) (?:[\\p{L}\\p{N}]+ ){0,3}?|" +
    // "Khi chóng mặt thì ngưng", "Nếu phù tự ngưng"
    "^(?:nếu|neu) (?:[\\p{L}\\p{N}]+ ){1,3}?|" + // "Nếu mệt ngưng"
    `^(?:khi|nếu|neu) (?:[\\p{L}\\p{N}]+ ){1,5}?(?:(?:thì|thi) (?:(?:tự|tu) )?|(?:tự|tu) ))${STOP}${STOP_TAIL}`,
  "u",
);
// T154: "tự ngưng/dừng" MẶC ĐỊNH là y lệnh ("Amlor tối tự ngưng", "Hạ sốt tự ngưng"). Chỉ miễn khi TOÀN BỘ
// phần trước "tự" (bỏ "rồi", "đã") là đúng một triệu chứng đã biết, hoặc tiền sử thuốc lá/thuốc lào
const SELF_STOP_EXEMPT_RE = new RegExp(
  "^(?:tiêu chảy|nôn|đau|cơn đau|sốt|ho|chảy máu|ra máu|phù|phù chân|ngứa|chóng mặt|hồi hộp|khó thở|co giật|" +
    "nấc|đánh trống ngực|run|(?:(?:bn|bệnh nhân) )?(?:hút )?thuốc (?:lá|lào))$",
  "u",
);
const SKIP_BEFORE_SELF = words("rồi roi đã da");
// Duyệt một lượt theo token nên chạy tuyến tính với dòng rất dài
function hasSelfStopOrder(tokens) {
  return tokens.some((token, i) => {
    if (token !== "tự" && token !== "tu") return false;
    const verb = tokens[i + 1] === "ý" || tokens[i + 1] === "y" ? tokens[i + 2] : tokens[i + 1];
    // "dung" (gõ không dấu của "dừng") chỉ tính khi đứng sau "tự", nên "Đang dùng ..." không dính
    if (verb !== "dung" && (!STOP_VERBS.has(verb) || verb === "dc" || verb === "stop")) return false;
    let end = i;
    while (end > 0 && SKIP_BEFORE_SELF.has(tokens[end - 1])) end -= 1;
    // Triệu chứng dài nhất chỉ vài tiếng: phần trước dài hơn 6 tiếng thì chắc chắn không được miễn
    return end > 6 || !SELF_STOP_EXEMPT_RE.test(tokens.slice(0, end).join(" "));
  });
}
// Dòng KẾT THÚC bằng y lệnh khác ("... đổi sang"); "ăn kiêng giảm liều" không phải y lệnh thuốc
const ENDS_WITH_COMMAND_RE = new RegExp(
  `${START}(?:stop|thôi|thoi|(?:đổi|doi|chuyển|chuyen) sang|thay (?:bằng|bang)|` +
    "(?<!kiêng |kieng )(?:tăng|tang|giảm|giam) (?:liều|lieu)|(?:phối|phoi|kết|ket) (?:hợp|hop)(?: (?:với|voi))?|" +
    "(?:thêm|them) (?:thuốc|thuoc))(?: (?:hẳn|han|thuốc|thuoc|uống|uong|ngay))?$",
  "u",
);
// Dòng MỞ ĐẦU bằng y lệnh trên thuốc/liều ("Ngưng thuốc sau"), trừ thuốc lá/thuốc lào
const STARTS_WITH_COMMAND_RE = new RegExp(
  "^(?:(?:bn|bệnh nhân|bác sĩ dặn|tự|tu|tạm|tam|đã|da) )*(?:ngưng|ngừng|ngung|dừng|dung|stop|cắt|cat|bỏ|bo|thôi|thoi|giảm|giam|" +
    "tăng|tang|đổi|doi|thêm|them)(?: (?:hẳn|han|ngay|hết|het|toàn bộ|toan bo|các|cac|loại|loai))*" +
    ` (?:thuốc(?! (?:lá|lào))|thuoc(?! (?:la|lao))|liều|lieu|toa|đơn thuốc)${END}`,
  "u",
);
// Dòng ngắn mở đầu bằng ngưng/dừng/stop/tăng gấp là mảnh y lệnh dù đuôi là gì ("Ngưng trước mổ")
const SHORT_LIMIT = 5;
const SHORT_START_RE = new RegExp(`^(?:ngưng|ngừng|ngung|dừng|stop|tăng gấp|tang gap)${END}`, "u");
// Trừ khi NGAY sau động từ là triệu chứng/thói quen ("Ngừng thở", "Ngưng hút thuốc", "Ngưng kinh")
const SHORT_EXCEPT_RE = new RegExp(
  "^(?:ngưng|ngừng|ngung|dừng|stop) (?:(?:hẳn|han|uống|uong) )?" +
    `(?:thở|tho|tim|thuốc lá|thuoc la|thuốc lào|thuoc lao|hút|hut|rượu|ruou|kinh|đau)${END}`,
  "u",
);
// T154 vòng 2: dòng ngắn mở đầu "giảm" (kể cả viết dính "Giảmamlodipin") MẶC ĐỊNH là y lệnh,
// chỉ miễn khi ngay sau là triệu chứng/xét nghiệm đã biết. Sai thì sai về phía chặn.
const REDUCE_LIMIT = 8;
const REDUCE_RE = /^(?:giảm|giam)/u;
const REDUCE_SYMPTOM_RE = new RegExp(
  "^(?:giảm|giam) ?(?:bạch cầu|tiểu cầu|hồng cầu|kali|natri|canxi|hdl|ldl|albumin|protein|glucose|đường huyết|" +
    "huyết áp|ăn|ngủ|phản xạ|cảm giác|vận động|trương lực|thị lực|thính lực|trí nhớ|cân|đau|ho|sốt|phù|tiết|" +
    `nhu động|oxy|spo2|tri giác|chức năng|sức|tập trung)${END}`,
  "u",
);
// "Giảm đau, ngưng thuốc", "Giảm ho siro": sau triệu chứng còn y lệnh, thuốc hoặc liều thì không được miễn
const REDUCE_MORE_RE = new RegExp(
  `${START}(?:ngưng|ngừng|ngung|dừng|dung|stop|dc|đổi|doi|chuyển|chuyen|bỏ|bo|thôi|thoi|cắt|cat|thay|thêm|them|` +
    "hoãn|hoan|kê|ke|tiêm|tiem|truyền|truyen|liều|lieu|toa|viên|vien|siro|ống|ong|gói|goi|" +
    `thuốc(?! (?:lá|lào))|thuoc(?! (?:la|lao))|\\d+ ?(?:mg|mcg|g|ml|ui|iu|đơn vị|don vi|giọt|giot|lần|lan))${END}`,
  "u",
);
const isDrugWord = (word) => COMMON_DRUG_NAMES.has(word) || RELAXED_DRUG_NAMES.has(word);
const hasMoreAfterReduce = (text) => REDUCE_MORE_RE.test(text) || text.split(" ").some(isDrugWord);
// Ngoại lệ trên không tính khi phía sau còn ngưng/dừng hoặc nhắc thuốc ("Ngừng kinh, ngưng thuốc")
const SHORT_MORE_RE = new RegExp(
  `^[^ ]+ .*${START}(?:ngưng|ngừng|ngung|dừng|(?<!(?:hút|hut) )(?:thuốc(?! (?:lá|lào))|thuoc(?! (?:la|lao))))${END}`,
  "u",
);
const isShortOrder = (text) => {
  const { length } = text.split(" ", REDUCE_LIMIT + 1);
  if (SHORT_START_RE.test(text)) return length <= SHORT_LIMIT && (!SHORT_EXCEPT_RE.test(text) || SHORT_MORE_RE.test(text));
  return length <= REDUCE_LIMIT && REDUCE_RE.test(text) && (!REDUCE_SYMPTOM_RE.test(text) || hasMoreAfterReduce(text));
};

export function isCommandFragment(line) {
  const text = stripBulletAndSource(String(line ?? "").normalize("NFKC"))
    .toLowerCase()
    .replace(/(?<![\p{L}\p{N}])d\s*[/.]\s*c(?![\p{L}\p{N}])/gu, "dc")
    .replace(/[_\p{P}\p{S}\p{Cf}\s]+/gu, " ")
    .trim();
  if (!text) return false;
  if (NOT_TAKING_RE.test(text)) return true;
  // Xét trước câu kể: "Amlodipin đã tự ngưng" vẫn chặn, "Ho đã tự ngưng" được miễn nhờ danh sách miễn
  if (hasSelfStopOrder(text.split(" "))) return true;
  if (PAST_END_RE.test(text)) return false;
  const tokens = PHRASES.reduce((s, [re, to]) => s.replace(re, to), text).split(" ");
  if (tokens.every((t) => COMMANDS.has(t) || FILLERS.has(t)) && tokens.some((t) => COMMANDS.has(t))) return true;
  if (isStopOnlyLine(tokens) || isShortOrder(text)) return true;
  return ORDERED_STOP_END_RE.test(text) || ENDS_WITH_COMMAND_RE.test(text) || STARTS_WITH_COMMAND_RE.test(text);
}

// Bỏ dòng được cứu cách mảnh y lệnh tối đa 2 dòng còn sống (bộ ba liền nhau), xét cả hai chiều; dòng khung là vách ngăn
export function dropRescuedNearCommands(entries) {
  const live = entries.filter((entry) => entry.kind === "skeleton" || entry.kind === "kept");
  const isCommand = new Set(live.filter((e) => e.kind === "kept" && !e.relaxed && isCommandFragment(e.text)));
  if (!isCommand.size) return;
  for (const list of [live, [...live].reverse()]) {
    let since = Infinity; // khoảng cách tới mảnh y lệnh gần nhất phía trước
    for (const entry of list) {
      if (entry.kind === "dropped") continue;
      if (isCommand.has(entry)) since = 0;
      else if (entry.kind === "skeleton") since = Infinity;
      else if (entry.relaxed && since < 2) entry.kind = "dropped";
      else since += 1;
    }
  }
}
