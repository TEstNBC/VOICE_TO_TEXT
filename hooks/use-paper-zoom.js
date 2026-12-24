"use client";

// Mức phóng của tờ giấy: mặc định "Vừa khung" theo bề rộng khung chứa, hoặc mức bác sĩ tự chọn từ 50% đến 200%.

import { useCallback, useLayoutEffect, useRef, useState } from "react";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const MIN_FIT_ZOOM = 0.25; // khung 360px cần nhỏ hơn 50% mới thấy trọn bề ngang tờ A4
const STEP = 0.1;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value) => Math.round(value * 100) / 100;

// frameRef gắn vào khung cuộn; bề rộng đo được đã trừ padding và thanh cuộn
export function usePaperZoom(pageWidth) {
  const [frameWidth, setFrameWidth] = useState(0);
  const [manualZoom, setManualZoom] = useState(null); // null = Vừa khung
  const nodeRef = useRef(null);
  const lastZoomRef = useRef(0);

  const frameRef = useCallback((node) => {
    if (!node) return undefined;
    nodeRef.current = node;
    const observer = new ResizeObserver(([entry]) => {
      // Khung đang ẩn có bề rộng 0: giữ mức cũ
      if (entry.contentRect.width > 0) setFrameWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      nodeRef.current = null;
    };
  }, []);

  // Làm tròn xuống để tờ giấy không rộng hơn khung vài phần pixel rồi hiện thanh cuộn ngang
  const fitZoom = frameWidth > 0 && pageWidth > 0
    ? clamp(Math.floor((frameWidth / pageWidth) * 1000) / 1000, MIN_FIT_ZOOM, MAX_ZOOM)
    : 1;
  const zoom = manualZoom ?? fitZoom;

  // Đổi mức phóng thì giữ nguyên chỗ đang đọc
  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (node && lastZoomRef.current > 0) node.scrollTop *= zoom / lastZoomRef.current;
    lastZoomRef.current = zoom;
  }, [zoom]);

  return {
    frameRef,
    zoom,
    isFit: manualZoom === null,
    canZoomIn: zoom < MAX_ZOOM,
    canZoomOut: zoom > MIN_ZOOM,
    zoomIn: () => setManualZoom(clamp(round(zoom + STEP), MIN_ZOOM, MAX_ZOOM)),
    zoomOut: () => setManualZoom(clamp(round(zoom - STEP), MIN_ZOOM, MAX_ZOOM)),
    resetZoom: () => setManualZoom(1),
    fitToFrame: () => setManualZoom(null),
  };
}
