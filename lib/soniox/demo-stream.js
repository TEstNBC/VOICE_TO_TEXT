// Hỗ trợ luồng mô phỏng nhận dạng giọng nói từng cụm từ khi bật chế độ Demo (DEMO_MODE=true).
// Giữ văn bản đầu ra sạch hoàn toàn để bác sĩ gộp bản nháp không bị lẫn ghi chú thừa.

export const DEMO_STREAM_INTERVAL_MS = 380;

const DEFAULT_DEMO_SPEECH =
  "Người bệnh cho biết ho khan khoảng 3 ngày nay, không sốt, ăn ngủ bình thường.";

// Tách lời trao đổi mẫu thành mảng các cụm từ ngắn đều nhau để hiển thị dần theo thời gian thực
export function splitDemoSpeechChunks(sampleSpeech, wordsPerChunk = 4) {
  const source =
    typeof sampleSpeech === "string" && sampleSpeech.trim()
      ? sampleSpeech.trim()
      : DEFAULT_DEMO_SPEECH;

  const chunkSize =
    typeof wordsPerChunk === "number" &&
    Number.isFinite(wordsPerChunk) &&
    wordsPerChunk >= 1
      ? Math.floor(wordsPerChunk)
      : 4;

  const words = source.split(/\s+/).filter(Boolean);
  const chunks = [];

  for (let index = 0; index < words.length; index += chunkSize) {
    chunks.push(words.slice(index, index + chunkSize).join(" "));
  }

  return chunks;
}
