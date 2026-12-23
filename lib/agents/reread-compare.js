// Hàm thuần so sánh bản bác sĩ đã duyệt với bản A2/A3 đọc lại từ ảnh.
// Chỉ sinh cảnh báo đối chiếu, KHÔNG sửa hay ghi đè văn bản đã duyệt. Không log nội dung.
// Xuất compareHandwriting và compareLabItems.

const MAX_WARNINGS = 20;
const MAX_WARNING_LENGTH = 200;

// Một số: số nguyên, thập phân (5,6 hoặc 5.6) hoặc dạng a/b như 126/78
const NUMBER_PATTERN = /\d+(?:[.,]\d+)*(?:\/\d+(?:[.,]\d+)*)*/g;

// Cắt danh sách và từng chuỗi theo đúng giới hạn của contract
function limit(warnings) {
  return warnings.slice(0, MAX_WARNINGS).map((warning) => warning.slice(0, MAX_WARNING_LENGTH));
}

// Tiêu đề do client chèn khi ghép nhiều tệp: số thứ tự tệp không phải số liệu khám
const FILE_HEADER_PATTERN = /^[ \t]*===[ \t]*Tệp[ \t]+\d+[ \t]*===[ \t]*\r?$/gmu;

// Đưa một số về dạng chuẩn: 37,0 = 37.0 = 37. Giữ nguyên dạng hàng nghìn (250.000) và chuỗi nhiều dấu chấm
function normalizeNumber(raw) {
  const value = raw.replaceAll(",", ".");
  const parts = value.split(".");
  if (parts.length !== 2 || /^[1-9]\d{0,2}\.\d{3}$/.test(value)) return value;
  // Cắt số 0 cuối bằng vòng lặp để không bị chậm với chuỗi số rất dài
  let end = parts[1].length;
  while (end > 0 && parts[1][end - 1] === "0") end -= 1;
  return end > 0 ? `${parts[0]}.${parts[1].slice(0, end)}` : parts[0];
}

// Bỏ ngoặc đánh dấu chữ mờ: "[113?]" vẫn giữ số 113 để so; "[mờ?]", "[không rõ]" không có số nên tự bị bỏ qua
function cleanText(text) {
  if (typeof text !== "string") return "";
  return text
    .normalize("NFC")
    .replace(FILE_HEADER_PATTERN, "")
    .replace(/\[([^[\]]*)\?\]/g, " $1 ")
    .replace(/(\d)[ \t]*\/[ \t]*(?=\d)/g, "$1/")
    .trim();
}

// Lấy các số khác nhau trong văn bản, kèm vị trí xuất hiện đầu tiên
function extractNumbers(text) {
  const numbers = new Map();
  for (const match of text.matchAll(NUMBER_PATTERN)) {
    // a/b: chuẩn hóa riêng từng vế
    const value = match[0].split("/").map(normalizeNumber).join("/");
    if (!numbers.has(value)) numbers.set(value, match.index);
  }
  return numbers;
}

// Tối đa 3 từ đứng trước số, giúp bác sĩ tìm lại vị trí trên ảnh
function wordsBefore(text, index) {
  return text.slice(Math.max(0, index - 80), index).trim().split(/\s+/).slice(-3).join(" ");
}

export function compareHandwriting(approvedText, rereadText) {
  const approved = cleanText(approvedText);
  const reread = cleanText(rereadText);
  if (!approved || !reread) return [];

  const approvedNumbers = extractNumbers(approved);
  const rereadNumbers = extractNumbers(reread);
  const warnings = [];

  for (const [value, index] of rereadNumbers) {
    if (warnings.length >= MAX_WARNINGS) break;
    if (approvedNumbers.has(value)) continue;
    const context = wordsBefore(reread, index);
    const near = context ? ` (gần “${context}”)` : "";
    warnings.push(`Ảnh có số ${value.slice(0, 60)}${near}, văn bản duyệt không có`);
  }

  for (const value of approvedNumbers.keys()) {
    if (warnings.length >= MAX_WARNINGS) break;
    if (!rereadNumbers.has(value)) {
      warnings.push(`Văn bản duyệt có số ${value.slice(0, 60)}, ảnh đọc lại không thấy`);
    }
  }

  return limit(warnings);
}

// Khóa ghép tên chỉ số: bỏ dấu tiếng Việt, chữ thường, bỏ khoảng trắng
function nameKey(name) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .replace(/\s+/g, "");
}

// Gom theo tên; một tên có thể lặp nhiều dòng (vd đo hai lần) nên giữ cả danh sách giá trị
function groupItems(items) {
  const groups = new Map();
  if (!Array.isArray(items)) return groups;

  for (const item of items) {
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    if (!name) continue;
    const key = nameKey(name);
    const group = groups.get(key) ?? { name, values: [] };
    group.values.push(String(item.value ?? "").trim());
    groups.set(key, group);
  }
  return groups;
}

// Dạng so sánh: không phụ thuộc thứ tự dòng, khoảng trắng, dấu phẩy/chấm và số 0 thập phân thừa
function comparableValue(value) {
  return value
    .replace(/\s+/g, "")
    .replace(/\d+(?:[.,]\d+)*/g, normalizeNumber)
    .replace(/(\d)[.,](?!\d)/g, "$1");
}

function valueSignature(values) {
  return JSON.stringify(values.map(comparableValue).sort());
}

// Rút gọn từng phần để tên quá dài không đẩy mất giá trị khi cắt 200 ký tự
function showValues(values) {
  return values.map((value) => value || "trống").join("; ").slice(0, 50);
}

// approvedHasMoreFiles: bản duyệt gộp nhiều tệp nhưng chỉ đọc lại 1 ảnh, nên không báo "ảnh không thấy"
export function compareLabItems(approvedItems, rereadItems, { approvedHasMoreFiles = false } = {}) {
  const approved = groupItems(approvedItems);
  const reread = groupItems(rereadItems);
  const warnings = [];

  for (const [key, image] of reread) {
    if (warnings.length >= MAX_WARNINGS) break;
    const doctor = approved.get(key);
    if (!doctor) {
      warnings.push(`${image.name.slice(0, 60)}: ảnh có (${showValues(image.values)}), văn bản duyệt không có`);
    } else if (valueSignature(doctor.values) !== valueSignature(image.values)) {
      warnings.push(`${doctor.name.slice(0, 60)}: duyệt ${showValues(doctor.values)}, ảnh ${showValues(image.values)}`);
    }
  }

  for (const [key, doctor] of approved) {
    if (approvedHasMoreFiles || warnings.length >= MAX_WARNINGS) break;
    if (!reread.has(key)) {
      warnings.push(`${doctor.name.slice(0, 60)}: duyệt có (${showValues(doctor.values)}), ảnh không thấy`);
    }
  }

  return limit(warnings);
}
