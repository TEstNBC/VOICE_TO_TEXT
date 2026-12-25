// Các lỗi reviewer tìm ra ở T68: giữ test để không tái phát.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sendCaseSources } from "../lib/temp-sources/client-sync.js";
import { prepareTranscriptForStore } from "../lib/temp-sources/transcript-text.js";

test("bấm Dừng và xoá mà lệnh xoá đầu lượt lỗi thì phải báo chưa dọn được", async () => {
  let stop = false;
  const calls = [];
  const res = await sendCaseSources({
    caseId: "CA-001",
    text: "Ho",
    shouldStop: () => stop,
    fetchImpl: async (_url, init) => {
      calls.push(init.method);
      stop = true;
      return { ok: false, status: 503, json: async () => ({ error: "Kho tạm lỗi" }) };
    },
  });
  assert.deepEqual(calls, ["DELETE"]);
  assert.deepEqual([res.ok, res.stopped, res.cleaned], [false, true, false]);
});

test("hẹn giờ kiểm hạn phụ thuộc current.sources để hẹn lại sau mỗi lần GET khi đồng hồ lệch", () => {
  const src = readFileSync(new URL("../hooks/use-temp-sources.js", import.meta.url), "utf8");
  assert.match(src, /\[caseId, current\.sources, current\.busy, loadCase\]/);
});

test("che được số điện thoại có ký tự ẩn hoặc gạch nối Unicode, giữ nguyên chỉ số y khoa", () => {
  for (const phone of ["0912\u00AD345\u00AD678", "0912\u200E345678", "0912\u2063345678", "0912\u2011345\u2011678", "0912–345–678"]) {
    const out = prepareTranscriptForStore(`Gọi số ${phone} nhé`);
    assert.equal(/345/.test(out), false, JSON.stringify(phone));
  }
  assert.equal(prepareTranscriptForStore("Bạch cầu 5,2 × 10⁹/L, BMI 22 kg/m²"), "Bạch cầu 5,2 × 10⁹/L, BMI 22 kg/m²");
});
