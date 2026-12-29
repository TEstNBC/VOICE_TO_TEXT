// Các biểu thức chính quy (regex) và hằng số của bộ lọc PII và chẩn đoán/kê toa; tách khỏi pii-and-rx-guard.js để file gọn.
// Chỉ chứa dữ liệu mẫu thuần, không có logic.

export const MASKED_PII_TOKEN = "[đã ẩn thông tin định danh]";

export const CCCD_PATTERN = /(?<!\d)\d{12}(?!\d)/g;
// SĐT di động VN: sau 0 hoặc +84 phải có 2 chữ số đầu mạng [35789]\d theo nhóm chuẩn (không chạm ngày giờ lâm sàng)
export const VN_MOBILE_PHONE_PATTERN =
  /(?<!\d)(?:\+84[\s.-]?|0)[35789]\d(?:\d{7}|[\s.-]\d{3}[\s.-]\d{4}|\d[\s.-]\d{3}[\s.-]\d{3}|\d[\s.-]\d{2}[\s.-]\d{2}[\s.-]\d{2})(?!\d)/g;
// SĐT cố định VN: mã vùng 02x / +84 2x kèm 8–9 chữ số theo nhóm chuẩn
export const VN_LANDLINE_PHONE_PATTERN =
  /(?<!\d)(?:\+84[\s.-]?|0)2\d(?:\d{8,9}|[\s.-]\d{4}[\s.-]\d{4}|\d[\s.-]\d{3,4}[\s.-]\d{4})(?!\d)/g;
// Nhãn định danh dừng ở dấu chấm/phẩy/chấm phẩy/chấm than/gạch nối để không nuốt câu lâm sàng phía sau
export const LABELED_PII_PATTERN =
  /(?:Họ\s*(?:và\s*)?tên(?:\s*bệnh\s*nhân)?|Tên\s*bệnh\s*nhân|SĐT|Số\s*điện\s*thoại|Địa\s*chỉ)\s*:\s*[^\n,;.!|—–]+/gi;

// "Địa chỉ:" thường có dấu phẩy ngăn phường/quận/tỉnh nên phải chạy trước LABELED_PII_PATTERN
// và cho phép dấu phẩy, chỉ dừng ở xuống dòng/chấm/chấm phẩy/chấm than/gạch nối
export const ADDRESS_LABELED_PATTERN =
  /[Đđ]ịa\s*chỉ\s*:\s*[^\n;.!|—–]+/gu;

// Tên riêng viết hoa ngay sau "Bệnh nhân"/"Bệnh nhân:"/"Bệnh nhân là"/"BN:" (>= 2 từ viết hoa liền nhau)
// hoặc sau "tên là"/"họ tên là"; chỉ khớp khi theo sau là tên viết hoa nên "Bệnh nhân: nam 45 tuổi" được giữ nguyên
export const NAME_AFTER_PATIENT_PATTERN =
  /(?:(?:[Bb]ệnh\s*nhân|BN)\s*(?:[:：]|là)?\s+|(?:[Tt]ên|[Hh]ọ\s*tên)\s+là\s+)\p{Lu}\p{Ll}*(?:\s+\p{Lu}\p{Ll}*){1,3}/gu;
// "Địa chỉ" không có dấu ':' đi kèm số nhà hoặc tên riêng; cho phép dấu phẩy trong địa chỉ
export const ADDRESS_NO_COLON_PATTERN = /[Đđ]ịa\s*chỉ\s+(?=[\d\p{Lu}])[^\n;.!|—–]+/gu;
// Phần trước @ tối đa 64 ký tự (chuẩn email): để không giới hạn thì chuỗi dài không dấu cách làm regex chậm bậc hai, treo máy chủ
// Cho phép dấu cách quanh @ và dạng "a @ example . vn"; dấu chấm dính liền cuối câu ("b.vn. Ho") không bị nuốt từ sau
export const EMAIL_PATTERN = /[\w.+-]{1,64}[ \t]*@[ \t]*[\w-]+(?:\.[\w-]+|[ \t]+\.[ \t]+[\w-]+)+/g;

// Nhãn kết luận chẩn đoán hoặc kê toa mở đầu dòng (đã bỏ dấu tiếng Việt)
export const LEADING_CONCLUSION_PATTERN =
  /^(chan\s*doan|chuan\s*doan|ket\s*luan|theo\s*doi|nghi\s*ngo|nghi\s*nhieu|kha\s*nang\s*cao|ke\s*(?:don|toa)|(?:don|toa)\s*thuoc|phac\s*do|huong\s*(?:dieu\s*tri|xu\s*tri)|chi\s*dinh|de\s*xuat)\b/;

// Cụm kết luận chẩn đoán hoặc chỉ định thuốc nằm giữa câu (đã bỏ dấu tiếng Việt)
export const INLINE_DIAGNOSIS_RX_PATTERN =
  /\b(?:chan\s*doan|chuan\s*doan|ket\s*luan(?:\s*benh|\s*[:-])|theo\s*doi\s*[:-]|nghi\s*ngo\s+(?:mac|bi|benh|viem|nhiem|lao|suy|ung)|nghi\s*nhieu\s*den|kha\s*nang\s*cao\s*(?:mac|bi)|ke\s*(?:don|toa)|(?:don|toa)\s*thuoc|phac\s*do|(?:de\s*xuat|chi\s*dinh|khuyen\s*nghi|nen|can|bat\s*dau|goi\s*y|cho)\s*(?:dung|uong|tiem|truyen|thuoc|dieu\s*tri)|huong\s*(?:dieu\s*tri|xu\s*tri)|(?:benh\s*nhan|bi|mac|la|nghi|co\s*the\s*la)\s+(?:bi\s+|mac\s+)?(?:viem|lao|suy|ung\s*thu|tieu\s*duong|nhoi\s*mau|dot\s*quy|hen\s*phe\s*quan|thuong\s*han|sot\s*xuat\s*huyet|covid|gout|thieu\s*mau))\b/g;

// Ngữ cảnh phủ định (cùng vế) và tiền sử tự khai của bệnh nhân (cùng câu)
export const NEGATION_CONTEXT_PATTERN = /\b(?:khong|chua)\b/;
export const HISTORY_CONTEXT_PATTERN =
  /\b(?:tien\s*su|tuyen\s*truoc|truoc\s*day|ho\s*so\s*cu|thuoc\s*cu|dang\s*dung|dang\s*uong|tu\s*mua|tai\s*nha|o\s*nha|quen\s*mang)\b/;

// Lời bệnh nhân tự khai: được miễn cả khi nơi gọi KHÔNG đưa dữ liệu nguồn (A5), trừ khi vế đó có ý kê thêm
export const SELF_REPORT_PATTERN = /\b(?:tien\s*su|truoc\s*day|ho\s*so\s*cu|thuoc\s*cu|dang\s*dung|dang\s*uong|tu\s*mua|tu\s*khai)\b/;
export const NEW_ORDER_PATTERN =
  /\b(?:ke|toa|nen|tang|them|chuyen\s*sang|tiep\s*tuc|cho|doi|hay|phai|can|thi|bac\s*si|bs|tu\s*nay|tu\s*mai|se|de\s*nghi|len|nang|yeu\s*cau)\b/;

// Từ khóa cấm xuất hiện trong tiêu đề mục in hoa
export const BLOCKED_HEADING_PATTERN =
  /\b(?:chan\s*doan|chuan\s*doan|ket\s*luan|ke\s*(?:don|toa)|(?:don|toa)\s*thuoc|phac\s*do|dieu\s*tri|xu\s*tri|chi\s*dinh|de\s*xuat|nghi\s*ngo|ho\s*(?:va\s*)?ten|benh\s*nhan|so\s*dien\s*thoai|sdt|dia\s*chi|cccd)\b/;
