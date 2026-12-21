// Hàm thuần cho văn bản lời trao đổi: đếm người nói, tạo tên tệp .txt an toàn và tóm tắt theo người nói.
// Không gọi mạng, không ghi đĩa phía server. Việc tải xuống chỉ diễn ra trên trình duyệt của bác sĩ.

const SPEAKER_LABEL_RE = /\[Người nói ([^\]\n]{1,32})\]:/g;

// Đếm số người nói khác nhau dựa trên nhãn [Người nói X] đã được gắn trong văn bản
export function countSpeakers(text) {
  const labels = new Set();
  for (const match of String(text ?? "").matchAll(SPEAKER_LABEL_RE)) {
    labels.add(match[1].trim());
  }
  return labels.size;
}

// Tóm tắt số lượt nói và số từ của từng người nói (theo thứ tự xuất hiện đầu tiên)
export function summarizeSpeakers(text) {
  const source = String(text ?? "");
  const stats = new Map();
  const matches = [...source.matchAll(SPEAKER_LABEL_RE)];
  matches.forEach((match, index) => {
    const label = match[1].trim();
    const start = match.index + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1].index : source.length;
    const words = source.slice(start, end).trim().split(/\s+/).filter(Boolean).length;
    const current = stats.get(label) ?? { label, turns: 0, words: 0 };
    current.turns += 1;
    current.words += words;
    stats.set(label, current);
  });
  return [...stats.values()];
}

// Tên tệp .txt theo thời điểm, không chứa mã ca hay tên người bệnh (chỉ ngày giờ)
export function buildTranscriptFileName(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `loi-trao-doi-${stamp}.txt`;
}
