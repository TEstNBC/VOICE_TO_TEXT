// T35b: che tên sau từ xưng hô (M8) và chặn liều không có động từ kê (D). Chỉ dùng tên/dữ liệu giả.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { maskHonorificNames } from "../lib/merge/honorific-name-mask.js";
import { containsUnauthorisedDiagnosisOrRx, MASKED_PII_TOKEN as T } from "../lib/merge/pii-and-rx-guard.js";
import { extractVietYClinicalData } from "../lib/merge/viet-y-extractor.js";

describe("M8: che tên sau từ xưng hô", () => {
  test("phải che, giữ lại từ xưng hô", () => {
    const cases = [
      ["theo dõi huyết áp cho chị Nguyễn Thị Lan", `theo dõi huyết áp cho chị ${T}`],
      ["Anh Minh bị đau", `Anh ${T} bị đau`],
      ["dặn ông Trần Văn Bình, bà Hoa", `dặn ông ${T}, bà ${T}`],
      ["cô Mai và chú Hùng và bác Tư", `cô ${T} và chú ${T} và bác ${T}`],
      ["em An, cháu Bảo Ngọc", `em ${T}, cháu ${T}`],
      ["BN Lê Văn Cường; người bệnh Phạm Thu", `BN ${T}; người bệnh ${T}`],
      ["CHỊ Lan".normalize("NFD"), `CHỊ ${T}`],
    ];
    for (const [input, expected] of cases) assert.equal(maskHonorificNames(input), expected, input);
  });

  test("không che chữ thường, chức danh, viết tắt, giới tính", () => {
    const cases = [
      "chị bị đau đầu", "bác sĩ dặn dò", "Bác sĩ Việt Y", "Bác Sĩ khám", "BS Việt Y ưu tiên",
      "BN THA lâu năm", "Bệnh nhân Nam 45 tuổi", "BN Nữ", "Chú ý theo dõi", "đêm Ngủ ít",
    ];
    for (const input of cases) assert.equal(maskHonorificNames(input), input, input);
  });

  test("tên trong ưu tiên và mạch lý bị che khi trích dữ liệu", () => {
    const data = extractVietYClinicalData({
      handwritingText: "Ưu tiên cắt nguy cơ: ổn định huyết áp cho chị Nguyễn Thị Lan\nMạch lý: huyền ở cô Mai",
    });
    assert.match(data.riskPriority.text, /ổn định huyết áp cho chị \[đã ẩn/);
    assert.doesNotMatch(data.riskPriority.text, /Lan|Nguyễn/);
    assert.doesNotMatch(data.pulseSummary, /Mai/);
  });
});

describe("D: chặn liều không có động từ kê", () => {
  test("phải chặn, có dấu và không dấu", () => {
    const cases = [
      "uống 2 viên", "uong 2 vien", "ngậm 1 viên", "tiêm 5 ml", "truyền 500 ml", "nhỏ 2 giọt",
      "bôi 2 gói", "uống 500 mg", "tiêm 1 ống", "uống 3 lần/ngày", "uống thêm 2 viên",
    ];
    for (const text of cases) assert.equal(containsUnauthorisedDiagnosisOrRx(text), true, text);
  });

  test("không chặn lời khuyên sinh hoạt", () => {
    const cases = ["uống 2 lít nước", "uống nước ấm", "ngủ 7 tiếng", "tập thở 10 phút", "uống 200 ml nước ấm"];
    for (const text of cases) assert.equal(containsUnauthorisedDiagnosisOrRx(text), false, text);
  });

  test("số lượng có trong nguồn thì cho qua, chỉ gần giống thì chặn", () => {
    assert.equal(containsUnauthorisedDiagnosisOrRx("uống 2 viên", "đơn cũ: 2 viên"), false);
    assert.equal(containsUnauthorisedDiagnosisOrRx("ngậm 3 lần/ngày", "3 lần/ngày"), false);
    assert.equal(containsUnauthorisedDiagnosisOrRx("uống 2 viên", "còn 12 viên"), true);
    assert.equal(containsUnauthorisedDiagnosisOrRx("uống 2 viên", "còn 1,2 viên"), true);
  });
});

describe("T35 sửa sau soát: che tên", () => {
  test("phải che hết", () => {
    const cases = [
      ["cho chị NGUYỄN THỊ LAN", `cho chị ${T}`],
      ["BN: Trần Thị Lan", `BN: ${T}`],
      ["BN nữ Trần Thị Lan", `BN nữ ${T}`],
      ["chị (Lan)", `chị (${T})`],
      ["anh Đ.V.Hùng", `anh ${T}`],
      ["cho chị Nguyễn Văn A", `cho chị ${T}`],
      ["chị Lê Thị Thu Hà Trang", `chị ${T}`],
      ["anh Nam Trung", `anh ${T}`],
    ];
    for (const [input, expected] of cases) assert.equal(maskHonorificNames(input), expected, input);
  });

  test("không che nhầm", () => {
    const cases = [
      "cho BN Đái tháo đường", "bệnh nhân Giảm muối", "anh Huyết áp cao", "em Ăn kiêng", "bác Cần theo dõi",
      "BN THA", "BN ĐTĐ Type 2", "em HA cao", "BN COPD", "anh BMI 27",
    ];
    for (const input of cases) assert.equal(maskHonorificNames(input), input, input);
  });

  test("chuỗi 100000 ký tự không chậm", () => {
    const inputs = [
      "chị" + " ".repeat(100000), "chị :" + " ".repeat(100000), "BN nữ" + " ".repeat(100000),
      "chị " + "A".repeat(100000) + "1", "chị " + "A.".repeat(50000), "anh ".repeat(25000),
      "chị " + "Lan ".repeat(25000),
    ];
    for (const input of inputs) {
      const start = performance.now();
      maskHonorificNames(input);
      assert.ok(performance.now() - start < 1000, input.slice(0, 20));
    }
  });
});

describe("T35 sửa sau soát: liều", () => {
  const check = (texts, expected, source) => {
    for (const text of texts) assert.equal(containsUnauthorisedDiagnosisOrRx(text, source), expected, text);
  };

  test("chặn liều trước đây bị lọt", () => {
    check([
      "uống 2-3 viên", "uống 1/2 viên", "uống nửa viên", "uống hai viên", "uống paracetamol 2 viên",
      "uống mỗi ngày 2 viên", "uống 2v", "tiêm 5ml",
    ], true);
  });

  test("ml với động từ uống không bị chặn", () => {
    check(["uống 500ml trà gừng", "uống 200 ml mật ong", "uống 500 ml oresol"], false);
  });

  test("tự khai không nguồn chỉ miễn mẫu liều trần, mẫu cũ và liều mới vẫn chặn", () => {
    check(["bệnh nhân khai đang uống 2 viên"], false);
    check(["tiền sử uống 2 viên/ngày"], true);
    check(["uống 2 viên", "uống 2 viên tại nhà", "đang uống 1 viên nên tăng uống 2 viên"], true);
    check(["tiền sử uống 2 viên"], true, "tiền sử uống 1 viên");
  });

  test("so khớp nguồn: biên phải và khoảng trắng số, đơn vị", () => {
    check(["uống 2 viên"], false, "đơn cũ 2viên");
    check(["uống 2viên"], false, "đơn cũ 2 viên");
    check(["uống 2 - 3 viên"], false, "đơn cũ 2-3 viên");
    check(["uống hai viên"], false, "đơn cũ hai viên");
    check(["uống 2 viên"], true, "đơn cũ 1/2 viên");
    check(["uống 3 viên"], true, "đơn cũ 2-3 viên");
    check(["dùng 5 g mỗi 8 giờ"], true, "5 giọt");
  });
});

describe("T35 sửa sau soát lần 2", () => {
  const check = (texts, expected) => {
    for (const text of texts) assert.equal(containsUnauthorisedDiagnosisOrRx(text), expected, text);
  };

  test("C1: thuốc nước và nên uống đồ uống bị chặn", () => {
    check([
      "uống 10 ml/ngày", "uống 5ml mỗi ngày", "ngày uống 10 ml", "nên uống 10 ml/ngày thuốc ho",
      "nên uống 5 ml nước thuốc ho", "nên uống 10 ml sữa magie", "nên uống 300 ml nước thuốc bắc",
      "uống 2000 ml/ngày", "nên uống 300 ml nước ép",
    ], true);
    check(["uống 500ml trà gừng"], false);
  });

  test("miễn tự khai không bị lách", () => {
    check([
      "đang uống 1 viên đổi sang uống 2 viên", "đang uống 1 viên hãy uống 2 viên",
      "đang uống 2 viên thì uống 4 viên", "đang dùng amlodipin cho uống 2 viên",
      "hồ sơ cũ ghi vậy bs cho uống 2 viên",
    ], true);
    check(["bệnh nhân khai đang uống 2 viên"], false);
    check(["tiền sử uống 2 viên/ngày"], true);
  });

  test("liều trước đây lọt", () => {
    check([
      "uống sáu viên", "uống bảy viên", "uống tám viên", "uống chín viên", "uống mười viên",
      "uống hai-ba viên", "uống 1 đến 2 viên", "uống thuốc hạ sốt paracetamol 2 viên",
    ], true);
    check(["uống 2 gói trà"], false);
  });

  test("che tên: bệnh không che, họ trùng từ lâm sàng và dấu ngăn thì che", () => {
    const keep = [
      "BN Suy thận", "BN Viêm dạ dày", "BN Rối loạn lipid", "BN Thiếu máu", "BN Mất ngủ", "BN Cao tuổi",
      "BN Tiền đái tháo đường", "BN Tăng huyết áp",
    ];
    for (const input of keep) assert.equal(maskHonorificNames(input), input, input);
    const masked = [
      ["anh Tăng Văn Bình", `anh ${T}`],
      ["chị Cao Thị Hà", `chị ${T}`],
      ["BN - Trần Thị Lan", `BN - ${T}`],
      ["BN, Trần Thị Lan", `BN, ${T}`],
      ["chị Lan-Anh", `chị ${T}`],
    ];
    for (const [input, expected] of masked) assert.equal(maskHonorificNames(input), expected, input);
  });

  test("chuỗi 100000 ký tự không chậm", () => {
    const names = ["BN" + " ".repeat(100000), "BN -" + " ".repeat(100000), "chị " + "Lan-".repeat(25000)];
    const doses = ["uong " + "a".repeat(100000), "uống " + "1".repeat(100000), "uống " + "thuốc ".repeat(16000)];
    for (const [run, inputs] of [[maskHonorificNames, names], [containsUnauthorisedDiagnosisOrRx, doses]]) {
      for (const input of inputs) {
        const start = performance.now();
        run(input);
        assert.ok(performance.now() - start < 1000, input.slice(0, 20));
      }
    }
  });
});
