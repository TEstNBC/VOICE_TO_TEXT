// Test trực tiếp cho combineReadings, mergeMeasured và toThermal trong lib/merge/.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { combineReadings, mergeMeasured } from "../lib/merge/viet-y-measured-merge.js";
import { toThermal } from "../lib/merge/viet-y-thermal-value.js";

// Dựng cấu trúc đầu vào giả đúng dạng nơi gọi viet-y-extractor.js
const makePhieu = (overrides = {}) => ({
  vitals: { bpLeft: "", bpRight: "", hrLeft: "", hrRight: "", spo2: "", ...overrides.vitals },
  phGlucose: { phUrine: "", phSaliva: "", glucose: null, glucoseExtra: [], ...overrides.phGlucose },
  thermals: { forehead: null, palm: null, sole: null, ...overrides.thermals },
});

const makeOldVitals = (overrides = {}) => ({
  bpLeft: "", bpRight: "", bpGeneral: "", hrLeft: "", hrRight: "", hrGeneral: "", spo2: "",
  ...overrides,
});

const makeThermals = (overrides = {}) => ({
  forehead: null, palm: null, sole: null, ...overrides,
});

const makeReading = (overrides = {}) => ({
  bpLeft: "", bpRight: "", bpGeneral: "",
  hrLeft: "", hrRight: "", hrGeneral: "",
  spo2: "", phUrine: "", phSaliva: "",
  glucose: null, glucoseExtra: [],
  thermals: makeThermals(),
  ...overrides,
});

describe("combineReadings", () => {
  test("ưu tiên nguyên nhóm huyết áp và nhịp tim từ phiếu, không trộn với nguồn cũ", () => {
    const phieu = makePhieu({
      vitals: { bpLeft: "125/80", bpRight: "", hrLeft: "", hrRight: "74", spo2: "98%" },
      phGlucose: { phUrine: "6,5", phSaliva: "7,0" },
      thermals: { forehead: { value: 36.7, display: "36,7°C", status: "normal" } },
    });
    const oldVitals = makeOldVitals({
      bpLeft: "130/85", bpRight: "128/82", bpGeneral: "126/80",
      hrLeft: "76", hrRight: "78", hrGeneral: "75", spo2: "96%",
    });
    const oldThermals = makeThermals({
      forehead: { value: 36.5, display: "36,5°C", status: "normal" },
      palm: { value: 36.2, display: "36,2°C", status: "normal" },
    });

    const out = combineReadings(phieu, oldVitals, oldThermals);
    assert.equal(out.bpLeft, "125/80");
    // Không lấy bpRight cũ dù phiếu thiếu bpRight
    assert.equal(out.bpRight, "");
    assert.equal(out.bpGeneral, "");
    assert.equal(out.hrLeft, "");
    assert.equal(out.hrRight, "74");
    assert.equal(out.hrGeneral, "");
    assert.equal(out.spo2, "98%");
    assert.equal(out.phUrine, "6,5");
    assert.equal(out.thermals.forehead.value, 36.7);
    // Vùng phiếu thiếu thì rơi về nguồn cũ
    assert.equal(out.thermals.palm.value, 36.2);
    assert.equal(out.thermals.sole, null);
  });

  test("dùng nguồn cũ và giữ bpGeneral/hrGeneral khi cả hai bên tay đều trống", () => {
    const out = combineReadings(
      makePhieu(),
      makeOldVitals({ bpGeneral: "120/78", hrGeneral: "72", spo2: "99%" }),
      makeThermals({ sole: { value: 35.8, display: "35,8°C", status: "normal" } }),
    );
    assert.equal(out.bpLeft, "");
    assert.equal(out.bpRight, "");
    assert.equal(out.bpGeneral, "120/78");
    assert.equal(out.hrGeneral, "72");
    assert.equal(out.spo2, "99%");
    assert.equal(out.thermals.sole.value, 35.8);
  });

  test("ưu tiên palm/sole phiếu khi cả hai nguồn có, rơi về palm cũ khi phiếu thiếu", () => {
    const both = combineReadings(makePhieu({ thermals: { palm: { value: 36.3 }, sole: { value: 35.9 } } }), makeOldVitals(), makeThermals({ palm: { value: 36.0 }, sole: { value: 35.5 } }));
    assert.deepEqual([both.thermals.palm.value, both.thermals.sole.value], [36.3, 35.9]);
    const fallback = combineReadings(makePhieu(), makeOldVitals(), makeThermals({ palm: { value: 36.1 } }));
    assert.equal(fallback.thermals.palm.value, 36.1);
  });
});

describe("mergeMeasured", () => {
  test("giữ giá trị khi M0 và M1 khớp nhau, lấy M2 khi M0 khác M1", () => {
    const m0 = makeReading({
      bpLeft: "120/80",
      bpRight: "118/76",
      spo2: "98%",
      thermals: makeThermals({
        forehead: { value: 36.7, display: "36,7°C", status: "normal" },
        palm: { value: 36.2, display: "36,2°C", status: "normal" },
      }),
    });
    const m1 = makeReading({
      bpLeft: "120/80",
      bpRight: "218/76", // đổi do đến từ số tham chiếu
      spo2: "98%",
      thermals: makeThermals({
        forehead: { value: 36.7, display: "36,7°C", status: "normal" },
        palm: { value: 37.2, display: "37,2°C", status: "high" },
      }),
    });
    const m2 = makeReading({
      bpLeft: "",
      bpRight: "",
      spo2: "97%",
      thermals: makeThermals({ palm: null }),
    });

    const out = mergeMeasured(m0, m1, m2);
    assert.equal(out.bpLeft, "120/80");
    assert.equal(out.bpRight, "");
    assert.equal(out.spo2, "98%");
    assert.equal(out.thermals.forehead.value, 36.7);
    assert.equal(out.thermals.palm, null);
  });

  test("đường huyết chính bị bỏ thì đôn giá trị phụ hợp lệ đầu tiên lên và đặt đúng cờ sau ăn", () => {
    const m0 = makeReading({
      glucose: { value: "5,5", unit: "mmol/L", context: "đói", isPostprandial: false },
      glucoseExtra: [
        { label: "sau ăn 2h", value: "7,4", unit: "mmol/L" },
        { label: "đói", value: "5,1", unit: "mmol/L" },
      ],
    });
    const m1 = makeReading({
      glucose: { value: "6,5", unit: "mmol/L", context: "đói", isPostprandial: false },
      glucoseExtra: [
        { label: "sau ăn 2h", value: "7,4", unit: "mmol/L" },
        { label: "đói", value: "6,1", unit: "mmol/L" },
      ],
    });
    const m2 = makeReading();

    const out = mergeMeasured(m0, m1, m2);
    assert.deepEqual(out.glucose, {
      value: "7,4",
      unit: "mmol/L",
      context: "sau ăn 2h",
      isPostprandial: true,
    });
    assert.deepEqual(out.glucoseExtra, []);
  });

  test("đường huyết chính mâu thuẫn và không có giá trị phụ thì lấy M2", () => {
    const m0 = makeReading({ glucose: { value: "5,5", unit: "mmol/L", context: "", isPostprandial: false } });
    const m1 = makeReading({ glucose: { value: "6,5", unit: "mmol/L", context: "", isPostprandial: false } });
    const m2 = makeReading({ glucose: { value: "5,2", unit: "mmol/L", context: "đói", isPostprandial: false } });

    const out = mergeMeasured(m0, m1, m2);
    assert.equal(out.glucose.value, "5,2");
  });
});

describe("toThermal", () => {
  const FOREHEAD = { key: "forehead", label: "Trán", min: 36.5, max: 36.9 };
  const PALM = { key: "palm", label: "Lòng bàn tay", min: 36.0, max: 36.4 };
  const SOLE = { key: "sole", label: "Lòng bàn chân", min: 35.7, max: 36.0 };

  test("phân loại đúng low/normal/high theo ngưỡng từng vùng nhiệt và giữ dấu phẩy khi hiển thị", () => {
    assert.deepEqual(toThermal("36,2", FOREHEAD), { value: 36.2, display: "36,2°C", status: "low" });
    assert.deepEqual(toThermal("36,2", PALM), { value: 36.2, display: "36,2°C", status: "normal" });
    assert.deepEqual(toThermal("36,2", SOLE), { value: 36.2, display: "36,2°C", status: "high" });
    // Tại đúng biên min và max vẫn là normal
    assert.equal(toThermal("36.5", FOREHEAD).status, "normal");
    assert.equal(toThermal("36.9", FOREHEAD).status, "normal");
  });

  test("giữ nguyên thẻ chưa chắc [xx,x?] và trả null khi ngoài khoảng 25–45°C hoặc không phải số", () => {
    assert.deepEqual(toThermal("[35,9?]", SOLE), { value: null, display: "[35,9?]", status: "uncertain" });
    // Đúng hai đầu biên 25 và 45 vẫn hợp lệ; 24 và 46 nằm ngoài biên nên trả null
    assert.deepEqual(toThermal("25", FOREHEAD), { value: 25, display: "25°C", status: "low" });
    assert.deepEqual(toThermal("45", FOREHEAD), { value: 45, display: "45°C", status: "high" });
    assert.equal(toThermal("24", FOREHEAD), null);
    assert.equal(toThermal("46", FOREHEAD), null);
    assert.equal(toThermal("24.9", FOREHEAD), null);
    assert.equal(toThermal("45.1", FOREHEAD), null);
    assert.equal(toThermal("[24,0?]", FOREHEAD), null);
    assert.equal(toThermal("không rõ", FOREHEAD), null);
    assert.equal(toThermal("", FOREHEAD), null);
  });
});
