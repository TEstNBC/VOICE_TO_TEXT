import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractVitals4a } from "../lib/merge/viet-y-vitals-reader.js";
import { unclearArmAt } from "../lib/merge/viet-y-vitals-side.js";

// Kiểm thử số đứng sau lời kể triệu chứng không được lọt vào ô huyết áp / nhịp tim của tay kia (dữ liệu giả).
describe("extractVitals4a với số đứng sau lời kể triệu chứng", () => {
  it("không đưa huyết áp sau lời kể đau ngực vào ô tay phải", () => {
    const res = extractVitals4a("HA T: 118/74, đau ngực P: 150/90");
    assert.equal(res.bpLeft, "118/74");
    assert.equal(res.bpRight, "");
  });

  // T83: nhãn "T:"/"P:" theo sau là số trơ (nhịp tim) cũng là nhãn tay
  it("không đưa nhịp tim sau lời kể đau ngực vào ô tay phải", () => {
    const res = extractVitals4a("Nhịp tim T: 72, đau ngực P: 95");
    assert.equal(res.hrLeft, "72");
    assert.equal(res.hrRight, "");
  });

  it("vẫn đọc đủ nhịp tim hai tay khi viết đúng cạnh nhau", () => {
    const lines = [
      "Nhịp tim T: 72, P: 74",
      "Nhịp tim T: 72 bpm, P: 74 bpm",
      "Nhịp tim lúc nghỉ T: 72, P: 74",
      "HR T: 72 | P: 74",
      "HA T: 118/74, P: 122/78 | Nhịp tim T: 72, P: 74",
    ];
    for (const line of lines) {
      const res = extractVitals4a(line);
      assert.equal(res.hrLeft, "72", line);
      assert.equal(res.hrRight, "74", line);
    }
  });

  it("đọc đúng khi nhịp tim tay phải viết trước tay trái", () => {
    const res = extractVitals4a("Nhịp tim P: 74, T: 72");
    assert.equal(res.hrLeft, "72");
    assert.equal(res.hrRight, "74");
  });

  it("không đưa huyết áp sau lời kể bằng dấu chấm phẩy và chữ khác vào ô tay phải", () => {
    const res = extractVitals4a("HA T: 118/74; đau đầu, P: 150/90");
    assert.equal(res.bpLeft, "118/74");
    assert.equal(res.bpRight, "");
  });

  it("vẫn đọc đủ cả hai tay khi hai tay viết đúng cạnh nhau", () => {
    const comma = extractVitals4a("HA T: 118/74, P: 122/78");
    assert.equal(comma.bpLeft, "118/74");
    assert.equal(comma.bpRight, "122/78");

    const space = extractVitals4a("HA T: 118/74 P: 122/78");
    assert.equal(space.bpLeft, "118/74");
    assert.equal(space.bpRight, "122/78");

    const rightFirst = extractVitals4a("HA: P: 110/70, T: 112/72");
    assert.equal(rightFirst.bpLeft, "112/72");
    assert.equal(rightFirst.bpRight, "110/70");
  });
});

describe("unclearArmAt với dòng không mở đầu bằng Tay và dòng hai tay viết đúng", () => {
  it("cắt tại nhãn tay khác đứng sau lời kể trên dòng bắt đầu bằng HA", () => {
    const line = "HA T: 118/74, đau ngực P: 150/90";
    assert.equal(unclearArmAt(line), line.indexOf("P: 150"));
  });

  it("không cắt các dòng hai tay viết đúng quy cách", () => {
    const lines = [
      "HA T: 118/74, P: 122/78",
      "HA T: 118/74 P: 122/78",
      "HA: P: 110/70, T: 112/72",
    ];
    for (const line of lines) {
      assert.equal(unclearArmAt(line), line.length);
    }
  });

  it("không cắt khi nhãn đứng sau lời kể cùng tay với nhãn đã có", () => {
    const line = "HA T: 118/74, đau ngực T: 120/80";
    assert.equal(unclearArmAt(line), line.length);
  });

  it("giữ nguyên hành vi cắt với dòng mở đầu bằng Tay trái có lời kể trước tay phải", () => {
    const line = "Tay trái: 118/74, đau ngực tay phải: 150/90";
    assert.equal(unclearArmAt(line), line.indexOf("tay phải"));
  });

  it("để trống tay phải (an toàn) khi lời kể chen giữa hai tay không có dấu ngăn", () => {
    // Cắt thận trọng: thà để trống còn hơn nhận nhầm số trong lời kể.
    const line = "HA T: 118/74 sáng nay P: 122/78";
    assert.equal(unclearArmAt(line), line.indexOf("P: 122"));
  });

  it("để trống tay phải (an toàn) khi hai tay viết cạnh nhau bằng chữ mà không có dấu ngăn", () => {
    // Cắt thận trọng: "lần" không phải dấu ngăn nên máy không chắc "P:" là nhãn tay mới.
    const res = extractVitals4a("Nhịp tim T: 72 lần P: 74 lần");
    assert.equal(res.hrLeft, "72");
    assert.equal(res.hrRight, "");
  });
});
