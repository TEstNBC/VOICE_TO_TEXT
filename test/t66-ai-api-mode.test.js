// Kiểm thử cờ tắt gọi AI qua API (T66): mặc định tắt, năm route chặn sau đăng nhập và trước khi đọc nội dung.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkAiApiMode, isAiApiEnabled } from "../lib/ai/ai-api-mode.js";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROUTES = ["doc-chu", "doc-phieu-xn", "gop-ho-so", "loc-trieu-chung", "agent-runs"];
const MOCK_ENV = { AGENT_CHAIN_ENABLED: "true", AGENT_CHAIN_MOCK: "true" };

describe("T66 — bật/tắt gọi AI qua API", () => {
  test("biến vắng mặt, sai chính tả hoặc 'false' đều bị chặn 403", () => {
    for (const env of [{}, { AI_API_ENABLED: "false" }, { AI_API_ENABLED: "treu" }, { AI_API_ENABLE: "true" }, { AI_API_ENABLED: "" }]) {
      assert.equal(isAiApiEnabled(env), false);
      assert.equal(checkAiApiMode(env).status, 403);
    }
  });

  test("AI_API_ENABLED=true hoặc DEMO_MODE=true thì cho qua", () => {
    assert.equal(checkAiApiMode({ AI_API_ENABLED: "true" }), null);
    assert.equal(checkAiApiMode({ DEMO_MODE: "true" }), null);
  });

  test("bộ giả của chuỗi agent vẫn chạy, nhưng không mở các route khác", () => {
    assert.equal(checkAiApiMode(MOCK_ENV, { allowAgentMock: true }), null);
    assert.equal(checkAiApiMode(MOCK_ENV).status, 403);
    assert.equal(checkAiApiMode({ AGENT_CHAIN_ENABLED: "true" }, { allowAgentMock: true }).status, 403);
  });

  test("cả năm route kiểm tra sau xác thực và trước khi đọc nội dung", () => {
    for (const name of ROUTES) {
      const source = fs.readFileSync(path.join(ROOT_DIR, `app/api/${name}/route.js`), "utf8");
      const body = source.slice(source.indexOf("export async function POST")).replace(/^\s*\/\/.*$/gm, "");
      const guardAt = body.indexOf("checkAiApiMode(process.env");
      const authAt = body.indexOf("checkOcrDoctorAuth(");
      const readAt = body.search(/request\.(body|json|formData|text|arrayBuffer)\b|read\w*(Body|Json|Form)\w*\(/);
      assert.ok(guardAt > 0, `${name}: thiếu chốt chặn`);
      assert.ok(authAt >= 0 && authAt < guardAt, `${name}: phải xác thực trước`);
      assert.ok(readAt === -1 || guardAt < readAt, `${name}: phải chặn trước khi đọc nội dung`);
    }
  });
});
