// Kiểm thử T64: dòng triệu chứng lệch lời kể (sai bên, lật phủ định, nhầm câu trả lời, bệnh của người khác) không bao giờ được tích sẵn.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { checkSymptoms } from "../lib/symptoms/symptom-check.js";
import { extractSymptoms } from "../lib/symptoms/symptom-service.js";

const run = (speech, text) => checkSymptoms({ aiText: JSON.stringify([{ text, quote: speech, certain: true }]), speechText: speech });

describe("T64 — chữ AI phải bám sát lời kể", () => {
  for (const [speech, text] of [
    ["đau chân trái", "Đau chân phải"],
    ["đau ngực trái, tê tay phải", "Đau ngực phải"],
    ["không đau bụng nhưng sốt", "Đau bụng, không sốt"],
    ["không bị đau bụng, không đau đầu", "Đau bụng, không đau đầu"],
    ["đau bụng, không đau đầu", "Không đau bụng, đau đầu"],
    ["tôi chưa bao giờ đau ngực", "Đau ngực"],
    ["Có sốt không? Dạ tôi ho.", "Sốt"],
    ["Có sốt không? Dạ có ho.", "Sốt"],
    ["Có sốt không? Không. Có ho không? Có.", "Không ho"],
    ["Có đau ngực hay khó thở không? Có ạ.", "Đau ngực"],
    ["mẹ tôi bị ho", "Ho"],
    ["sốt 38,5 độ", "Sốt 38 độ"],
    ["mất ngủ mười lăm ngày", "Mất ngủ 5 ngày"],
  ]) {
    test(`"${speech}" + AI "${text}" → không chắc, hiện câu gốc`, () => {
      const [item] = run(speech, text);
      assert.equal(item.certain, false);
      assert.equal(item.text, speech);
    });
  }

  for (const [speech, text] of [
    ["đau bụng, không đau đầu", "Đau bụng, không đau đầu"],
    ["tôi bị đau đầu đã hai tuần nay", "Đau đầu 2 tuần"],
    ["sốt 38,5 độ từ tối qua", "Sốt 38,5 độ"],
    ["Có sốt không? Dạ không ạ.", "Không sốt"],
  ]) {
    test(`"${speech}" + AI "${text}" → giữ, chắc`, () => {
      const [item] = run(speech, text);
      assert.equal(item.certain, true);
      assert.equal(item.text, text);
    });
  }

  test("nhận JSON bọc trong khối mã", () => {
    const aiText = '```json\n[{"text":"Ho","quote":"tôi ho","certain":true}]\n```';
    assert.equal(checkSymptoms({ aiText, speechText: "tôi ho" }).length, 1);
  });

  test("AI hết lượt: báo đúng tên việc tìm triệu chứng, không lộ khóa", async () => {
    const res = await extractSymptoms({
      user: { id: "user_bacsi1_demo", role: "doctor" }, body: { caseId: "CA-001", speechText: "tôi ho" },
      env: { DEMO_MODE: "false", MERGE_PROVIDER: "gemini", GEMINI_API_KEY: "KHOA-GIA-123" },
      fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ error: "KHOA-GIA-123" }) }),
    });
    assert.equal(res.status, 502);
    assert.match(res.body.error, /^Dịch vụ tìm triệu chứng:.*hết lượt/);
    assert.equal(JSON.stringify(res).includes("KHOA-GIA-123"), false);
  });
});
