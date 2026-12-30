// Bỏ các cặp dòng liền nhau bị chặn trong bản nháp Claude (tách khỏi draft-format.js để tệp gọn).

import { containsUnauthorisedDiagnosisOrRx } from "../merge/pii-and-rx-guard.js";
import { unifyDigitDashes } from "../temp-sources/transcript-text.js";
import { stripBulletAndSource } from "./draft-line-filter.js";

// T150: dòng chỉ còn lại NHỜ nới "tăng <tên bệnh>" (luật soát thẳng chữ "tăng" sẽ bỏ dòng này)
export function isRelaxedLine(line) {
  const body = stripBulletAndSource(unifyDigitDashes(String(line ?? "").replace(/_/g, " ").normalize("NFKC")));
  if (containsUnauthorisedDiagnosisOrRx(body)) return false;
  return containsUnauthorisedDiagnosisOrRx(body, { strictNewOrder: true });
}

// Các dòng còn xét (khung + dòng giữ) theo thứ tự, ghép thành từng cặp liền nhau
function adjacentKeptPairs(entries) {
  const live = entries.filter((entry) => entry.kind === "skeleton" || entry.kind === "kept");
  return live
    .slice(1)
    .map((second, i) => [live[i], second])
    .filter(([a, b]) => a.kind === "kept" && b.kind === "kept");
}

// T150/T152: cặp bị chặn mà có dòng được nới/cứu thì CHỈ bỏ dòng đó, rồi soát lại hàng mới cho tới khi ổn định.
// Mỗi vòng chỉ soát các cặp MỚI tạo ra (cặp cũ cho kết quả như trước) nên chạy tuyến tính theo số dòng.
export function dropRelaxedInBlockedPairs(entries, isPairBlocked) {
  const live = entries.filter((entry) => entry.kind === "skeleton" || entry.kind === "kept");
  const prev = live.map((_, i) => i - 1);
  const next = live.map((_, i) => i + 1);
  let lefts = live.slice(1).map((_, i) => i); // chỉ số dòng bên trái của cặp cần soát, tăng dần
  while (lefts.length) {
    const drop = new Set();
    for (const i of lefts) {
      const [a, b] = [live[i], live[next[i]]];
      if (a.kind === "skeleton" || b.kind === "skeleton" || (!a.relaxed && !b.relaxed)) continue;
      if (!isPairBlocked(a.text, b.text)) continue;
      if (a.relaxed) drop.add(i);
      if (b.relaxed) drop.add(next[i]);
    }
    // Gỡ theo thứ tự tăng dần: hàng xóm trái ghi lại lúc gỡ chắc chắn còn sống
    const touched = new Set();
    for (const i of [...drop].sort((x, y) => x - y)) {
      live[i].kind = "dropped";
      if (prev[i] >= 0) {
        next[prev[i]] = next[i];
        touched.add(prev[i]);
      }
      if (next[i] < live.length) prev[next[i]] = prev[i];
    }
    lefts = [...touched].filter((i) => live[i].kind !== "dropped" && next[i] < live.length);
  }
}

export function dropBlockedPairs(entries, isPairBlocked) {
  // Bỏ dòng được nới trước để dòng bên cạnh không bị mất oan so với khi chưa nới
  dropRelaxedInBlockedPairs(entries, isPairBlocked);

  const pairDropped = new Set();
  for (const [a, b] of adjacentKeptPairs(entries)) {
    if (isPairBlocked(a.text, b.text)) pairDropped.add(a).add(b);
  }
  for (const entry of pairDropped) entry.kind = "dropped";
}
