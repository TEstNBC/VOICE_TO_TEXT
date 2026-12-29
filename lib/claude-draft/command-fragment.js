// T152: nhận ra dòng chỉ mang y lệnh bị tách rời ("Ngưng", "Tự ngưng", "Ngưng thuốc sau:", "Hoãn", "D/c").
// Chỉ dùng để bỏ dòng ĐƯỢC CỨU (chỉ còn nhờ phần nới "tăng <tên bệnh>") đứng cách dòng đó tối đa 2 dòng.
// Đây là danh sách cấm nên không bao giờ kín: cách viết y lệnh lạ vẫn có thể lọt.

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
// Gộp cụm nhiều tiếng thành một token trước khi so với COMMANDS
const PHRASES = [
  [/(?<![^ ])(?:duy trì|duy tri)(?![^ ])/g, "duytri"],
  [/(?<![^ ])(?:gấp đôi|gap doi)(?![^ ])/g, "gapdoi"],
  [/(?<![^ ])(?:chống chỉ định|chong chi dinh)(?![^ ])/g, "chongchidinh"],
];

const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
const STOP = "(?:ngưng|ngừng|ngung|dừng|(?<!đang |dang )dung)";
// "Không dùng" chỉ là y lệnh khi CẢ dòng đúng như vậy ("Rượu bia không dùng", "Không" là câu kể)
const NOT_TAKING_RE =
  /^(?:(?:bn|bệnh nhân|benh nhan) )?(?:(?:thôi|thoi) )?(?:không|khong) (?:dùng|dung|uống|uong)(?: (?:thuốc|thuoc))?$/u;
// Kể lại việc đã xảy ra ("Ho đã ngưng", "Đau nhẹ thế thôi"): không phải y lệnh
const PAST_END_RE = new RegExp(
  `${START}(?:(?:đã|da) (?:(?:tự|tu) )?(?:ngưng|ngừng|ngung|dừng|dung|thôi|thoi|tiêm|tiem|truyền|truyen)` +
    "(?: (?:hẳn|han|rồi|roi))?|thế thôi|the thoi)$",
  "u",
);
// Dòng KẾT THÚC bằng ngưng/dừng: chỉ là y lệnh khi có "tự/nên/cần/hãy/dặn" đứng trước
const ORDERED_STOP_END_RE = new RegExp(
  `${START}(?:tự|tu|nên|nen|cần|can|hãy|hay|dặn|dan) (?:[\\p{L}\\p{N}]+ ){0,3}?${STOP}` +
    "(?: (?:hẳn|han|thuốc|thuoc|uống|uong|ngay|lại|lai))?$",
  "u",
);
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
// Dòng ngắn mở đầu bằng ngưng/dừng/stop/giảm/tăng gấp là mảnh y lệnh dù đuôi là gì ("Ngưng trước mổ")
const SHORT_LIMIT = 5;
const SHORT_START_RE = new RegExp(`^(?:ngưng|ngừng|ngung|dừng|stop|giảm|giam|tăng gấp|tang gap)${END}`, "u");
// Trừ: triệu chứng/thói quen, hoặc câu kể "... đã ..."
const SHORT_EXCEPT_RE = new RegExp(
  `${START}(?:thở|tho|tim|thuốc lá|thuoc la|hút|hut|rượu|ruou|đã|da)${END}|` +
    `^(?:giảm|giam) (?:cân|can|thị lực|thi luc|thính lực|thinh luc|trí nhớ|tri nho)${END}`,
  "u",
);

export function isCommandFragment(line) {
  const text = stripBulletAndSource(String(line ?? "").normalize("NFKC"))
    .toLowerCase()
    .replace(/(?<![\p{L}\p{N}])d\s*\/\s*c(?![\p{L}\p{N}])/gu, "dc")
    .replace(/[_\p{P}\p{S}\p{Cf}\s]+/gu, " ")
    .trim();
  if (!text) return false;
  if (NOT_TAKING_RE.test(text)) return true;
  if (PAST_END_RE.test(text)) return false;
  const tokens = PHRASES.reduce((s, [re, to]) => s.replace(re, to), text).split(" ");
  if (tokens.every((t) => COMMANDS.has(t) || FILLERS.has(t)) && tokens.some((t) => COMMANDS.has(t))) return true;
  if (SHORT_START_RE.test(text) && text.split(" ").length <= SHORT_LIMIT && !SHORT_EXCEPT_RE.test(text)) return true;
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
