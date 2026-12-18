"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useGenerationErrorHandler } from "@/hooks/use-generation-error-handler";
import {
  createExcalidrawImageElement,
  fetchAsDataURL,
} from "@/lib/canvas-elements";
import {
  createImageGeneratorElement,
  isImageGeneratorElement,
  updateImageGeneratorElement,
} from "@/lib/canvas-image-generator";
import {
  isVideoGeneratorElement,
  updateVideoGeneratorElement,
} from "@/lib/canvas-video-generator";
import {
  cancelJob,
  fetchJob,
  generateImageDirect,
  generateVideoDirect,
  type AsyncJobAcceptedResponse,
} from "@/lib/server-api";

export type CanvasGenTaskStatus = "queued" | "running" | "succeeded" | "failed";

export type CanvasGenTask = {
  id: string;
  kind: "image" | "video";
  elementId: string;
  resultElementId?: string | undefined;
  jobId?: string | undefined;
  prompt: string;
  model: string;
  status: CanvasGenTaskStatus;
  errorMessage?: string | undefined;
  startedAt: number;
  completedAt?: number | undefined;
};

export type SubmitImageBatchInput = {
  primaryElementId: string;
  prompt: string;
  model: string;
  aspectRatio: string;
  quality: string;
  inputImages?: string[] | undefined;
  stylePreset?: string | undefined;
  batchCount: 1 | 2 | 4;
};

export type SubmitVideoInput = {
  elementId: string;
  prompt: string;
  model: string;
  aspectRatio: string;
  duration: number;
  resolution: string;
  inputImages?: string[] | undefined;
  enableAudio?: boolean | undefined;
  cameraMotion?: string | undefined;
};

const POLL_INTERVAL_MS = 2500;
const MAX_POLL_MS = 10 * 60 * 1000;
const TERMINAL_FAILURE = new Set(["failed", "dead_letter", "canceled"]);

function generateShortId(): string {
  return (
    Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
  ).slice(0, 20);
}

function isAsyncAccepted(
  res: unknown,
): res is AsyncJobAcceptedResponse {
  return (
    typeof res === "object" &&
    res !== null &&
    "async" in res &&
    (res as { async?: unknown }).async === true &&
    typeof (res as { jobId?: unknown }).jobId === "string"
  );
}

export function useCanvasGenerationJobs(options: {
  excalidrawApi: any;
  accessToken: string;
  projectId?: string;
  canvasId?: string;
}) {
  const { excalidrawApi, accessToken, projectId, canvasId } = options;
  const [tasks, setTasks] = useState<CanvasGenTask[]>([]);
  const { handleGenerationError } = useGenerationErrorHandler();

  const apiRef = useRef(excalidrawApi);
  apiRef.current = excalidrawApi;
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const canvasIdRef = useRef(canvasId);
  canvasIdRef.current = canvasId;

  const activeTimersRef = useRef<Map<string, ReturnType<typeof setInterval>>>(
    new Map(),
  );
  const resumedOnceRef = useRef(false);

  // Clean up intervals on canvas page unmount
  useEffect(() => {
    return () => {
      for (const timer of activeTimersRef.current.values()) {
        clearInterval(timer);
      }
      activeTimersRef.current.clear();
    };
  }, []);

  const updateTask = useCallback(
    (taskId: string, patch: Partial<CanvasGenTask>) => {
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
      );
    },
    [],
  );

  /** Replace an image-generator placeholder with the real generated image element. */
  const finalizeImageOnCanvas = useCallback(
    async (
      placeholderId: string,
      result: {
        url: string;
        mimeType?: string | undefined;
        prompt: string;
        model: string;
        aspectRatio: string;
        quality: string;
        stylePreset?: string | undefined;
        inputImages?: string[] | undefined;
        batchGroupId?: string | undefined;
      },
    ): Promise<string | undefined> => {
      const api = apiRef.current;
      if (!api) return undefined;

      const dataURL = await fetchAsDataURL(result.url);
      const fileId = generateShortId();
      api.addFiles([
        {
          id: fileId,
          dataURL,
          mimeType: result.mimeType ?? "image/png",
          created: Date.now(),
        },
      ]);

      const elements = api.getSceneElements();
      const placeholder = elements.find((el: any) => el.id === placeholderId);
      const x = placeholder?.x ?? 100;
      const y = placeholder?.y ?? 100;
      const width = placeholder?.width ?? 400;
      const height = placeholder?.height ?? 400;

      const imageElement = createExcalidrawImageElement({
        fileId,
        x,
        y,
        width,
        height,
        title: result.prompt.trim().slice(0, 60),
        source: "generated",
        storageUrl: result.url,
        generationMeta: {
          prompt: result.prompt.trim(),
          model: result.model,
          aspectRatio: result.aspectRatio,
          quality: result.quality,
          ...(result.stylePreset ? { stylePreset: result.stylePreset } : {}),
          ...(result.inputImages?.length
            ? { inputImages: result.inputImages }
            : {}),
          ...(result.batchGroupId ? { batchGroupId: result.batchGroupId } : {}),
          generatedAt: Date.now(),
        },
      });

      const updated = elements.map((el: any) =>
        el.id === placeholderId ? { ...el, isDeleted: true } : el,
      );
      api.updateScene({
        elements: [...updated, imageElement],
        captureUpdate: "IMMEDIATELY",
      });
      return imageElement.id as string;
    },
    [],
  );

  /** Replace a video-generator placeholder with the real embeddable video element. */
  const finalizeVideoOnCanvas = useCallback(
    async (
      placeholderId: string,
      result: {
        url: string;
        mimeType?: string | undefined;
        durationSeconds?: number | undefined;
        prompt: string;
        model: string;
        aspectRatio: string;
        resolution: string;
        enableAudio?: boolean | undefined;
        cameraMotion?: string | undefined;
        inputImages?: string[] | undefined;
      },
    ): Promise<string | undefined> => {
      const api = apiRef.current;
      if (!api) return undefined;

      const { convertToExcalidrawElements } = await import(
        "@excalidraw/excalidraw"
      );

      const elements = api.getSceneElements();
      const placeholder = elements.find((el: any) => el.id === placeholderId);
      const x = placeholder?.x ?? 100;
      const y = placeholder?.y ?? 100;
      const width = placeholder?.width ?? 400;
      const height = placeholder?.height ?? 225;

      const newElements = convertToExcalidrawElements([
        {
          type: "embeddable",
          link: result.url,
          x,
          y,
          width,
          height,
          customData: {
            isVideo: true,
            source: "generated",
            mimeType: result.mimeType ?? "video/mp4",
            durationSeconds: result.durationSeconds,
            title: result.prompt.trim().slice(0, 60),
            prompt: result.prompt.trim(),
            model: result.model,
            aspectRatio: result.aspectRatio,
            resolution: result.resolution,
            enableAudio: result.enableAudio,
            ...(result.cameraMotion ? { cameraMotion: result.cameraMotion } : {}),
            ...(result.inputImages?.length
              ? { inputImages: result.inputImages }
              : {}),
            generatedAt: Date.now(),
          },
        } as any,
      ]);

      const updated = elements.map((el: any) =>
        el.id === placeholderId ? { ...el, isDeleted: true } : el,
      );
      api.updateScene({
        elements: [...updated, ...newElements],
        captureUpdate: "IMMEDIATELY",
      });

      return newElements[0]?.id as string | undefined;
    },
    [],
  );

  /** Start polling an async PGMQ job and finalize its placeholder on completion. */
  const startJobPolling = useCallback(
    (params: {
      taskId: string;
      jobId: string;
      kind: "image" | "video";
      elementId: string;
      prompt: string;
      model: string;
      aspectRatio: string;
      quality?: string | undefined;
      resolution?: string | undefined;
      duration?: number | undefined;
      enableAudio?: boolean | undefined;
      stylePreset?: string | undefined;
      cameraMotion?: string | undefined;
      inputImages?: string[] | undefined;
      batchGroupId?: string | undefined;
    }) => {
      const { taskId, jobId, kind, elementId } = params;
      if (activeTimersRef.current.has(taskId)) return;

      const startedAt = Date.now();

      const stop = () => {
        const timer = activeTimersRef.current.get(taskId);
        if (timer) {
          clearInterval(timer);
          activeTimersRef.current.delete(taskId);
        }
      };

      const pollOnce = async () => {
        if (Date.now() - startedAt > MAX_POLL_MS) {
          stop();
          updateTask(taskId, {
            status: "failed",
            errorMessage: "生成超时，请重试",
            completedAt: Date.now(),
          });
          if (apiRef.current) {
            if (kind === "image") {
              updateImageGeneratorElement(apiRef.current, elementId, {
                status: "error",
                errorMessage: "生成超时",
              });
            } else {
              updateVideoGeneratorElement(apiRef.current, elementId, {
                status: "error",
                errorMessage: "生成超时",
              });
            }
          }
          return;
        }

        const token = tokenRef.current;
        if (!token) {
          stop();
          return;
        }

        try {
          const { job } = await fetchJob(token, jobId);

          if (job.status === "running") {
            updateTask(taskId, { status: "running" });
          }

          if (job.status === "succeeded" && job.result) {
            stop();
            const r = job.result as Record<string, unknown>;
            const url =
              (typeof r.signed_url === "string" && r.signed_url) ||
              (typeof r.url === "string" && r.url) ||
              "";
            if (!url) {
              throw new Error("Empty asset URL returned by worker");
            }

            let resultElementId: string | undefined;
            if (kind === "image") {
              resultElementId = await finalizeImageOnCanvas(elementId, {
                url,
                mimeType:
                  typeof r.mime_type === "string" ? r.mime_type : "image/png",
                prompt: params.prompt,
                model: params.model,
                aspectRatio: params.aspectRatio,
                quality: params.quality ?? "hd",
                ...(params.stylePreset ? { stylePreset: params.stylePreset } : {}),
                ...(params.inputImages?.length
                  ? { inputImages: params.inputImages }
                  : {}),
                ...(params.batchGroupId
                  ? { batchGroupId: params.batchGroupId }
                  : {}),
              });
            } else {
              resultElementId = await finalizeVideoOnCanvas(elementId, {
                url,
                mimeType:
                  typeof r.mime_type === "string" ? r.mime_type : "video/mp4",
                durationSeconds:
                  typeof r.duration_seconds === "number"
                    ? r.duration_seconds
                    : params.duration,
                prompt: params.prompt,
                model: params.model,
                aspectRatio: params.aspectRatio,
                resolution: params.resolution ?? "720p",
                enableAudio: params.enableAudio,
                ...(params.cameraMotion
                  ? { cameraMotion: params.cameraMotion }
                  : {}),
                ...(params.inputImages?.length
                  ? { inputImages: params.inputImages }
                  : {}),
                ...(params.batchGroupId
                  ? { batchGroupId: params.batchGroupId }
                  : {}),
              });
            }

            updateTask(taskId, {
              status: "succeeded",
              ...(resultElementId ? { resultElementId } : {}),
              completedAt: Date.now(),
            });
            return;
          }

          if (
            TERMINAL_FAILURE.has(job.status) &&
            (job.status !== "failed" || job.attempt_count >= job.max_attempts)
          ) {
            stop();
            const msg = job.error_message ?? "生成失败，请重试";
            updateTask(taskId, {
              status: "failed",
              errorMessage: msg,
              completedAt: Date.now(),
            });
            if (apiRef.current) {
              if (kind === "image") {
                updateImageGeneratorElement(apiRef.current, elementId, {
                  status: "error",
                  errorMessage: msg,
                });
              } else {
                updateVideoGeneratorElement(apiRef.current, elementId, {
                  status: "error",
                  errorMessage: msg,
                });
              }
            }
          }
        } catch (err) {
          console.warn(`[canvas-jobs] poll error for ${jobId}:`, err);
        }
      };

      const timer = setInterval(() => {
        void pollOnce();
      }, POLL_INTERVAL_MS);
      activeTimersRef.current.set(taskId, timer);
    },
    [finalizeImageOnCanvas, finalizeVideoOnCanvas, updateTask],
  );

  // Auto-resume any generating placeholders that already have a jobId on mount
  useEffect(() => {
    if (!excalidrawApi || resumedOnceRef.current) return;
    resumedOnceRef.current = true;

    const elements = excalidrawApi.getSceneElements() as any[];
    for (const el of elements) {
      if (el.isDeleted) continue;
      const elId = String(el.id ?? "");
      if (!elId) continue;
      if (
        isImageGeneratorElement(el) &&
        el.customData.status === "generating" &&
        el.customData.jobId
      ) {
        const taskId = `resume-${elId}`;
        const jobId = el.customData.jobId;
        setTasks((prev) => [
          ...prev,
          {
            id: taskId,
            kind: "image",
            elementId: elId,
            jobId,
            prompt: el.customData.prompt,
            model: el.customData.model,
            status: "running",
            startedAt: Date.now(),
          },
        ]);
        startJobPolling({
          taskId,
          jobId,
          kind: "image",
          elementId: elId,
          prompt: el.customData.prompt,
          model: el.customData.model,
          aspectRatio: el.customData.aspectRatio,
          quality: el.customData.quality,
          stylePreset: el.customData.stylePreset,
          inputImages: el.customData.inputImages,
        });
      } else if (
        isVideoGeneratorElement(el) &&
        el.customData.status === "generating" &&
        el.customData.jobId
      ) {
        const taskId = `resume-${elId}`;
        const jobId = el.customData.jobId;
        setTasks((prev) => [
          ...prev,
          {
            id: taskId,
            kind: "video",
            elementId: elId,
            jobId,
            prompt: el.customData.prompt,
            model: el.customData.model,
            status: "running",
            startedAt: Date.now(),
          },
        ]);
        startJobPolling({
          taskId,
          jobId,
          kind: "video",
          elementId: elId,
          prompt: el.customData.prompt,
          model: el.customData.model,
          aspectRatio: el.customData.aspectRatio,
          duration: el.customData.duration,
          resolution: el.customData.resolution,
          enableAudio: el.customData.enableAudio,
          cameraMotion: el.customData.cameraMotion,
          inputImages: el.customData.inputImages,
        });
      }
    }
  }, [excalidrawApi, startJobPolling]);

  /** Submit 1, 2, or 4 image generations in parallel (non-blocking). */
  const submitImageBatch = useCallback(
    async (input: SubmitImageBatchInput): Promise<{ ok: boolean; error?: string }> => {
      const api = apiRef.current;
      const token = tokenRef.current;
      if (!api || !token) return { ok: false, error: "画布未就绪" };

      const elements = api.getSceneElements();
      const primary = elements.find((el: any) => el.id === input.primaryElementId);
      if (!primary) return { ok: false, error: "未找到生成占位框" };

      const GAP = 24;
      const targetElementIds: string[] = [input.primaryElementId];
      const batchGroupId =
        input.batchCount > 1 ? `batch-${Date.now()}-${generateShortId().slice(0, 6)}` : undefined;

      // Create sibling placeholders arranged neatly in a grid for batchCount 2 or 4
      for (let i = 1; i < input.batchCount; i++) {
        const col = input.batchCount === 4 ? i % 2 : i;
        const row = input.batchCount === 4 ? Math.floor(i / 2) : 0;
        const siblingId = createImageGeneratorElement(api, {
          aspectRatio: input.aspectRatio,
          model: input.model,
          quality: input.quality,
          prompt: input.prompt,
          ...(input.inputImages?.length ? { inputImages: input.inputImages } : {}),
          ...(input.stylePreset ? { stylePreset: input.stylePreset } : {}),
          batchCount: 1,
          x: primary.x + col * (primary.width + GAP),
          y: primary.y + row * (primary.height + GAP),
          width: primary.width,
          height: primary.height,
        });
        targetElementIds.push(siblingId);
      }

      // Mark all target placeholders as generating
      for (const elId of targetElementIds) {
        updateImageGeneratorElement(api, elId, {
          status: "generating",
          prompt: input.prompt,
          model: input.model,
          aspectRatio: input.aspectRatio,
          quality: input.quality,
          stylePreset: input.stylePreset,
          inputImages: input.inputImages,
          batchCount: input.batchCount,
          errorMessage: undefined,
        });
      }

      // Kick off each slot independently without blocking UI interaction
      let firstError: string | undefined;
      await Promise.all(
        targetElementIds.map(async (elId) => {
          const taskId = `img-${elId}-${Date.now()}`;
          setTasks((prev) => [
            {
              id: taskId,
              kind: "image",
              elementId: elId,
              prompt: input.prompt,
              model: input.model,
              status: "queued",
              startedAt: Date.now(),
            },
            ...prev.slice(0, 19),
          ]);

          try {
            const res = await generateImageDirect(token, input.prompt, {
              model: input.model,
              aspectRatio: input.aspectRatio,
              quality: input.quality,
              ...(input.inputImages?.length
                ? { inputImages: input.inputImages }
                : {}),
              ...(projectIdRef.current
                ? { projectId: projectIdRef.current }
                : {}),
              ...(canvasIdRef.current ? { canvasId: canvasIdRef.current } : {}),
              async: true,
            });

            if (isAsyncAccepted(res)) {
              updateTask(taskId, { jobId: res.jobId, status: "running" });
              updateImageGeneratorElement(api, elId, { jobId: res.jobId });
              startJobPolling({
                taskId,
                jobId: res.jobId,
                kind: "image",
                elementId: elId,
                prompt: input.prompt,
                model: input.model,
                aspectRatio: input.aspectRatio,
                quality: input.quality,
                stylePreset: input.stylePreset,
                inputImages: input.inputImages,
                batchGroupId,
              });
            } else {
              // Synchronous fallback when worker queue is not enabled
              const resultElementId = await finalizeImageOnCanvas(elId, {
                url: res.url,
                mimeType: res.mimeType,
                prompt: input.prompt,
                model: input.model,
                aspectRatio: input.aspectRatio,
                quality: input.quality,
                stylePreset: input.stylePreset,
                inputImages: input.inputImages,
                batchGroupId,
              });
              updateTask(taskId, {
                status: "succeeded",
                ...(resultElementId ? { resultElementId } : {}),
                completedAt: Date.now(),
              });
            }
          } catch (err) {
            const handled = handleGenerationError(err);
            const msg =
              err instanceof Error ? err.message : "图片生成失败，请重试或更换模型";
            if (!handled && !firstError) firstError = msg;
            updateTask(taskId, {
              status: "failed",
              errorMessage: msg,
              completedAt: Date.now(),
            });
            updateImageGeneratorElement(api, elId, {
              status: "error",
              errorMessage: "生成失败",
            });
          }
        }),
      );

      return firstError ? { ok: false, error: firstError } : { ok: true };
    },
    [
      finalizeImageOnCanvas,
      handleGenerationError,
      startJobPolling,
      updateTask,
    ],
  );

  /** Submit a non-blocking video generation job. */
  const submitVideo = useCallback(
    async (input: SubmitVideoInput): Promise<{ ok: boolean; error?: string }> => {
      const api = apiRef.current;
      const token = tokenRef.current;
      if (!api || !token) return { ok: false, error: "画布未就绪" };

      const taskId = `vid-${input.elementId}-${Date.now()}`;
      updateVideoGeneratorElement(api, input.elementId, {
        status: "generating",
        prompt: input.prompt,
        model: input.model,
        aspectRatio: input.aspectRatio,
        duration: input.duration,
        resolution: input.resolution,
        enableAudio: input.enableAudio,
        cameraMotion: input.cameraMotion,
        inputImages: input.inputImages,
        errorMessage: undefined,
      });

      setTasks((prev) => [
        {
          id: taskId,
          kind: "video",
          elementId: input.elementId,
          prompt: input.prompt,
          model: input.model,
          status: "queued",
          startedAt: Date.now(),
        },
        ...prev.slice(0, 19),
      ]);

      try {
        const res = await generateVideoDirect(token, input.prompt, {
          model: input.model,
          duration: input.duration,
          resolution: input.resolution,
          aspectRatio: input.aspectRatio,
          ...(input.inputImages?.length
            ? { inputImages: input.inputImages }
            : {}),
          ...(input.enableAudio != null
            ? { enableAudio: input.enableAudio }
            : {}),
          ...(projectIdRef.current ? { projectId: projectIdRef.current } : {}),
          ...(canvasIdRef.current ? { canvasId: canvasIdRef.current } : {}),
          async: true,
        });

        if (isAsyncAccepted(res)) {
          updateTask(taskId, { jobId: res.jobId, status: "running" });
          updateVideoGeneratorElement(api, input.elementId, {
            jobId: res.jobId,
          });
          startJobPolling({
            taskId,
            jobId: res.jobId,
            kind: "video",
            elementId: input.elementId,
            prompt: input.prompt,
            model: input.model,
            aspectRatio: input.aspectRatio,
            duration: input.duration,
            resolution: input.resolution,
            enableAudio: input.enableAudio,
            cameraMotion: input.cameraMotion,
            inputImages: input.inputImages,
          });
        } else {
          const resultElementId = await finalizeVideoOnCanvas(input.elementId, {
            url: res.url,
            mimeType: res.mimeType,
            durationSeconds: res.durationSeconds,
            prompt: input.prompt,
            model: input.model,
            aspectRatio: input.aspectRatio,
            resolution: input.resolution,
            enableAudio: input.enableAudio,
            cameraMotion: input.cameraMotion,
            inputImages: input.inputImages,
          });
          updateTask(taskId, {
            status: "succeeded",
            ...(resultElementId ? { resultElementId } : {}),
            completedAt: Date.now(),
          });
        }

        return { ok: true };
      } catch (err) {
        const handled = handleGenerationError(err);
        const msg =
          err instanceof Error ? err.message : "视频生成失败，请重试或更换模型";
        updateTask(taskId, {
          status: "failed",
          errorMessage: msg,
          completedAt: Date.now(),
        });
        updateVideoGeneratorElement(api, input.elementId, {
          status: "error",
          errorMessage: "生成失败",
        });
        return handled ? { ok: false } : { ok: false, error: msg };
      }
    },
    [
      finalizeVideoOnCanvas,
      handleGenerationError,
      startJobPolling,
      updateTask,
    ],
  );

  const cancelTask = useCallback(
    async (task: CanvasGenTask) => {
      const timer = activeTimersRef.current.get(task.id);
      if (timer) {
        clearInterval(timer);
        activeTimersRef.current.delete(task.id);
      }
      if (task.jobId && tokenRef.current) {
        await cancelJob(tokenRef.current, task.jobId).catch(() => {});
      }
      updateTask(task.id, {
        status: "failed",
        errorMessage: "已取消",
        completedAt: Date.now(),
      });
      if (apiRef.current) {
        if (task.kind === "image") {
          updateImageGeneratorElement(apiRef.current, task.elementId, {
            status: "idle",
            jobId: undefined,
          });
        } else {
          updateVideoGeneratorElement(apiRef.current, task.elementId, {
            status: "idle",
            jobId: undefined,
          });
        }
      }
    },
    [updateTask],
  );

  const clearFinishedTasks = useCallback(() => {
    setTasks((prev) =>
      prev.filter((t) => t.status === "queued" || t.status === "running"),
    );
  }, []);

  const focusTaskElement = useCallback((task: CanvasGenTask) => {
    const api = apiRef.current;
    if (!api) return;
    const targetId = task.resultElementId ?? task.elementId;
    const elements = api.getSceneElements();
    const target = elements.find((el: any) => el.id === targetId && !el.isDeleted);
    if (!target) return;
    api.updateScene({
      appState: { selectedElementIds: { [target.id]: true } },
    });
    if (typeof api.scrollToContent === "function") {
      api.scrollToContent([target], { fitToViewport: false, animate: true });
    }
  }, []);

  return {
    tasks,
    submitImageBatch,
    submitVideo,
    cancelTask,
    clearFinishedTasks,
    focusTaskElement,
  };
}
