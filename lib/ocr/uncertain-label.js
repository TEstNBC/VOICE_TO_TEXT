// Nhãn gần thẻ chưa chắc nhất. Chỉ nhận tên chỉ số / vùng nhiệt / tay / kinh ĐÃ BIẾT: chữ lạ có thể là tên người.

const SIDE = "(?:trái|phải|T|P)";
const NAME = [
  "(?:HA|huyết\\s*áp|áp\\s*huyết)", "(?:nhịp\\s*(?:tim|mạch|thở)|mạch|HR)", "SpO[2₂]", "BMI", "cân\\s*nặng", "chiều\\s*cao",
  "(?:glucose|đường\\s*huyết)(?:\\s*(?:huyết|máu))?", "pH(?:\\s*nước\\s*(?:tiểu|bọt))?", "nước\\s*(?:tiểu|bọt)\\s*pH",
  "(?:nhiệt(?:\\s*độ)?\\s*)?(?:trán|đầu|(?:lòng\\s*)?bàn\\s*(?:tay|chân)|tay|chân|bụng)", "nhiệt(?:\\s*độ)?", "(?:tay|chân|bên)",
  "(?:PI|PR)", "sóng(?:\\s*không\\s*đều)?", "phổi", "phế", "tâm\\s*bào", "(?:đại|đ\\.?)\\s*(?:tràng|trường)", "cơ\\s*tim", "tâm",
  "can\\s*[-–]?\\s*t[ỳì]", "dạ\\s*dày", "thận", "mật", "đởm",
].join("|");
// Tên chỉ số, có thể kèm "tay trái/phải" và một chú thích trong ngoặc
const KNOWN_RE = new RegExp(`^(?:${NAME})(?:\\s*(?:tay|bên))?(?:\\s*${SIDE})?(?:\\s*\\([^()]{0,30}\\))?$`, "iu");
// Nhãn chung chung cần nói rõ của tay / kinh nào (SpO2, nhịp thở không đo theo tay)
const SHARED_RE = /^(?:nhịp\s*(?:tim|mạch)|mạch|HR|HA|huyết\s*áp|áp\s*huyết|PI|PR|sóng)(?![\p{L}\p{N}])/iu;
const SIDE_LABEL_RE = /(?<![\p{L}])(?:trái|phải|T|P)$/iu;
const ARM_RE = /^(?:tay|bên|HA|huyết\s*áp|áp\s*huyết|trái|phải|T|P)(?![\p{L}])/iu;

const clean = (label) => label.replace(/\(viết tay\)/giu, "").replace(/^\s*[-*•]\s*/, "").trim();
// Mọi nhãn đã biết trong phần đứng trước thẻ: "xxx:" hoặc cả ô chỉ là tên ("Cơ tim | ...")
const knownLabels = (prefix) => prefix.split(/[|;]|[,./](?!\d)/)
  .map((part) => clean(part.includes(":") ? part.slice(0, part.indexOf(":")) : part))
  .filter((label) => KNOWN_RE.test(label) || /^(?:trái|phải|T|P)$/iu.test(label));

// "HA T: 120/80, mạch: [84?]": ghép nhãn chủ. Lấy tay gần nhất vì một dòng có thể ghi cả hai tay; không có thì lấy nhãn đầu dòng
function withOwner(near, prefix) {
  if (!SHARED_RE.test(near)) return near;
  const owners = knownLabels(prefix).slice(0, -1);
  const nearHasSide = SIDE_LABEL_RE.test(near);
  const sided = nearHasSide ? undefined : owners.findLast((label) => SIDE_LABEL_RE.test(label) && ARM_RE.test(label));
  const first = owners[0];
  const owner = sided ?? (first && !SHARED_RE.test(first) && !(nearHasSide && SIDE_LABEL_RE.test(first)) ? first : "");
  return owner ? `${owner} · ${near}` : near;
}

// Nhãn gần nhất trong cùng ô "|"; không phải tên đã biết thì trả "" để nơi gọi dùng nhãn đầu dòng
export function nearestLabel(prefix) {
  const cell = prefix.split("|").at(-1);
  const colonIdx = cell.lastIndexOf(":");
  if (colonIdx <= 0) return "";
  const label = clean(cell.slice(0, colonIdx).split(/[;,./](?!\d)/).at(-1));
  return KNOWN_RE.test(label) ? withOwner(label, prefix) : "";
}
