// T114: bộ che PII nhận diện SĐT/CCCD viết tách nhóm và email có dấu cách, không chạm dữ liệu lâm sàng.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { maskResidualPii, MASKED_PII_TOKEN } from "../lib/merge/pii-and-rx-guard.js";

function assertMasked(text, hiddenPart) {
  const out = maskResidualPii(text);
  assert.equal(out.includes(hiddenPart), false, `chưa che: ${hiddenPart}`);
  assert.equal(out.includes(MASKED_PII_TOKEN), true, `thiếu dấu che cho: ${text}`);
  // Gọi lại lần hai phải giữ nguyên (che idempotent)
  assert.equal(maskResidualPii(out), out);
  return out;
}

describe("T114 - che SĐT/CCCD viết tách nhóm", () => {
  test("1. SĐT di động tách cách/chấm/gạch và các kiểu nhóm thường gặp", () => {
    const phones = [
      "09 12 34 56 78",
      "03.12.34.56.78",
      "07-12-34-56-78",
      "09 1234 5678",
      "091 234 5678",
      "0912 345 678",
    ];
    for (const phone of phones) {
      const out = assertMasked(`Liên hệ ${phone}, khám tiếp`, phone);
      assert.ok(out.includes("khám tiếp"));
    }
  });

  test("2. SĐT quốc tế +84 và số cố định tách nhóm", () => {
    const phones = [
      "+84 91 23 45 67 8",
      "+84 905 111 222",
      "+84 24 3825 1234",
      "028 3822 1234",
      "024 3825 1234",
    ];
    for (const phone of phones) {
      assertMasked(`Gọi ${phone} để đặt lịch`, phone);
    }
  });

  test("3. CCCD 12 số tách nhóm 4-4-4, 3-3-3-3, 6-6, 2x6 và dấu chấm/gạch", () => {
    const ids = [
      "0012 0300 4567",
      "001 099 012 345",
      "001203 004567",
      "00 12 03 00 45 67",
      "0012.0300.4567",
      "0012-0300-4567",
    ];
    for (const id of ids) {
      const out = assertMasked(`CCCD ${id}; ho khan`, id);
      assert.ok(out.includes("ho khan"));
    }
  });

  test("4. Số đứng sát trước/sau vẫn che đúng phần SĐT/CCCD", () => {
    const besides = [
      ["sinh năm 1990 09 12 34 56 78", "09 12 34 56 78"],
      ["số 1 0012 0300 4567", "0012 0300 4567"],
      ["001 099 012 345 89", "001 099 012 345"],
    ];
    for (const [text, secret] of besides) {
      const out = assertMasked(text, secret);
      assert.ok(out.startsWith("sinh năm 1990") || out.startsWith("số 1") || out.startsWith(MASKED_PII_TOKEN));
    }
  });

  test("5. Không che nhầm ngày giờ, huyết áp, chỉ số xét nghiệm và số thập phân", () => {
    const clinical = [
      "Khám 08-12-2026 09:30, xét nghiệm 03.12.2026 8h, theo dõi 05.12.2026-07.12.2026, HA 135/85.",
      "Ngày 05 12 2026 14 30, ngày 05 12 2026 14, HA 120/80 mmHg, WBC 11,2 G/L.",
      "Glucose 7,2 mmol/L, 12.5 mg, 10⁹/L, 1.8 m², mạch 80 lần/phút, nặng 50 kg.",
      "Mã ca CA-001, giường 12, phòng 305, nhiệt độ 37,5°C.",
    ];
    for (const text of clinical) {
      assert.equal(maskResidualPii(text), text);
    }
  });

  test("6. Email có dấu cách quanh @ và dấu chấm được che", () => {
    assertMasked("Mail bacsi @ gmail.com để nhận lịch", "bacsi");
    assertMasked("Mail a.b @ example . vn nhé", "example");
    assertMasked("Mail lien.he+test @ benh-vien.vn.", "lien.he");
  });

  test("7. Câu trộn nhiều nhãn PII: che hết số/nhãn, giữ câu lâm sàng", () => {
    const out = assertMasked(
      "SĐT 09 12 34 56 78; CCCD 0012 0300 4567; mail a @ b.vn. Ho khan 3 ngày, HA 120/80.",
      "09 12 34 56 78"
    );
    assert.equal(out.includes("09 12 34 56 78"), false);
    assert.equal(out.includes("0012 0300 4567"), false);
    assert.equal(out.includes("a @ b.vn"), false);
    assert.ok(out.includes("Ho khan 3 ngày, HA 120/80."));
  });
});
