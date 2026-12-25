// Nhãn gần thẻ chưa chắc nhất. Chỉ nhận tên chỉ số / vùng nhiệt / tay / kinh ĐÃ BIẾT: chữ lạ có thể là tên người.

import { isKnownMetric } from "./uncertain-known-labels.js";

// Nhãn chung chung cần nói rõ của tay / kinh nào (SpO2, nhịp thở không đo theo tay)
const SHARED_RE = /^(?:nhịp\s*(?:tim|mạch)|mạch|HR|HA|huyết\s*áp|áp\s*huyết|PI|PR|sóng)(?![\p{L}\p{N}])/iu;
const SIDE_LABEL_RE = /(?<![\p{L}])(?:trái|phải|T|P)$/iu;
const ARM_RE = /^(?:tay|bên|HA|huyết\s*áp|áp\s*huyết|trái|phải|T|P)(?![\p{L}])/iu;

const clean = (label) => label.replace(/\(viết tay\)/giu, "").replace(/^\s*[-*•]\s*/, "").trim();
// Không tách ở dấu "." "/" nằm trong ngoặc ngắn ("(N.trỏ)", "(lần/phút)") hay trong "Đ.tràng"
const PROTECTED_RE = /\([^()]{0,40}\)|(?<![\p{L}])[Đđ]\.(?=\s*tr[àư])/gu;
function splitLabels(text, separatorRe) {
  const masked = text.replace(PROTECTED_RE, (hit) => "_".repeat(hit.length));
  const parts = [];
  let start = 0;
  for (const hit of masked.matchAll(separatorRe)) {
    parts.push(text.slice(start, hit.index));
    start = hit.index + hit[0].length;
  }
  parts.push(text.slice(start));
  return parts;
}

// Mọi nhãn đã biết trong phần đứng trước thẻ: "xxx:" hoặc cả ô chỉ là tên ("Cơ tim | ...")
const knownLabels = (prefix) => splitLabels(prefix, /[|;]|[,./](?!\d)/g)
  .map((part) => clean(part.includes(":") ? part.slice(0, part.indexOf(":")) : part))
  .filter((label) => isKnownMetric(label) || /^(?:trái|phải|T|P)$/iu.test(label));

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
  const label = clean(splitLabels(cell.slice(0, colonIdx), /[;,./](?!\d)/g).at(-1));
  return isKnownMetric(label) ? withOwner(label, prefix) : "";
}
