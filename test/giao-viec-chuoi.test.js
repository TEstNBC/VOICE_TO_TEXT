// Kiểm thử logic thuần của scripts/giao-viec-chuoi.mjs (T31): nhận biết hết hạn mức, dựng chuỗi agent, cooldown.
// File cooldown thử chỉ ghi vào thư mục tạm của hệ điều hành rồi xóa, không đụng vào dự án.

import { describe, test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isQuotaError,
  buildChain,
  markCooldown,
  isCoolingDown,
  pickRunnable,
  decideOutcome,
  loadCooldown,
  saveCooldown,
} from "../scripts/giao-viec-chuoi.mjs";

const tmpDir = mkdtempSync(join(tmpdir(), "t31-chuoi-"));
after(() => rmSync(tmpDir, { recursive: true, force: true }));

const keys = (chain) => chain.map((c) => c.key);

describe("isQuotaError", () => {
  test("nhận ra dấu hiệu hết hạn mức", () => {
    assert.equal(isQuotaError("429 Too Many Requests"), true);
    assert.equal(isQuotaError("RESOURCE_EXHAUSTED"), true);
    assert.equal(isQuotaError("hết hạn mức"), true);
    assert.equal(isQuotaError("Usage Limit reached"), true);
    assert.equal(isQuotaError("Your credit balance is too low"), true);
  });
  test("không báo nhầm và chịu được đầu vào xấu", () => {
    assert.equal(isQuotaError("tests passed"), false);
    assert.equal(isQuotaError(""), false);
    assert.equal(isQuotaError(null), false);
    assert.equal(isQuotaError(undefined), false);
    assert.equal(isQuotaError(429), false);
  });
});

describe("buildChain", () => {
  test("mặc định: chỉ claude (cả vai trò code và test)", () => {
    const chain = buildChain({});
    assert.deepEqual(keys(chain), ["claude:sonnet", "claude:haiku"]);
    assert.deepEqual(keys(buildChain({ role: "test" })), ["claude:sonnet", "claude:haiku"]);
    assert.deepEqual(chain[0], { engine: "claude", model: "sonnet", key: "claude:sonnet" });
  });
  test("withAgy: claude trước rồi agy, đủ 4", () => {
    assert.deepEqual(keys(buildChain({ withAgy: true })), [
      "claude:sonnet",
      "claude:haiku",
      "agy:gemini-4-neon-medium",
      "agy:gemini-4-carbon-medium",
    ]);
  });
  test("không truyền tham số vẫn dùng mặc định", () => {
    assert.deepEqual(keys(buildChain()), keys(buildChain({})));
  });
  test("vai trò test đảo hai model agy", () => {
    assert.deepEqual(keys(buildChain({ role: "test", withAgy: true })).slice(2), [
      "agy:gemini-4-carbon-medium",
      "agy:gemini-4-neon-medium",
    ]);
  });
  test("prefer agy đặt agy trước", () => {
    assert.deepEqual(keys(buildChain({ prefer: "agy", withAgy: true })), [
      "agy:gemini-4-neon-medium",
      "agy:gemini-4-carbon-medium",
      "claude:sonnet",
      "claude:haiku",
    ]);
  });
  test("prefer agy mà không có withAgy thì ném lỗi", () => {
    assert.throws(() => buildChain({ prefer: "agy" }), /Uu tien agy can --co-agy/);
  });
  test("role hoặc prefer sai thì ném lỗi", () => {
    assert.throws(() => buildChain({ role: "khac" }));
    assert.throws(() => buildChain({ prefer: "gpt" }));
  });
});

describe("cooldown", () => {
  test("markCooldown trả object mới, không sửa object cũ", () => {
    const cu = { a: 1 };
    const moi = markCooldown(cu, "claude:sonnet", 1000, 2);
    assert.notEqual(moi, cu);
    assert.deepEqual(cu, { a: 1 });
    assert.equal(moi["claude:sonnet"], 1000 + 2 * 60000);
    assert.equal(moi.a, 1);
  });
  test("markCooldown mặc định 120 phút", () => {
    assert.equal(markCooldown({}, "k", 0).k, 120 * 60000);
  });
  test("isCoolingDown đúng biên", () => {
    const s = { k: 5000 };
    assert.equal(isCoolingDown(s, "k", 4999), true);
    assert.equal(isCoolingDown(s, "k", 5000), false); // hết hạn đúng lúc now
    assert.equal(isCoolingDown(s, "k", 5001), false);
    assert.equal(isCoolingDown(s, "chua-co", 0), false);
  });
  test("pickRunnable bỏ phần tử đang cooldown", () => {
    const chain = buildChain({});
    const state = { "claude:sonnet": 9000 };
    assert.deepEqual(keys(pickRunnable(chain, state, 1000)), keys(chain).slice(1));
  });
  test("pickRunnable trả nguyên chain khi tất cả đang cooldown", () => {
    const chain = buildChain({});
    const state = Object.fromEntries(chain.map((c) => [c.key, 9000]));
    assert.deepEqual(pickRunnable(chain, state, 1000), chain);
  });
});

describe("decideOutcome", () => {
  test("ok, quota, failed", () => {
    assert.equal(decideOutcome({ exitCode: 0, output: "", changed: true }), "ok");
    assert.equal(decideOutcome({ exitCode: 1, output: "HTTP 429", changed: false }), "quota");
    assert.equal(decideOutcome({ exitCode: 0, output: "rate limit", changed: false }), "quota");
    assert.equal(decideOutcome({ exitCode: 1, output: "lỗi khác", changed: false }), "failed");
    assert.equal(decideOutcome({ exitCode: 1, output: "HTTP 429", changed: true }), "quota");
  });
  test("thoát 0 nhưng không đổi gì và không có dấu hiệu quota thì failed", () => {
    assert.equal(decideOutcome({ exitCode: 0, output: "xong", changed: false }), "failed");
  });
});

describe("loadCooldown / saveCooldown", () => {
  test("file không có thì trả {}", () => {
    assert.deepEqual(loadCooldown(join(tmpDir, "khong-co.json")), {});
  });
  test("JSON hỏng thì trả {}", () => {
    const f = join(tmpDir, "hong.json");
    writeFileSync(f, "{khong phai json");
    assert.deepEqual(loadCooldown(f), {});
  });
  test("ghi rồi đọc lại khứ hồi đúng", () => {
    const f = join(tmpDir, "cooldown.json");
    const state = { "claude:sonnet": 123456, "agy:gemini-4-neon-medium": 789 };
    saveCooldown(f, state);
    assert.deepEqual(loadCooldown(f), state);
  });
});
