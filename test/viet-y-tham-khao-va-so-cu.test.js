// T48: "(tham khảo)" là tham chiếu; chặn số đích / số cũ ở huyết áp chung và dòng "HA T: ...". Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";
import { unifyReferenceWord } from "../lib/merge/viet-y-reference-word.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";

const read = (handwritingText) => extractVietYClinicalData({ handwritingText });
// Mọi ô số đo; ô không kể ra trong expected phải trống
const measured = (text) => {
  const bt = read(text).boTuChuan;
  const all = {
    bpLeft: bt.bpLeft, bpRight: bt.bpRight, bpGeneral: bt.bpGeneral, hrLeft: bt.hrLeft, hrRight: bt.hrRight, hrGeneral: bt.hrGeneral,
    spo2: bt.spo2, glucose: bt.glucose?.value, forehead: bt.thermals.forehead?.display, palm: bt.thermals.palm?.display, sole: bt.thermals.sole?.display,
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v));
};
const refs = (text) => read(text).references.map((r) => `${r.kind}${r.side} ${r.value}`);
const check = (text, expected, references = []) => {
  assert.deepEqual(measured(text), expected, text);
  assert.deepEqual(refs(text), references, text);
};
const both = { bpLeft: "150/90", bpRight: "145/85" };

describe("T48 — nhãn tham khảo", () => {
  test("số tham khảo không thành số đo, được giữ ở dòng tham chiếu", () => {
    check("HA: 120/80 (tham khảo)", {}, ["bp 120/80"]);
    check("HA T: 126/78 (tham khảo)\nHA T: 115/74", { bpLeft: "115/74" }, ["bpT 126/78"]);
    check("Trán: 36,6 (tham khảo)\nTrán: 37,2", { forehead: "37,2°C" }, ["forehead 36,6"]);
    check("SpO2: 95% (tham khảo)", {}, ["spo2 95"]);
    check("Nhịp tim: 75 (tham khảo)", {}, ["hr 75"]);
    check("HA tham khảo: 120/80", {}, ["bp 120/80"]);
    check("Tham khảo HA: 120/80", {}, ["bp 120/80"]);
    check("Glucose: 5,6 mmol/L (tham khảo)", {}, ["glucose 5,6"]);
  });

  test("cho kết quả giống hệt tham chiếu ở mọi dạng", () => {
    const forms = [
      "HA: 120/80 (X)", "HA: 120/80, (X)", "HA: 120/80 - (X)", "HA: 120/80 X", "HA: 120/80, X.", "(X) HA: 120/80", "X HA: 120/80", "HA (X): 120/80",
      "HA (X) 120/80", "HA X: 120/80", "HA: (X: 120/80)", "HA: 115/74 (X 120/80)", "HA T: 126/78, P: 120/80 (X)", "(X) HA T: 126/78, P: 120/80",
      "HA: 126/78 (X WHO 2023)", "HA: 126/78 (giá trị X)", "HA | 115/74 | X 120/80", "Trán: 36,6 (X)\nTrán: 37,2", "SpO2 (X): 95-100%",
      "Nhịp tim: 75 l/p (X)", "Đường huyết X: 3,9 - 6,4 mmol/L", "HA T/P: 130/80 / 125/80 (X)", "Lòng bàn tay (X): 36,2",
      "HA X cho tuổi này: 120/80", "HA: 120/80 (X theo WHO)",
    ];
    const all = (text) => JSON.stringify([measured(text), read(text).references]);
    for (const form of forms) assert.equal(all(form.replace("X", "tham khảo")), all(form.replace("X", "tham chiếu")), form);
  });

  test("lời kể có chữ tham khảo không phải nhãn, số đo còn nguyên", () => {
    for (const text of [
      "Bác sĩ tham khảo ý kiến, HA: 130/80", "Bác sĩ tham khảo ý kiến HA: 130/80", "HA: 130/80, cần tham khảo thêm bác sĩ",
      "HA: 130/80 (tham khảo thêm bác sĩ)", "Tư vấn BN tham khảo trái cây, HA: 130/80", "Đã tham khảo (BS tim mạch), HA: 130/80", "Tham khảo ý kiến chuyên khoa. HA: 130/80", "Đã tham khảo bác sĩ tim mạch, HA: 130/80",
    ]) {
      check(text, { bpGeneral: "130/80" });
      assert.equal(unifyReferenceWord(text), text, text);
    }
  });
});

describe("T48 — huyết áp chung", () => {
  test("số đích / số cũ thì trống", () => {
    for (const text of [
      "HA đích: 120/80", "đích HA: 120/80", "HA lần trước: 170/100", "HA hôm qua: 170/100", "HA ở nhà: 150/90", "HA ở nhà tự đo: 150/90",
      "Đích điều trị HA: 130/80", "HA: 170/100 (lần trước)", "HA lần trước: 170/100, 165/95",
      "HA (lần trước): 170/100", "(đích) HA: 120/80", "HA đích < 130/80", "HA đích dưới 130/80", "HA đích của BN: 120/80",
    ]) check(text, {});
  });

  test("số đo hiện tại vẫn lấy", () => {
    check("HA: 130/80, đích 120/80", { bpGeneral: "130/80" });
    check("HA 130/80 (lần trước 170/100)", { bpGeneral: "130/80" });
    check("HA đích: 120/80\nHA: 135/85", { bpGeneral: "135/85" });
    check("Tiền sử tăng huyết áp, HA: 150/90", { bpGeneral: "150/90" });
    check("Tiền sử tăng HA 150/90", { bpGeneral: "150/90" });
    check("Đau đầu từ hôm qua HA: 150/90", { bpGeneral: "150/90" });
  });
});

describe("T48 — dòng HA T, P", () => {
  test("cụm số cũ có động từ đo: trống cả hai tay", () => {
    for (const lead of ["Lần trước đo được", "Lần trước ghi nhận", "Ở nhà tự đo", "Hôm qua BN đo", "Đích điều trị", "Từ lần trước", "Số đo từ hôm qua"]) {
      check(`${lead} HA T: 170/100, P: 160/90`, {});
    }
  });

  test("lời kể: đủ hai tay", () => {
    for (const lead of ["Tiền sử tăng huyết áp", "Hôm qua đau đầu", "Đau đầu từ hôm qua", "Mệt từ tuần trước"]) {
      check(`${lead} HA T: 150/90, P: 145/85`, both);
    }
  });
});

describe("T48 — đầu cuối: bản nháp và file Word", () => {
  const source = (word) => [
    `HA: 187/97 (${word})`, "HA đích: 119/69", "Lần trước đo được HA T: 171/101, P: 161/91",
    `SpO2: 93% (${word})`, `Nhịp tim: 117 (${word})`, `Trán: 39,7 (${word})`, "Trán: 37,2",
  ].join("\n");
  const compose = (handwritingText) => composeVietYDraft({ caseRecord: { id: "CA-001", visitTime: "08:30", age: 42, gender: "Nam" }, handwritingText });
  const paragraphs = async (mergedDraft) => {
    const user = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
    const body = { caseId: "CA-001", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] };
    const res = await exportApprovedCaseDocx({ user, body });
    assert.equal(res.status, 200);
    const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
    return xml.split("</w:p>").map((p) => [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(""));
  };

  test("số tham khảo chỉ nằm ở dòng tham chiếu; số đích, số cũ không vào ô số đo", async () => {
    const draft = JSON.stringify(compose(source("tham khảo")));
    assert.match(draft, /Tham chiếu ghi trong nguồn/);
    const lines = await paragraphs(compose(source("tham khảo")));
    assert.ok(lines.some((line) => line.includes("37,2")));
    for (const value of ["187/97", "93%", "117 l/p", "39,7"]) {
      const found = lines.filter((line) => line.includes(value));
      assert.ok(found.length, value);
      for (const line of found) assert.match(line, /Tham chiếu ghi trong nguồn/, value);
    }
    for (const value of ["119/69", "171/101", "161/91"]) assert.ok(!lines.some((line) => line.includes(value)), value);
    assert.deepEqual(lines, await paragraphs(compose(source("tham chiếu"))));
  });
});

test("HA T/P kèm nhãn tham chiếu/tham khảo: không tay nào là số đo, cả hai vào dòng tham chiếu", () => {
  for (const word of ["tham chiếu", "tham khảo"]) {
    for (const [text, left, right] of [
      [`HA T/P: 126/78 / 120/80 (${word})`, "126/78", "120/80"],
      [`HA P/T: 126/78 - 120/80 mmHg (${word})`, "120/80", "126/78"],
      [`HA (T/P) (${word}): 126/78 / 120/80`, "126/78", "120/80"],
    ]) {
      const data = extractVietYClinicalData({ handwritingText: `${text}\nHA T/P: 115/74 / 112/72` });
      const { bpLeft, bpRight, bpGeneral } = data.boTuChuan;
      assert.deepEqual([bpLeft, bpRight, bpGeneral], ["115/74", "112/72", ""], text);
      const ref = (side) => data.references.find((item) => item.side === side)?.value;
      assert.deepEqual([ref("T"), ref("P")], [left, right], text);
      const only = extractVietYClinicalData({ handwritingText: text }).boTuChuan;
      assert.deepEqual([only.bpLeft, only.bpRight, only.bpGeneral], ["", "", ""], text);
    }
  }
});
