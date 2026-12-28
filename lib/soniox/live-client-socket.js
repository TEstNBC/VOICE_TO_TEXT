// Gắn các handler WebSocket (mở, nhận tin, ngắt) cho phiên Soniox Live; tách từ live-client.js, giữ nguyên hành vi.
// ctx là các hàm/giá trị của phiên: isDead, isStopping, getStream, getAssembler, setRecorder, ...

import { buildSonioxStartConfig, SONIOX_RECORDER_TIMESLICE_MS } from "./constants.js";
import { MSG_NO_MIC_SUPPORT, MSG_SONIOX_ERROR, MSG_WS_INTERRUPTED } from "./live-client-helpers.js";

export function bindSocketHandlers(ws, ctx) {
  ws.onopen = () => {
    if (ctx.isDead()) return;
    ctx.clearConnectTimer();
    try {
      ws.send(JSON.stringify(buildSonioxStartConfig()));
      const recorder = new MediaRecorder(ctx.getStream());
      ctx.setRecorder(recorder);
      recorder.onerror = ctx.handleMediaEnded;
      recorder.ondataavailable = (event) => {
        if (!ctx.isAborted() && !ctx.isStopping() && event.data?.size > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(event.data);
        }
      };
      recorder.start(SONIOX_RECORDER_TIMESLICE_MS);
    } catch {
      return ctx.complete(MSG_NO_MIC_SUPPORT);
    }
    ctx.onOpen?.();
  };

  ws.onmessage = (event) => {
    if (ctx.isDead()) return;
    let payload;
    try { payload = JSON.parse(event.data); } catch { return; }
    if (payload?.error_code || payload?.error_message) return ctx.complete(MSG_SONIOX_ERROR);
    const assembler = ctx.getAssembler();
    if (assembler) ctx.onTranscript?.(assembler.ingestResponse(payload));
    if (payload?.finished === true) ctx.complete("");
  };

  const handleDisconnect = () => {
    if (!ctx.isDead()) ctx.complete(ctx.isStopping() ? "" : MSG_WS_INTERRUPTED);
  };
  ws.onerror = handleDisconnect;
  ws.onclose = handleDisconnect;
}
