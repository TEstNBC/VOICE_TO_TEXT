"use client";

// Hook đặt/xoá một số đo của ca đang mở (khối "Số đo"). Bị chặn khi ca khóa vì đi qua updateCurrentCaseDraft.
// path ví dụ ["bp","left","sys"]; value là { value, source, at } (số) hoặc chuỗi (ô "Sóng"); rỗng thì xoá.

import { useCallback } from "react";
import { setMeasure } from "@/lib/measures/measures-state";

export function useMeasureChange(updateCurrentCaseDraft) {
  return useCallback((path, value) => {
    const next = value === "" || value === undefined ? null : value;
    updateCurrentCaseDraft((prev) => ({ ...prev, measures: setMeasure(prev.measures, path, next) }));
  }, [updateCurrentCaseDraft]);
}
