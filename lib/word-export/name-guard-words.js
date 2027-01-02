// Danh sách họ người Việt tách 2 nhóm (rõ ràng / trùng từ thường), tên đệm có dấu, từ lâm sàng và xưng hô.
// Tất cả so CÓ DẤU ở chữ thường NFC (HỒ khác HO, LÝ khác LY, TRẦN khác TRÁN, ĐỖ khác ĐO, ĐỒNG khác ĐÔNG).

import { MEDICAL_ABBREVIATIONS } from "../merge/honorific-name-mask.js";

// Nhóm 1: Họ rõ ràng, ít trùng từ lâm sàng/từ thường (nhãn yếu chỉ cần >= 2 từ)
export const CLEAR_SURNAMES = new Set(
  (
    "nguyễn trần lê phạm huỳnh phan võ vũ đặng bùi đỗ hồ ngô đinh đoàn trịnh " +
    "quách kiều khuất doãn ngụy trương"
  ).split(" "),
);

// Nhóm 2: Họ trùng từ thường hoặc không chắc (nhãn yếu cần >= 3 từ và từ thứ 2 là tên đệm có dấu)
export const AMBIGUOUS_SURNAMES = new Set(
  (
    "cao đồng dương lâm lưu lý quản từ thông tiêu thái thân mai giang hồng hoàng hà la yên " +
    "chu châu kim ngân phương quế trang đào tô tạ triệu đàm tăng trầm bạch " +
    "văn lò diệp lương quảng khúc lại lăng lục mã mạc mẫn nhữ ninh ông phí phó " +
    "thạch thang thiều thọ thôi tôn trà ứng uông vi viên vĩnh xà xuân " +
    "hứa đậu điền điêu cù cung giáp hàn liễu lư lữ nhâm nông " +
    "phùng tống vương khương nghiêm khổng chử âu bành đới nhan ngưu tiết sầm lô lù giàng vàng sùng thào quàng cầm"
  ).split(" "),
);

// Tổng hợp đầy đủ họ người Việt có dấu
export const VIET_SURNAMES = new Set([...CLEAR_SURNAMES, ...AMBIGUOUS_SURNAMES]);

// Tên đệm có dấu dùng để xác thực cụm 3+ từ khi nhãn yếu đi với họ trùng từ thường
export const MIDDLE_NAMES = new Set(
  (
    "văn thị đức ngọc minh hữu đình quang xuân thanh công bá gia bảo anh tuấn " +
    "thu kim mỹ bích hoài thùy thúy diệu hồng lan phương"
  ).split(" "),
);

// Từ thứ hai "Văn"/"Thị" (sau một họ) là dấu hiệu chắc chắn của tên người
export const VAN_THI_WORDS = new Set(["văn", "thị"]);

// Cụm bắt đầu bằng "thị" là thuật ngữ lâm sàng, không được coi là tên đệm "Thị"
export const NON_NAME_THI_PAIRS = new Set(["thị lực", "thị giác", "thị trường"]);

// Cặp hai từ đầu (có dấu, chữ thường) trùng họ nhưng là từ thường, không phải tên người
export const NON_NAME_PAIRS = new Set([
  "hồ sơ", "phạm vi", "huỳnh quang", "phan tả", "đinh lăng", "đinh râu", "đinh nhọt",
  "trương lực", "trương nở", "trương phình", "trương tĩnh",
  "đinh nội", "đinh nẹp", "đinh vít", "đinh ốc", "đinh kirschner",
  "phạm phòng", "phạm pháp", "phạm quy", "phạm lỗi", "phạm tội",
  "ngô thù", "ngô độc", "võ vàng", "lê lết", "bùi nhùi", "trần truồng", "huỳnh liên",
  "lưu kim", "lưu hồng", "cao kim", "đồng kim",
]);

// Ký tự khoảng trắng ngang, dấu ngăn và dấu ngoặc/nháy mở dùng cho bộ đọc nhãn
export const HSPACE_CHARS = new Set([" ", "\t", "\u00a0", "\u202f", "\u2003", "\u2009", "\u200b"]);
export const SEP_PUNCT_CHARS = new Set([":", "：", "=", "-", "–", "—", ".", ",", "/"]);
export const OPEN_WRAP_CHARS = new Set(["(", "[", '"', "'", "“", "‘", "«"]);

const HS = "[ \\t\\u00a0\\u202f\\u2003\\u2009\\u200b]+";
const BN_TOKEN = "(?:bn|b\\/n)";
const PATIENT_SUFFIX = `(?:${HS}(?:người${HS}bệnh|bệnh${HS}nhân|${BN_TOKEN}))`;
const STRONG_LABEL_PART = `họ${HS}(?:và${HS})?tên${PATIENT_SUFFIX}?|tên${PATIENT_SUFFIX}`;
const WEAK_LABEL_PART = `tên|người${HS}bệnh|bệnh${HS}nhân|${BN_TOKEN}`;
const RELATIVE_LABEL_PART = `người${HS}(?:nhà|thân|đưa${HS}đến|liên${HS}hệ)|thân${HS}nhân`;
const CAP_PART = "(?:\\p{Lu}\\p{Ll}+|\\p{Lu}+)";

// Nhóm 1 là nhãn mạnh, nhóm 2 là nhãn yếu bệnh nhân, nhóm 3 là nhãn yếu người nhà (cho phép từ quan hệ); không phân biệt hoa thường
export const LABEL_RE = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}])(?:(${STRONG_LABEL_PART})|(${WEAK_LABEL_PART})|(${RELATIVE_LABEL_PART}))(?![\\p{L}\\p{M}\\p{N}])`,
  "giu",
);
export const LA_CONNECTOR_RE = /là(?![\p{L}\p{M}\p{N}])/iyu;
export const VA_CONNECTOR_RE = /và(?![\p{L}\p{M}\p{N}])/iyu;
export const PLAIN_WORD_RE = /[\p{L}\p{M}]+(?![\p{L}\p{M}\p{N}])/yu;
export const CASE_CODE_RE = /(?:CA|HS)-\d/iy;
export const LOWER_START_RE = /\p{Ll}/yu;
// Nhận Hoa chữ đầu (Nguyễn), IN HOA (NGUYỄN), chữ đơn (Ý, Y), viết tắt (V., Đ.V.Hùng) và gạch nối (Văn-Giả)
export const NAME_TOKEN_RE = new RegExp(
  `(?:(?:\\p{Lu}\\.){1,3}${CAP_PART}?|${CAP_PART}(?:-${CAP_PART}){0,2})(?![\\p{L}\\p{M}\\p{N}])`,
  "yu",
);
export const SINGLE_INITIAL_DOT_RE = /^\p{Lu}\.$/u;
export const SINGLE_LETTER_RE = /^\p{Lu}$/u;

// Từ xưng hô được phép chen một từ giữa nhãn và tên (ví dụ "Người bệnh nam Nguyễn Văn Giả")
export const HONORIFIC_WORDS = new Set([
  "nam", "nữ", "ông", "bà", "anh", "chị", "cô", "chú", "bác", "em", "cháu",
]);

// Từ chỉ quan hệ một chữ và hai chữ được phép đứng trước tên sau nhãn người nhà ("Người nhà: anh trai Nguyễn Văn Giả")
export const KINSHIP_WORDS = new Set([
  "con", "vợ", "chồng", "mẹ", "bố", "ba", "cha", "anh", "chị", "em", "cháu", "ông", "bà",
]);
export const TWO_WORD_KINSHIPS = new Set([
  "con trai", "con gái", "con dâu", "con rể",
  "anh trai", "chị gái", "em trai", "em gái",
  "cháu nội", "cháu ngoại",
  "mẹ ruột", "mẹ vợ", "mẹ chồng",
  "bố ruột", "bố vợ", "bố chồng",
  "ông nội", "ông ngoại", "bà nội", "bà ngoại",
]);

// Từ lâm sàng, phủ định, triệu chứng, cơ quan và nhãn hành chính không phải tên người (chữ thường NFC).
// Không đưa họ/tên riêng phổ biến như Cao, Lý, Từ, Đình, Thư, Bình, Dương, Đông, Kỳ, Khoa, Quang...
export const CLINICAL_WORDS = new Set([
  ...[...MEDICAL_ABBREVIATIONS].map((w) => w.toLowerCase()),
  ...(
    "không chưa chẳng trống rõ có chối do đang đã bị được nên phải ngừng bỏ hạn theo dõi nguồn khác " +
    "dị nhập khai năm địa mã " +
    "ít nhiều kém nhẹ nặng hơi rất quá hay hoặc và nhưng với " +
    "đau sốt ho khan khó thở mệt mỏi chóng mặt đầu ngủ mất tê bì sưng phù ngứa nôn buồn lạnh nóng rét run " +
    "vã mồ hôi nhức buốt rát tức ngực bụng lưng gối vai gáy cổ tay chân mắt tai mũi họng răng miệng lưỡi da " +
    "tóc móng tiểu đái tháo táo bón chảy trĩ loét trào ngược ợ đắng chua khát chán ăn sụt tăng giảm rối loạn " +
    "thiếu thừa yếu liệt co giật ngất hồi hộp ù mờ máu mỡ đờm mủ dịch nhầy nhợt tím tái đỏ " +
    "viêm suy ung thai tiền sử bệnh chứng triệu chẩn đoán điều trị khám xét nghiệm thuốc huyệt phác đồ đơn " +
    "huyết áp mạch tim gan phổi thận nhịp nhiệt nước bọt phân " +
    "toa liều uống tiêm truyền đo tuổi giới cân trạng trầm nhược hư thấp đàm ứ trệ tỳ phế " +
    "đởm bàng tràng dạ dày mật tụy lách não tủy khớp xương cột sống đĩa đệm gân hạch tuyến hô hấp " +
    "tiết niệu thần kinh cấp mạn hen xơ sỏi gút gout lao cúm béo phì nhồi đột quỵ thoái thoát nén gói ống " +
    "chai ngày tháng giờ phút lần mục bảng phiếu kết chỉ số tham trong ngoài trên dưới trái phải trước " +
    "sau ra vào lên xuống đến tại về cho của khi lúc " +
    "pi pr hr spo2 ecg ct mri bs ybs bn hsba kcb bhyt cccd sđt stt wbc rbc hgb plt hba1c ast alt ggt ldl hdl tsh ft4 crp egfr ph"
  ).split(" "),
]);
