// Test T52b: BMI ghi dấu phẩy, ô chưa có số thì để trống trong file Word form BADT. Chỉ dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeVietYDraft } from "../lib/merge/viet-y-draft-composer.js";
import { exportApprovedCaseDocx } from "../lib/word-export/export-service.js";
import { readZipEntries } from "../lib/word-export/ooxml-zip.js";

const DOCTOR = { id: "user_bacsi1_demo", role: "doctor", name: "BS. Phụ trách Việt Y", email: "bs1@viety.local" };
const compose = (handwritingText) => composeVietYDraft({ caseRecord: { id: "CA-002", age: 43, gender: "Nữ" }, handwritingText });
const sec1 = (line) => `1/ THÔNG TIN CÁ NHÂN\n  ${line}`;
const EMPTY = compose("Đau đầu, mất ngủ 2 tuần");

async function exportText(mergedDraft) {
  const res = await exportApprovedCaseDocx({
    user: DOCTOR,
    body: { caseId: "CA-002", workflowStatus: "approved", approvalConfirmed: true, approvedAt: "09:30", mergedDraft, labItems: [] },
  });
  assert.equal(res.status, 200);
  const xml = readZipEntries(res.buffer).find((e) => e.name === "word/document.xml").data.toString("utf8");
  return [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
}

describe("T52b — BMI, thể trọng, ô chưa có", () => {
  test("bản nháp ghi BMI dấu phẩy", () => {
    assert.match(compose("Chiều cao: 1,70 m\nCân nặng: 66,5 kg"), /BMI: 23,0 kg\/m²/);
  });

  test("Word có cân nặng và BMI bác sĩ ghi", async () => {
    const text = await exportText(sec1("Cân nặng: 66,5 kg | BMI: 23,0 kg/m²"));
    assert.ok(text.includes("66,5") && text.includes("23,0"));
  });

  test("không có số thì không in chữ giữ chỗ", async () => {
    for (const draft of [EMPTY, sec1("Cân nặng: (trống)"), sec1("Giới tính: Nữ")]) {
      assert.doesNotMatch(await exportText(draft), /\[BS điền\]|\[chưa có trong nguồn\]|\[trống\]/);
    }
  });
});
