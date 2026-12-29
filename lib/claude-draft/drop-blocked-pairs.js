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

export function dropBlockedPairs(entries, isPairBlocked) {
  // T150: cặp bị chặn mà có dòng được nới thì CHỈ bỏ dòng được nới, rồi soát lại hàng mới;
  // nhờ vậy dòng bên cạnh không bị mất oan so với khi chưa nới
  let changed = true;
  while (changed) {
    changed = false;
    for (const pair of adjacentKeptPairs(entries)) {
      const relaxed = pair.filter((entry) => entry.kind === "kept" && entry.relaxed);
      if (!relaxed.length || !isPairBlocked(pair[0].text, pair[1].text)) continue;
      for (const entry of relaxed) entry.kind = "dropped";
      changed = true;
    }
  }

  const pairDropped = new Set();
  for (const [a, b] of adjacentKeptPairs(entries)) {
    if (isPairBlocked(a.text, b.text)) pairDropped.add(a).add(b);
  }
  for (const entry of pairDropped) entry.kind = "dropped";
}
