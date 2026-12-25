// Danh sách CHO PHÉP của nhãn phụ lục "chưa chắc". Chữ lạ có thể là tên người nên bị bỏ, thành "Dòng N".
// Không dùng danh sách chặn theo họ tên / chữ hoa vì luôn sót. Thêm nhãn mới thì thêm vào đây.

import { PI_MERIDIANS, TEMP_ZONES } from "../word-export/constants.js";

const SIDE = "(?:trái|phải|T\\s*/\\s*P|T|P)";
const METRIC = [
  "(?:HA|huyết\\s*áp|áp\\s*huyết)", "(?:nhịp\\s*(?:tim|mạch|thở)|mạch|HR)", "SpO[2₂]", "BMI", "cân\\s*nặng", "chiều\\s*cao",
  "(?:glucose|đường\\s*huyết)(?:\\s*(?:huyết|máu))?(?:\\s*(?:lúc đói|sau ăn|mao mạch))?", "pH(?:\\s*nước\\s*(?:tiểu|bọt))?", "nước\\s*(?:tiểu|bọt)\\s*pH",
  "(?:nhiệt(?:\\s*độ)?\\s*)?(?:trán|đầu|(?:lòng\\s*)?bàn\\s*(?:tay|chân)|tay|chân|bụng)", "nhiệt(?:\\s*độ)?", "(?:tay|chân|bên)",
  "(?:PI|PR)", "sóng(?:\\s*không\\s*đều)?", "phổi", "phế", "tâm\\s*bào", "(?:đại|đ\\.?)\\s*(?:tràng|trường)", "cơ\\s*tim", "tâm",
  "can\\s*[-–]?\\s*t[ỳì]", "dạ\\s*dày", "thận", "mật", "đởm",
  "tỳ", "bàng quang", "tiểu trường", "tam tiêu",
].join("|");
// Ngoặc chú thích chỉ được chứa số, ký hiệu, đơn vị, bên tay/chân và ghi chú kiểu mực; "(chị ...)" bị loại
const NOTE = "(?:\\((?:Ngón (?:cái|trỏ|giữa|áp út|út)|tay|chân|trái|phải|T|P|chuẩn|đo lại|lúc nghỉ|lần/phút|lần|nằm|ngồi|đứng|l/p|kg|cm|mg/dL|khi đói|lúc đói|sau ăn|khoanh đỏ|mũi tên|mực đỏ|mực xanh|mmHg|mmol/l|°C|[\\d\\s.,<>≤≥±–\\-/%:=])*\\))";
const METRIC_WITH_SIDE = `(?:${METRIC})(?:\\s*(?:tay|bên))?(?:\\s*${SIDE})?`;
// Cho phép ghi giờ đo: "HA T 8h30"
const HOUR = "(?:\\s+\\d{1,2}\\s*(?:h|g|giờ)\\s*(?:[0-5]\\d)?)?";
const METRIC_RE = new RegExp(`^${METRIC_WITH_SIDE}${HOUR}(?:\\s*${NOTE})?$`, "iu");

// Cụm cố định: đúng nhãn in trên phiếu (8 kinh, 3 vùng nhiệt) và tên kinh đồng nghĩa; chữ khác trong ngoặc vẫn bị loại
const phrase = (label) => label.toLowerCase().replace(/\s+/g, " ");
const FIXED = new Set([
  ...PI_MERIDIANS.map((item) => item.label), ...TEMP_ZONES.map((item) => item.label),
  "Phế (Phổi)", "Cơ tim (Tâm)", "Đại trường (đ.tràng)", "Tâm bào (TB)", "Mật (Đởm)",
].map(phrase));

// Tên mục trên phiếu và trong bản nháp (chỉ dùng làm nhãn đầu dòng)
const HEADING = [
  "lý do khám", "tiền sử", "triệu chứng(?: kèm)?", "(?:sắc |rêu |chất )?lưỡi", "ghi chú(?: bác sĩ| lề)?", "lưu ý", "ngày khám",
  "mạch lý", "định danh mạch(?: viết tay)?", "biểu đồ bộ mạch(?: trái| phải)?", "tóm lược(?: bệnh chứng)?",
  "nguyên nhân đến khám(?: & diễn biến)?", "đề nghị(?: / quý BN quan tâm)?", "quý BN quan tâm", "ưu tiên của BN",
  "(?:BS Việt-Y )?ưu tiên cắt nguy cơ", "năm sinh", "tuổi", "giới tính", "cao", "nặng", "thể trọng", "tổng quan",
  "chẩn đoán", "kết luận", "lời dặn", "HCH", "nước tiểu", "nước bọt", "vòng bụng",
  "tham chiếu(?: ghi trong nguồn)?", "tiêm (?:chủng|vaccin)", "ghi âm hội thoại",
  "lòng bàn tay(?: trái| phải)? - (?:lòng )?bàn chân(?: T/P| trái| phải)?",
].join("|");
const HEADING_RE = new RegExp(`^(?:${HEADING})(?:\\s*${NOTE})?$`, "iu");

// Tên xét nghiệm thường gặp. Viết tắt ngắn phân biệt hoa/thường để không nhầm với tên người
const LAB_CODE = [
  "WBC|RBC|HGB|Hb|HCT|PLT|MCV|MCH|MCHC|RDW|MPV|NEU|LYM|MONO|EOS|BASO|LEU|NIT|URO|PRO|BLO|SG|KET|BIL|GLU",
  "AST|ALT|SGOT|SGPT|GGT|HbA1c|HbA1C|HDL|LDL|HDL-C|LDL-C|eGFR|CRP|TSH|FT3|FT4|Na\\+|K\\+|Cl-",
].join("|");
const LAB_CODE_RE = new RegExp(`^(?:${LAB_CODE})(?: \\((?:${LAB_CODE})\\))?$`, "u");
const LAB_NAME = [
  "bạch cầu", "hồng cầu", "tiểu cầu", "huyết sắc tố", "hemoglobin", "hematocrit", "(?:HDL|LDL)[- ]?cholesterol",
  "cholesterol(?: toàn phần| TP)?", "triglycerid[es]?", "ur[eê]a?", "creatinine?(?: máu)?", "acid uric", "men gan (?:AST|ALT)",
  "protein(?: toàn phần)?", "albumin", "bilirubin(?: toàn phần)?", "canxi(?: toàn phần)?", "natri", "kali", "ferritin",
  "vitamin D(?: \\(25-OH\\))?", "độ nhớt máu", "CRP (?:định lượng|định tính)", "glucose (?:máu đói|lúc đói)",
].join("|");
const LAB_RE = new RegExp(`^(?:${LAB_NAME})(?: \\((?:${LAB_CODE})\\))?$`, "iu");

// Số thứ tự đầu nhãn: "1/ ", "2. ", "(a) "
const ORDER_RE = /^(?:\d{1,2}[/.)]|\([a-g]\))\s*/u;
const normalize = (label) => label.normalize("NFC").replace(ORDER_RE, "");
// "Ha" viết thường / không dấu có thể là tên người: chỉ nhận khi đi kèm tay T/P (viết hoa)
const HA_RE = /^[Hh]a(?![\p{L}])/u;
const HA_SIDE_RE = /^[Hh]a(?:\s+[Tt]ay)?\s+(?:T\s*\/\s*P|T|P)(?![\p{L}])/u;
const isShort = (label) => label.length <= 60 && (!HA_RE.test(label) || HA_SIDE_RE.test(label));
const isMetric = (text) => isShort(text) && (METRIC_RE.test(text) || FIXED.has(phrase(text)));

// Tên chỉ số / vùng nhiệt / kinh đã biết
export function isKnownMetric(label) {
  return isMetric(normalize(label));
}

// Mọi nhãn được phép hiện: chỉ số, tên mục của phiếu, tên xét nghiệm
export function isKnownLabel(label) {
  const text = normalize(label);
  return isMetric(text) || (isShort(text) && (HEADING_RE.test(text) || LAB_CODE_RE.test(text) || LAB_RE.test(text)));
}
