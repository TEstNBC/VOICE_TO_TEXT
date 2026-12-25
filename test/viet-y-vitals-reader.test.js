import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cleanCellText,
  extractVitals4a,
  parseDecimal,
  parsePhieuVitals,
} from "../lib/merge/viet-y-vitals-reader.js";

describe("parseDecimal", () => {
  it("chuyển số thập phân dấu phẩy và dấu chấm sang cùng Number", () => {
    assert.equal(parseDecimal("37,5"), 37.5);
    assert.equal(parseDecimal("37.5"), 37.5);
    assert.equal(parseDecimal("36"), 36);
    assert.equal(parseDecimal("(viết tay) 36,8."), 36.8);
  });

  it("trả null cho (trống), thẻ chưa chắc và chuỗi không hợp lệ", () => {
    assert.equal(parseDecimal("(trống)"), null);
    assert.equal(parseDecimal("(Trống)"), null);
    assert.equal(parseDecimal("[37,5?]"), null);
    assert.equal(parseDecimal(""), null);
    assert.equal(parseDecimal(null), null);
    assert.equal(parseDecimal("37,5°C"), null);
    assert.equal(parseDecimal("120/80"), null);
    assert.equal(parseDecimal("-36.5"), null);
  });
});

describe("cleanCellText", () => {
  it("bỏ nhãn (viết tay), khoảng trắng thừa và dấu câu cuối ô", () => {
    assert.equal(cleanCellText("  (viết tay) 82.; "), "82");
    assert.equal(cleanCellText("120/80,"), "120/80");
    assert.equal(cleanCellText("[76?]"), "[76?]");
  });

  it("trả chuỗi rỗng với (trống), rỗng hoặc toàn dấu câu", () => {
    assert.equal(cleanCellText("(trống)"), "");
    assert.equal(cleanCellText("(TRỐNG)"), "");
    assert.equal(cleanCellText("..."), "");
    assert.equal(cleanCellText(undefined), "");
  });
});

describe("extractVitals4a", () => {
  it("đọc đủ HA hai tay, nhịp tim hai tay và SpO2 trên một dòng", () => {
    const text = "Áp huyết T: 118/76, P: 122/78 | Nhịp tim T: 72, P: 74 | SpO2: 98%";
    assert.deepEqual(extractVitals4a(text), {
      bpLeft: "118/76",
      bpRight: "122/78",
      bpGeneral: "",
      hrLeft: "72",
      hrRight: "74",
      hrGeneral: "",
      spo2: "98%",
    });
  });

  it("đọc HA chung và nhịp tim chung khi không tách hai tay", () => {
    const text = "Huyết áp: 124/78 mmHg | Nhịp tim: 76 l/p | SpO2: 97%";
    assert.deepEqual(extractVitals4a(text), {
      bpLeft: "",
      bpRight: "",
      bpGeneral: "124/78",
      hrLeft: "",
      hrRight: "",
      hrGeneral: "76",
      spo2: "97%",
    });
  });

  it("nhận nhịp tim đi sau nhãn tay và gắn về đúng bên", () => {
    const text = "Tay T: Nhịp tim: 68 | Tay P: Nhịp tim: 71";
    const res = extractVitals4a(text);
    assert.equal(res.hrLeft, "68");
    assert.equal(res.hrRight, "71");
    assert.equal(res.hrGeneral, "");
  });

  it("bỏ qua số tham chiếu, số mục tiêu, ngày sau chữ đo và giá trị ngoài biên", () => {
    assert.deepEqual(
      extractVitals4a("Huyết áp: 120/80 tham chiếu WHO | Nhịp tim: 80 tham chiếu | SpO2: 98% tham chiếu"),
      { bpLeft: "", bpRight: "", bpGeneral: "", hrLeft: "", hrRight: "", hrGeneral: "", spo2: "" },
    );
    assert.equal(extractVitals4a("Huyết áp (mục tiêu): 130/80").bpGeneral, "");
    assert.equal(extractVitals4a("Huyết áp: đo 10/12").bpGeneral, "");
    assert.equal(extractVitals4a("Huyết áp: 280/180 | SpO2: 40%").bpGeneral, "");
    assert.equal(extractVitals4a("Huyết áp: 280/180 | SpO2: 40%").spo2, "");
  });
});

describe("parsePhieuVitals", () => {
  it("đọc đủ HA hai tay, mạch hai tay và SpO2; bỏ qua nhịp thở và nhiệt độ trên phiếu", () => {
    // Lưu ý: parsePhieuVitals chỉ đọc Chuẩn I (HA hai tay, nhịp tim, SpO2), không trích nhịp thở hay nhiệt độ.
    const phieu = [
      "1. Chuẩn I: Huyết áp & Nhịp tim",
      "- Tay trái: 118/74 mmHg | Nhịp tim: 72 l/p",
      "- Tay phải: 122/78 mmHg | Nhịp tim: 74 l/p",
      "- Nhịp thở: 18 l/p | SpO2: 98% | Nhiệt độ: 36,6°C",
    ].join("\n");
    assert.deepEqual(parsePhieuVitals(phieu), {
      bpLeft: "118/74",
      bpRight: "122/78",
      hrLeft: "72",
      hrRight: "74",
      hrShared: "",
      spo2: "98%",
    });
  });

  it("giữ rỗng các chỉ số bị thiếu trên phiếu", () => {
    const phieu = "- Tay trái: 115/72 | SpO2: 99%";
    assert.deepEqual(parsePhieuVitals(phieu), {
      bpLeft: "115/72",
      bpRight: "",
      hrLeft: "",
      hrRight: "",
      hrShared: "",
      spo2: "99%",
    });
  });

  it("đưa nhịp tim đứng sau hai tay không ghi bên vào hrShared", () => {
    const phieu = "- Tay trái: 116/74, Tay phải: 120/76 | Nhịp tim: 78";
    const res = parsePhieuVitals(phieu);
    assert.equal(res.bpLeft, "116/74");
    assert.equal(res.bpRight, "120/76");
    assert.equal(res.hrLeft, "");
    assert.equal(res.hrRight, "");
    assert.equal(res.hrShared, "78");
  });

  it("loại số huyết áp và SpO2 bất thường ngoài biên hợp lệ", () => {
    const phieu = [
      "- Tay trái: 80/90 | Nhịp tim: 75",
      "- Tay phải: 300/180 | SpO2: 105%",
    ].join("\n");
    assert.deepEqual(parsePhieuVitals(phieu), {
      bpLeft: "",
      bpRight: "",
      hrLeft: "75",
      hrRight: "",
      hrShared: "",
      spo2: "",
    });
  });

  it("dừng đọc nhãn ngắn T:/P: sau khi chuyển sang Chuẩn II", () => {
    const phieu = [
      "1. Chuẩn I",
      "T: 118/75",
      "2. Chuẩn II",
      "P: 124/80",
    ].join("\n");
    const res = parsePhieuVitals(phieu);
    assert.equal(res.bpLeft, "118/75");
    assert.equal(res.bpRight, "");
  });
});
