// Gộp kết quả đọc 4a–4d của ba bản văn: M0 (gốc, đúng như trước), M1 (đổi chữ số của số tham chiếu), M2 (bỏ cả dòng có tham chiếu).
// Ô nào M0 khác M1 nghĩa là giá trị đến từ số tham chiếu: lấy M2 (thường trống, và trống là an toàn).

const FIELDS = ["bpLeft", "bpRight", "bpGeneral", "hrLeft", "hrRight", "hrGeneral", "spo2", "phUrine", "phSaliva"];

// Ghép parser phiếu với cách đọc cũ thành đúng kết quả hiển thị của một bản văn
export function combineReadings(phieu, oldVitals, oldThermals) {
  // Không trộn nguồn: nếu parser phiếu có bất kỳ huyết áp (hoặc nhịp tim) nào thì dùng nguyên nguồn phiếu cho nhóm đó
  const hasPhieuBp = Boolean(phieu.vitals.bpLeft || phieu.vitals.bpRight);
  const hasPhieuHr = Boolean(phieu.vitals.hrLeft || phieu.vitals.hrRight);
  const [bpLeft, bpRight] = hasPhieuBp ? [phieu.vitals.bpLeft, phieu.vitals.bpRight] : [oldVitals.bpLeft, oldVitals.bpRight];
  const [hrLeft, hrRight] = hasPhieuHr ? [phieu.vitals.hrLeft, phieu.vitals.hrRight] : [oldVitals.hrLeft, oldVitals.hrRight];
  return {
    bpLeft, bpRight, bpGeneral: bpLeft || bpRight ? "" : oldVitals.bpGeneral,
    hrLeft, hrRight, hrGeneral: hrLeft || hrRight ? "" : oldVitals.hrGeneral,
    spo2: phieu.vitals.spo2 || oldVitals.spo2,
    ...phieu.phGlucose,
    thermals: {
      forehead: phieu.thermals.forehead || oldThermals.forehead,
      palm: phieu.thermals.palm || oldThermals.palm,
      sole: phieu.thermals.sole || oldThermals.sole,
    },
  };
}

// Glucose so từng giá trị; giá trị đầu bị bỏ thì đưa giá trị phụ còn lại đầu tiên lên, giữ nhãn và cờ sau ăn
function mergeGlucose(m0, m1, m2) {
  const first = m0.glucose && m1.glucose?.value === m0.glucose.value ? m0.glucose : null;
  const extras = m0.glucoseExtra.filter((item, i) => m1.glucoseExtra[i]?.value === item.value);
  if (first) return { glucose: first, glucoseExtra: extras };
  if (extras.length) {
    const [{ label, value, unit }, ...rest] = extras;
    return { glucose: { value, unit, context: label, isPostprandial: label.startsWith("sau ăn") }, glucoseExtra: rest };
  }
  const source = m0.glucose || m1.glucose ? m2 : m0;
  return { glucose: source.glucose, glucoseExtra: source.glucoseExtra };
}

export function mergeMeasured(m0, m1, m2) {
  const merged = Object.fromEntries(FIELDS.map((key) => [key, m0[key] === m1[key] ? m0[key] : m2[key]]));
  const thermals = Object.fromEntries(
    Object.keys(m0.thermals).map((zone) => [zone, m0.thermals[zone]?.value === m1.thermals[zone]?.value ? m0.thermals[zone] : m2.thermals[zone]]),
  );
  return { ...merged, ...mergeGlucose(m0, m1, m2), thermals };
}
