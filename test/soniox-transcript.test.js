// Kiểm thử tự động cho cấu hình Soniox, bộ ghép văn bản thời gian thực và tách cụm Demo.
// Đảm bảo không nhân đôi chữ, tách đúng nhãn người nói và giữ nguyên câu đang nói dở khi rớt mạng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildSonioxStartConfig } from "../lib/soniox/constants.js";
import { createTranscriptAssembler } from "../lib/soniox/transcript-assembler.js";
import { splitDemoSpeechChunks } from "../lib/soniox/demo-stream.js";

describe("Soniox config, transcript assembler & demo stream", () => {
  test("buildSonioxStartConfig trả đúng model stt-rt-v6, gợi ý vi/en và tách người nói", () => {
    // context (T128) có test riêng ở t128-tu-vung-y-khoa.test.js
    const { context, ...config } = buildSonioxStartConfig();
    assert.ok(context);
    assert.deepEqual(config, {
      model: "stt-rt-v6",
      audio_format: "auto",
      language_hints: ["vi", "en"],
      enable_speaker_diarization: true,
    });
  });

  test("ghép token non-final liên tiếp rồi chốt final mà không nhân đôi chữ", () => {
    const assembler = createTranscriptAssembler();

    const step1 = assembler.ingestResponse({
      tokens: [{ text: "Xin", is_final: false }],
    });
    assert.equal(step1, "Xin");

    const step2 = assembler.ingestResponse({
      tokens: [
        { text: "Xin", is_final: false },
        { text: " chào", is_final: false },
      ],
    });
    assert.equal(step2, "Xin chào");

    const step3 = assembler.ingestResponse({
      tokens: [
        { text: "Xin", is_final: true },
        { text: " chào", is_final: true },
        { text: " bác", is_final: false },
      ],
    });
    assert.equal(step3, "Xin chào bác");

    const step4 = assembler.ingestResponse({
      tokens: [
        { text: " bác", is_final: true },
        { text: " sĩ.", is_final: true },
      ],
    });
    assert.equal(step4, "Xin chào bác sĩ.");
  });

  test("tự động chèn nhãn [Người nói 1] và [Người nói 2] khi đổi người nói", () => {
    const assembler = createTranscriptAssembler();

    const turn1 = assembler.ingestResponse({
      tokens: [
        { text: "Chào", is_final: true, speaker: 1 },
        { text: " bác.", is_final: true, speaker: 1 },
      ],
    });
    assert.equal(turn1, "[Người nói 1]: Chào bác.");

    // Cụm tạm thời chuyển sang người nói 2 cũng hiển thị nhãn rõ ràng
    const turn2Pending = assembler.ingestResponse({
      tokens: [
        { text: " Tôi", is_final: false, speaker: 2 },
        { text: " ho", is_final: false, speaker: 2 },
      ],
    });
    assert.equal(turn2Pending, "[Người nói 1]: Chào bác.\n[Người nói 2]: Tôi ho");

    // Chốt cụm người nói 2 không bị lặp lại nhãn
    const turn2Final = assembler.ingestResponse({
      tokens: [
        { text: " Tôi", is_final: true, speaker: 2 },
        { text: " ho", is_final: true, speaker: 2 },
        { text: " 3 ngày.", is_final: true, speaker: 2 },
      ],
    });
    assert.equal(
      turn2Final,
      "[Người nói 1]: Chào bác.\n[Người nói 2]: Tôi ho 3 ngày."
    );
  });

  test("nối tiếp văn bản phiên mới vào baseText có sẵn cách nhau bằng xuống dòng", () => {
    const assembler = createTranscriptAssembler("Ghi chú ban đầu của bác sĩ.");
    assert.equal(assembler.getText(), "Ghi chú ban đầu của bác sĩ.");

    const updated = assembler.ingestResponse({
      tokens: [
        { text: "Bệnh", is_final: true, speaker: 1 },
        { text: " nhân", is_final: true, speaker: 1 },
        { text: " không sốt.", is_final: true, speaker: 1 },
      ],
    });
    assert.equal(
      updated,
      "Ghi chú ban đầu của bác sĩ.\n[Người nói 1]: Bệnh nhân không sốt."
    );
  });

  test("flushPendingAsFinal giữ nguyên câu đang nói dở khi rớt mạng hoặc timeout dừng", () => {
    const assembler = createTranscriptAssembler();

    assembler.ingestResponse({
      tokens: [
        { text: "Ho khan", is_final: true, speaker: 2 },
        { text: " nhiều về đêm", is_final: false, speaker: 2 },
      ],
    });

    const flushed = assembler.flushPendingAsFinal();
    assert.equal(flushed, "[Người nói 2]: Ho khan nhiều về đêm");
    // Gọi lại lần hai vẫn giữ nguyên văn bản đã chốt, không nhân đôi
    assert.equal(assembler.flushPendingAsFinal(), "[Người nói 2]: Ho khan nhiều về đêm");
  });

  test("giữ nguyên 100% câu đang nói dở khi nhận gói kết thúc có finished=true và không còn token mới", () => {
    const assembler = createTranscriptAssembler();

    const partial = assembler.ingestResponse({
      tokens: [
        { text: "Đau", is_final: false, speaker: 1 },
        { text: " họng nhẹ", is_final: false, speaker: 1 },
      ],
    });
    assert.equal(partial, "[Người nói 1]: Đau họng nhẹ");

    const afterFin = assembler.ingestResponse({
      tokens: [{ text: "<fin>", is_final: true }],
      finished: true,
    });
    assert.equal(afterFin, "[Người nói 1]: Đau họng nhẹ");
    assert.equal(assembler.getText(), "[Người nói 1]: Đau họng nhẹ");

    const assemblerEmptyEnd = createTranscriptAssembler();
    assemblerEmptyEnd.ingestResponse({
      tokens: [{ text: "Không sốt.", is_final: false }],
    });
    assert.equal(
      assemblerEmptyEnd.ingestResponse({ tokens: [], finished: true }),
      "Không sốt."
    );
  });

  test("bỏ qua an toàn payload không hợp lệ, token rỗng và thẻ điều khiển <end>/<fin>", () => {
    const assembler = createTranscriptAssembler();

    assert.equal(assembler.ingestResponse(null), "");
    assert.equal(assembler.ingestResponse({ tokens: "khong-phai-mang" }), "");

    const text = assembler.ingestResponse({
      tokens: [
        { text: "", is_final: true },
        { text: "   ", is_final: true },
        { text: "Đau đầu nhẹ", is_final: true },
        { text: "<end>", is_final: true },
        { text: "<fin>", is_final: false },
      ],
    });
    assert.equal(text, "Đau đầu nhẹ");
  });

  test("splitDemoSpeechChunks tách văn bản mẫu thành các cụm 3–5 từ khớp nguyên văn khi ghép lại", () => {
    const sample =
      "Người bệnh cho biết ho khan khoảng 3 ngày nay không sốt ăn ngủ bình thường.";
    const chunks = splitDemoSpeechChunks(sample, 4);

    assert.ok(chunks.length >= 3);
    assert.equal(chunks.join(" "), sample);
    assert.equal(chunks[0].split(" ").length, 4);
  });

  test("splitDemoSpeechChunks trả mảng mặc định tiếng Việt khi đầu vào trống", () => {
    const chunks = splitDemoSpeechChunks("   ");
    assert.ok(Array.isArray(chunks));
    assert.ok(chunks.length > 0);
    assert.ok(chunks.join(" ").length > 10);
  });
});
