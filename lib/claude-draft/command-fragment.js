// T152: nhận ra dòng chỉ mang y lệnh bị tách rời ("Ngưng", "Tự ngưng", "Ngưng thuốc sau:", "... rồi dừng").
// Chỉ dùng để bỏ dòng ĐƯỢC CỨU (chỉ còn nhờ phần nới "tăng <tên bệnh>") đứng cách dòng đó tối đa 2 dòng.

import { stripBulletAndSource } from "./draft-line-filter.js";

const words = (text) => new Set(text.split(" "));
// Gồm cả dạng gõ không dấu
const COMMANDS = words(
  "ngưng ngừng ngung dừng dung dùng stop thôi thoi cắt cat bỏ bo giảm giam tăng tang đổi doi chuyển chuyen " +
    "thay thêm them bớt bot hạ ha phối phoi kết ket không khong",
);
// Từ đi kèm y lệnh: dòng chỉ gồm COMMANDS + FILLERS (và có ít nhất một COMMANDS) là mảnh y lệnh
const FILLERS = words(
  "tự tu tạm tam điều dieu chỉnh chinh liều lieu thuốc thuoc uống uong hẳn han ngay hết het toàn toan bộ bo các cac " +
    "này nay đó do sau đây day trên tren từ mai hôm hom ngày bằng bang sang với voi hợp hop lại lai tiếp tiep " +
    "bn bệnh benh nhân nhan bác bac sĩ si dặn dan khuyên khuyen đã da sẽ se cần can nên nen hãy y lệnh lenh",
);

const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
// Dòng KẾT THÚC bằng y lệnh ("... nên tự ngưng", "... đổi sang"); "đang dung" gõ không dấu không tính
const ENDS_WITH_COMMAND_RE = new RegExp(
  `${START}(?:ngưng|ngừng|ngung|dừng|(?<!đang |dang )dung|stop|thôi|thoi|(?:đổi|doi|chuyển|chuyen) sang|thay (?:bằng|bang)|` +
    "(?:tăng|tang|giảm|giam) (?:liều|lieu)|(?:phối|phoi|kết|ket) (?:hợp|hop)(?: (?:với|voi))?|(?:không|khong) (?:dùng|dung)|" +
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

export function isCommandFragment(line) {
  const text = stripBulletAndSource(String(line ?? "").normalize("NFKC"))
    .toLowerCase()
    .replace(/[_\p{P}\p{S}\p{Cf}\s]+/gu, " ")
    .trim();
  if (!text) return false;
  const tokens = text.split(" ");
  if (tokens.every((t) => COMMANDS.has(t) || FILLERS.has(t)) && tokens.some((t) => COMMANDS.has(t))) return true;
  return ENDS_WITH_COMMAND_RE.test(text) || STARTS_WITH_COMMAND_RE.test(text);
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
