// Kiểm thử siết CSRF về same-origin cho Soniox key và admin, và thông báo lỗi pick-files không lộ tên tệp.
// Chỉ dùng dữ liệu giả.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { validateAdminMutationHeaders } from "../lib/admin/request-validator.js";
import { validateSonioxKeyRequest } from "../lib/soniox/key-service.js";
import { pickOcrFiles } from "../lib/ocr/pick-files.js";

const CSRF_MSG = "Yêu cầu bị từ chối do khác nguồn (CSRF).";

// Tạo request giả; site = undefined nghĩa là không gửi header sec-fetch-site
function makeRequest(site) {
  const headers = { "content-type": "application/json", host: "demo.local" };
  if (site !== undefined) headers["sec-fetch-site"] = site;
  return new Request("http://demo.local/api/x", {
    method: "POST",
    headers,
    body: JSON.stringify({ caseId: "CA-001" }),
  });
}

describe("CSRF same-origin", () => {
  for (const site of ["same-site", "cross-site", "foo"]) {
    test(`admin chặn sec-fetch-site=${site}`, () => {
      const result = validateAdminMutationHeaders(makeRequest(site));
      assert.equal(result.ok, false);
      assert.equal(result.status, 403);
      assert.equal(result.body?.error ?? result.error, CSRF_MSG);
    });

    test(`soniox chặn sec-fetch-site=${site}`, async () => {
      const result = await validateSonioxKeyRequest(makeRequest(site));
      assert.equal(result.ok, false);
      assert.equal(result.status, 403);
      assert.equal(result.body.error, CSRF_MSG);
    });
  }

  for (const site of ["same-origin", "none"]) {
    test(`admin cho qua kiểm CSRF với ${site}`, () => {
      assert.equal(validateAdminMutationHeaders(makeRequest(site)).ok, true);
    });

    test(`soniox cho qua kiểm CSRF với ${site}`, async () => {
      assert.equal((await validateSonioxKeyRequest(makeRequest(site))).ok, true);
    });
  }

  test("fail-closed: vắng cả Sec-Fetch-Site lẫn Origin thì chặn 403", async () => {
    const adminResult = validateAdminMutationHeaders(makeRequest(undefined));
    assert.equal(adminResult.ok, false);
    assert.equal(adminResult.status, 403);
    const sonioxResult = await validateSonioxKeyRequest(makeRequest(undefined));
    assert.equal(sonioxResult.ok, false);
    assert.equal(sonioxResult.status, 403);
  });

  test("vắng Sec-Fetch-Site nhưng có Origin cùng host vẫn được qua", async () => {
    const req = new Request("http://demo.local/api/x", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://demo.local" },
      body: JSON.stringify({ caseId: "CA-001" }),
    });
    assert.equal(validateAdminMutationHeaders(req).ok, true);
    assert.equal((await validateSonioxKeyRequest(req)).ok, true);
  });

  test("pick-files không để tên tệp lọt vào thông báo lỗi", () => {
    const bad = { name: "ten-benh-nhan-gia.exe", size: 10, type: "application/x-msdownload" };
    const { firstError } = pickOcrFiles({ picked: [bad] });
    assert.ok(firstError.startsWith("Tệp 1:"));
    assert.ok(!firstError.includes("ten-benh-nhan-gia"));
  });
});
