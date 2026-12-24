// Đọc ngày khám từ các nguồn ĐÃ QUA maskResidualPii. CHỈ NHẬN dạng ghi rõ ràng, còn lại để trống:
// điền sai ngày tệ hơn để bác sĩ tự điền. Không bao giờ tự lấy ngày hôm nay.

// d/m/y (cùng một dấu), y-m-d, hoặc "d tháng m năm y"
// sep = số thứ tự nhóm bắt dấu ngăn cách trong biểu thức dùng nó
const datePattern = (sep) => String.raw`(?:\d{1,2}([\/.\-])\d{1,2}${"\\" + sep}\d{4}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2} tháng \d{1,2} năm \d{4})`;
const TIME = String.raw`(?:\d{1,2}(?::\d{2}|h(?:\d{2})?))`;
const WEEKDAY = String.raw`(?:thứ (?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ nhật)`;
const BULLET = String.raw`(?:[\-*•+] ?)?(?:\(viết tay\) ?)?`;
// Mệnh đề phải khớp TRỌN VẸN: thừa bất kỳ chữ nào cũng không nhận
const FULL_CLAUSE_RE = new RegExp(
  `^${BULLET}ngày khám(?: bệnh)?(?: ?(?:[:=|\\-–]|là(?!\\p{L})))? ?(?:${TIME} )?(?:${WEEKDAY} )?(?:hôm nay ?)?(?:là )?(?:ngày )?(${datePattern(2)})(?: ?(?:- ?|lúc )?\\(?(?:${TIME}|${WEEKDAY})\\)?)?$`,
  "iu",
);
const ANY_DATE_RE = new RegExp(datePattern(1), "giu");
const LABEL_RE = /ngày khám/iu;
// "Ngày khám trước/lại/tiếp theo", "Hẹn ngày khám" là trường khác: bỏ qua, không làm mất ngày khám ghi rõ ở chỗ khác
const OTHER_LABEL_RE = /ngày khám (?:bệnh )?(?:lần )?(?:trước|lại|tiếp theo|sau|gần nhất)(?!\p{L})|hẹn ngày khám/iu;

// Trường hành chính được phép đứng trước ngày khám trên cùng dòng (phải có giá trị đi kèm)
const ADMIN_RE = new RegExp(
  `^${BULLET}(?:\\[đã ẩn thông tin định danh\\]$|(?:mã ca|mã hồ sơ|họ (?:và )?tên|tên bệnh nhân|giới tính|giới|tuổi|ngày sinh|năm sinh|phòng|giờ khám|chuyên khoa)(?!\\p{L}|[\\/\\-]| ?- ) ?[:=]? ?[^?]{1,40}$)`,
  "iu",
);
// Mệnh đề ngay sau là chú thích phủ nhận chính ngày đó
const NOTE_AFTER_RE = /^[\s\-–—(\[>→*]*(?:\?|(?:(?:đây |đó )?là |(?:bệnh nhân|bn) báo )?(?:(?:sai|nhầm|hủy|huỷ|sửa|đã (?:hủy|huỷ|sửa)|không đúng|không phải|(?:của )?lần (?:khám )?trước|khám cũ|cũ|chưa rõ|chưa chắc|không rõ|dự kiến|ước chừng|ngày hẹn|lịch hẹn)(?!\p{L})))/iu;
// Ngày đứng trơ (có thể kèm "và", "hoặc", "->")
const BARE_DATE_RE = /^[\s\-–—(>→]*(?:(?:và|hoặc|hay|đến) )?(?:ngày )?(\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?)\)?$/iu;
// Cụm chỉ rõ cả khối đang nói về lần khám khác hoặc lịch hẹn
const OTHER_BLOCK_RE = /(?<!\p{L})(?:lần khám (?:trước|gần nhất)|lần trước|đợt khám trước|khám cũ|kết quả cũ|phiếu hẹn|giấy hẹn|lịch hẹn|lịch tái khám)(?!\p{L})|^[\-*•+ ]*(?:hẹn|(?:hẹn|lịch(?: hẹn)?) (?:tái khám|khám lại|lần sau)(?: \([^)]*\))?|(?:hồ sơ|đơn thuốc|toa|giấy ra viện) cũ) ?:?$/iu;

// Đổi sang dd/mm/yyyy; trả "" nếu không có trên lịch hoặc năm ngoài 2020–2099
function toRealDate(raw) {
  const parts = raw.match(/\d+/g).map(Number);
  const [d, m, y] = /^\d{4}/.test(raw) ? parts.reverse() : parts;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 2020 || y > 2099 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "";
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

// Gom khoảng trắng, liền dấu "/" và bỏ dấu phẩy nằm bên trong một ngày ("Thứ Năm, ...", "tháng 12, năm")
function cleanLine(line) {
  return line
    .replace(/\*\*/g, "")
    // Nhãn do bước đọc chữ viết tay chèn vào, không phải nội dung phiếu
    .replace(/[([](?:viết tay|mực (?:đỏ|xanh)|khoanh đỏ)[)\]]/giu, " ")
    .replace(/\s+/g, " ")
    .replace(/^ ?(?:#+|\d{1,2}[.)/]) (?=\p{L})/u, "")
    .replace(/(\d) ?\/ ?(?=\d)/g, "$1/")
    .replace(new RegExp(`(${WEEKDAY}) ?,`, "giu"), "$1")
    .replace(new RegExp(`(ngày khám(?: bệnh)? ?[:=]? ?${TIME}) ?[,\\-–] ?(?=\\d|ngày|thứ)`, "giu"), "$1 ")
    .replace(/(tháng \d{1,2}) ?,(?= ?năm)/giu, "$1")
    .replace(/(ngày khám(?: bệnh)?) ?\| ?/giu, "$1: ")
    .trim();
}

// Xét một dòng, đi lần lượt từng mệnh đề (không quét lại phần đã qua)
function readLine(line, found, rejected) {
  let lineHasOtherVisit = false;
  for (const segment of line.split("|")) {
    const clauses = segment.split(/;|(?<!\d)[.,]|[.,](?!\d)/).map((c) => c.trim()).filter(Boolean);
    let onlyAdminBefore = true;
    clauses.forEach((clause, i) => {
      if (LABEL_RE.test(clause) && !OTHER_LABEL_RE.test(clause)) {
        const date = toRealDate(clause.match(FULL_CLAUSE_RE)?.[1] ?? "0/0/0");
        const next = clauses[i + 1] ?? "";
        const bare = next.match(BARE_DATE_RE)?.[1];
        if (!date || NOTE_AFTER_RE.test(next) || (bare && toRealDate(bare) !== date)) {
          for (const [other] of clause.matchAll(ANY_DATE_RE)) rejected.add(toRealDate(other));
          if (bare) rejected.add(toRealDate(bare));
        } else if (onlyAdminBefore && !lineHasOtherVisit) found.add(date);
      }
      onlyAdminBefore &&= ADMIN_RE.test(clause) || FULL_CLAUSE_RE.test(clause);
      lineHasOtherVisit ||= OTHER_BLOCK_RE.test(clause);
    });
  }
}

// Gom ngày khám từ mọi nguồn; để trống nếu khác nhau hoặc có mệnh đề "Ngày khám" bị loại mang ngày khác
export function extractExamDate(texts = []) {
  const [found, rejected] = [new Set(), new Set()];
  for (const raw of texts) {
    let linesSinceOther = Infinity; // số dòng tính từ cụm "lần khám khác" gần nhất trong cùng khối
    for (const rawLine of String(raw ?? "").normalize("NFC").split(/\r?\n/)) {
      const line = cleanLine(rawLine);
      if (!line) {
        linesSinceOther = Infinity;
        continue;
      }
      linesSinceOther += 1;
      // Dòng nằm dưới tiêu đề lần khác: bỏ hẳn, tối đa 5 dòng
      if (linesSinceOther > 5) readLine(line, found, rejected);
      if (OTHER_BLOCK_RE.test(line)) linesSinceOther = 0;
    }
  }
  rejected.delete("");
  const [date] = found;
  return found.size === 1 && [...rejected].every((other) => other === date) ? date : "";
}
