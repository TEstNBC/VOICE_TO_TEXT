"use client";

// Hook quản lý gọi endpoint gộp hồ sơ (/api/gop-ho-so hoặc /api/agent-runs) thành bản nháp có gắn nhãn nguồn từng dòng.
// Chặn bấm đúp đồng bộ qua ref, khóa theo targetCaseId, giữ nguyên bản nháp cũ khi lỗi và tự hủy khi đổi ca/unmount.

import { useCallback, useEffect, useRef, useState } from "react";
import { buildMergeRequest, buildUnreadFileWarnings, withExtraRunFields } from "@/lib/agents/agent-run-request";

const DEFAULT_MERGE_ENDPOINT = "/api/gop-ho-so";
const AGENT_CHAIN_ENDPOINT = "/api/agent-runs";

// Lọc danh sách trắng metadata agentRun từ phản hồi API; bỏ toàn bộ trường lạ để không giữ dữ liệu ngoài hợp đồng
function sanitizeAgentRun(raw) {
  if (!raw || typeof raw !== "object") return null;
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const steps = [];

  for (const step of rawSteps) {
    if (!step || typeof step !== "object") continue;
    const safeStep = {
      agentId: typeof step.agentId === "string" ? step.agentId : "",
      status: typeof step.status === "string" ? step.status : "",
      durationMs:
        typeof step.durationMs === "number" && Number.isFinite(step.durationMs) && step.durationMs >= 0
          ? step.durationMs
          : 0,
      attempts:
        typeof step.attempts === "number" && Number.isFinite(step.attempts) && step.attempts >= 0
          ? step.attempts
          : 0,
    };
    // Chỉ giữ mã lỗi ngắn dạng định danh, không giữ chuỗi tự do
    if (typeof step.error === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(step.error)) {
      safeStep.error = step.error;
    }
    steps.push(safeStep);
  }

  return {
    status: typeof raw.status === "string" ? raw.status : "",
    degraded: Boolean(raw.degraded),
    steps,
  };
}

// Hook điều phối trạng thái gộp hồ sơ, metadata Demo/Live, agentRun và xử lý lỗi cho khối MergePanel
export function useMergeDraft({ caseId, endpoint = DEFAULT_MERGE_ENDPOINT, onMerged, onNotify, getCompareImages }) {
  const [isMerging, setIsMerging] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [mergeMeta, setMergeMeta] = useState(null);
  const [agentRun, setAgentRun] = useState(null);

  const isMergingRef = useRef(false);
  const abortControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const latestRef = useRef({});

  // Đồng bộ callback mới nhất vào ref sau mỗi lần render
  useEffect(() => {
    latestRef.current = { onMerged, onNotify, getCompareImages };
  });

  // Hủy request gộp hồ sơ đang chạy và đặt lại trạng thái hiển thị
  const abortMerge = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
    isMergingRef.current = false;
    setIsMerging(false);
    setErrorMessage("");
    setMergeMeta(null);
    setAgentRun(null);
  }, []);

  // Tự động hủy request và xóa badge/lỗi khi chuyển ca khám hoặc rời màn hình
  useEffect(() => () => abortMerge(), [caseId, abortMerge]);

  const clearError = useCallback(() => setErrorMessage(""), []);

  // Gửi 4 nguồn lên POST /api/gop-ho-so và chỉ cập nhật bản nháp nếu vẫn thuộc đúng ca đã gửi
  const mergeDraft = useCallback(
    async ({ speechText, handwritingText, labItems, doctorNote, keptSymptoms = null }) => {
      if (!caseId || isMergingRef.current) return;

      const hasAnySource =
        Boolean(String(speechText ?? "").trim()) ||
        Boolean(String(handwritingText ?? "").trim()) ||
        (Array.isArray(labItems) && labItems.length > 0) ||
        Boolean(String(doctorNote ?? "").trim());

      if (!hasAnySource) {
        setErrorMessage("Chưa có dữ liệu từ nguồn nào để gộp bản nháp.");
        latestRef.current.onNotify?.("Chưa có nội dung để gộp.");
        return;
      }

      isMergingRef.current = true;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const myRequestId = requestIdRef.current + 1;
      requestIdRef.current = myRequestId;
      const targetCaseId = caseId;

      setErrorMessage("");
      setAgentRun(null);
      setIsMerging(true);

      try {
        const payload = {
          caseId: targetCaseId,
          speechText: String(speechText ?? ""),
          handwritingText: String(handwritingText ?? ""),
          labItems: Array.isArray(labItems) ? labItems : [],
          doctorNote: String(doctorNote ?? ""),
          ...(keptSymptoms !== null && keptSymptoms !== undefined ? { keptSymptoms } : {}),
        };
        // Chuỗi agent có ảnh đã che thì gửi FormData để A2/A3 đối chiếu; còn lại gửi JSON
        const images = latestRef.current.getCompareImages?.();
        const response = await fetch(endpoint, {
          method: "POST",
          ...buildMergeRequest({ endpoint, payload, images }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));

        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (controller.signal.aborted || requestIdRef.current !== myRequestId) {
          return;
        }

        const safeAgentRun = data?.agentRun
          ? withExtraRunFields(sanitizeAgentRun(data.agentRun), data.agentRun, buildUnreadFileWarnings({ payload, images }))
          : null;

        if (!response.ok) {
          isMergingRef.current = false;
          if (safeAgentRun) setAgentRun(safeAgentRun);
          setErrorMessage(data?.error || "Không thể gộp thông tin hồ sơ lúc này.");
          setIsMerging(false);
          return;
        }

        const draft = typeof data?.draft === "string" ? data.draft : "";
        const meta = {
          mode: data?.mode === "demo" ? "demo" : "live",
          provider: typeof data?.provider === "string" ? data.provider : "",
        };

        isMergingRef.current = false;
        setMergeMeta(meta);
        setAgentRun(safeAgentRun);
        setIsMerging(false);
        latestRef.current.onMerged?.(targetCaseId, draft, meta);
        latestRef.current.onNotify?.(
          endpoint === AGENT_CHAIN_ENDPOINT
            ? "Đã gộp thông tin bằng chuỗi agent (thử nghiệm)."
            : meta.mode === "demo"
              ? "Đã gộp thông tin theo từng nguồn (Chế độ Demo)."
              : "Đã gộp thông tin hồ sơ theo từng nguồn."
        );
      } catch {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (!controller.signal.aborted && requestIdRef.current === myRequestId) {
          isMergingRef.current = false;
          setErrorMessage("Không kết nối được tới máy chủ để gộp thông tin hồ sơ.");
          setIsMerging(false);
        }
      }
    },
    [caseId, endpoint]
  );

  return {
    isMerging,
    errorMessage,
    mergeMeta,
    agentRun,
    mergeDraft,
    abortMerge,
    clearError,
  };
}
