import test from "node:test";
import assert from "node:assert/strict";
import {
  DOSAGE_RX_PATTERN,
  BARE_VERB_DOSE_PATTERN,
  isSingleSelfReportedDose,
  dosageQuantitiesPresentInInput,
  legacyDosagePresentInInput,
} from "../lib/merge/dosage-rx-patterns.js";
import { SELF_REPORT_PATTERN } from "../lib/merge/pii-guard-patterns.js";

// Tạo RegExp mới mỗi lần kiểm tra để tránh dính lastIndex với mẫu có cờ g
function hasMatch(pattern, text) {
  return new RegExp(pattern.source, pattern.flags).test(text);
}

test("DOSAGE_RX_PATTERN khớp các dạng kê đơn/liều thuốc (văn bản bỏ dấu, chữ thường)", () => {
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "uong paracetamol 2 vien/ngay"), true);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "ngay uong 2 vien sau an"), true);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "uong paracetamol 500 mg"), true);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "truyen dich 500 ml"), true);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "uong thuoc moi 6 gio"), true);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "cho bn uong 2 vien"), true);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "cho bn paracetamol 500 mg"), true);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "cho augmentin 1 g"), true);
});

test("DOSAGE_RX_PATTERN không khớp lời khuyên uống nước, thực phẩm hay chỉ số sinh hiệu", () => {
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "uong nuoc 500 ml moi buoi"), false);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "cho muoi 5 g vao chao"), false);
  assert.equal(hasMatch(DOSAGE_RX_PATTERN, "huyet ap 120/80, nhip tim 80 lan/phut"), false);
});

test("BARE_VERB_DOSE_PATTERN khớp liều thuốc không kèm từ kê/cho và bỏ qua ca không phải thuốc", () => {
  assert.equal(hasMatch(BARE_VERB_DOSE_PATTERN, "uong paracetamol 2 vien"), true);
  assert.equal(hasMatch(BARE_VERB_DOSE_PATTERN, "uong thuoc ha sot hai vien"), true);
  assert.equal(hasMatch(BARE_VERB_DOSE_PATTERN, "truyen dich 500 ml"), true);
  // Không khớp đồ uống, so sánh liều hay lời khuyên uống nước
  assert.equal(hasMatch(BARE_VERB_DOSE_PATTERN, "uong 2 goi tra"), false);
  assert.equal(hasMatch(BARE_VERB_DOSE_PATTERN, "nho hon 5 mg"), false);
  assert.equal(hasMatch(BARE_VERB_DOSE_PATTERN, "uong 500 ml nuoc am"), false);
});

test("isSingleSelfReportedDose chỉ trả true khi có 1 cụm liều và từ tự khai đứng trước", () => {
  assert.equal(
    isSingleSelfReportedDose("benh nhan tu khai uong paracetamol 500 mg", SELF_REPORT_PATTERN),
    true,
  );
  // "1 vien 2 lan/ngay" được gom tính là một cụm liều
  assert.equal(
    isSingleSelfReportedDose("dang uong thuoc huyet ap 1 vien 2 lan/ngay", SELF_REPORT_PATTERN),
    true,
  );
  // Hai cụm liều -> false
  assert.equal(
    isSingleSelfReportedDose("dang uong thuoc a 1 vien va thuoc b 2 vien", SELF_REPORT_PATTERN),
    false,
  );
  // Từ tự khai đứng sau cụm liều -> false
  assert.equal(
    isSingleSelfReportedDose("uong 2 vien la thuoc cu", SELF_REPORT_PATTERN),
    false,
  );
  // Có thêm động từ dùng thuốc thứ hai sau từ tự khai -> false
  assert.equal(
    isSingleSelfReportedDose("dang uong thuoc nay se uong 10 mg", SELF_REPORT_PATTERN),
    false,
  );
  // Không có từ tự khai -> false
  assert.equal(isSingleSelfReportedDose("uong paracetamol 1 vien", SELF_REPORT_PATTERN), false);
});

test("dosageQuantitiesPresentInInput đối chiếu đúng số liều đã chuẩn hoá với dữ liệu nguồn", () => {
  assert.equal(
    dosageQuantitiesPresentInInput("uong 2 vien", "benh nhan khai uong 2 vien moi sang"),
    true,
  );
  // "2vien" và "2 vien" (bỏ dấu) được chuẩn hoá coi như nhau, tương tự "2v"
  assert.equal(
    dosageQuantitiesPresentInInput("uong 2vien", "benh nhan khai uong 2 vien"),
    true,
  );
  assert.equal(
    dosageQuantitiesPresentInInput("uong 2 vien", "benh nhan khai uong 2v"),
    true,
  );
  assert.equal(
    dosageQuantitiesPresentInInput("uong 2,5 mg", "thuoc cu lieu 2.5 mg"),
    true,
  );
  // Không có trong nguồn hoặc khác ranh giới số/đơn vị -> false
  assert.equal(
    dosageQuantitiesPresentInInput("uong 500 mg", "benh nhan khai uong 250 mg"),
    false,
  );
  assert.equal(
    dosageQuantitiesPresentInInput("uong 2 vien", "benh nhan khai uong 12 vien"),
    false,
  );
  assert.equal(
    dosageQuantitiesPresentInInput("uong 5 g", "benh nhan nho 5 giot"),
    false,
  );
  assert.equal(dosageQuantitiesPresentInInput("uong 2 vien", ""), false);
});

test("legacyDosagePresentInInput đối chiếu số liều theo hàm cũ", () => {
  assert.equal(
    legacyDosagePresentInInput("uong 2 vien", "benh nhan khai uong 2 vien moi sang"),
    true,
  );
  assert.equal(
    legacyDosagePresentInInput("uong 2,5 mg", "thuoc cu lieu 2.5 mg"),
    true,
  );
  assert.equal(
    legacyDosagePresentInInput("uong 500 mg", "benh nhan khai uong 250 mg"),
    false,
  );
  assert.equal(legacyDosagePresentInInput("uong 2 vien", ""), false);
  // Lưu ý: hàm legacy không chuẩn hoá khoảng trắng nên "2vien" không khớp với "2 vien",
  // và dùng includes nên "2 vien" vẫn khớp chuỗi con trong "12 vien".
  assert.equal(
    legacyDosagePresentInInput("uong 2vien", "benh nhan khai uong 2 vien"),
    false,
  );
  assert.equal(
    legacyDosagePresentInInput("uong 2 vien", "benh nhan khai uong 12 vien"),
    true,
  );
});
