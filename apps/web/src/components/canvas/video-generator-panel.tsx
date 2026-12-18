"use client";

import { getVideoCreditCost, type VideoResolution } from "@loomic/shared";
import {
  ArrowLeftRight,
  Camera,
  Layers,
  Plus,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  CanvasAssetPickerPopover,
  type PickedCanvasImage,
} from "@/components/canvas/canvas-asset-picker-popover";
import { ModelTierBadge } from "@/components/credits/model-tier-badge";
import type { SubmitVideoInput } from "@/hooks/use-canvas-generation-jobs";
import {
  resizeVideoGeneratorElement,
  updateVideoGeneratorElement,
  type VideoGeneratorData,
} from "@/lib/canvas-video-generator";
import {
  clampFloatingPanelPosition,
  enhanceVideoPrompt,
  VIDEO_CAMERA_PRESETS,
} from "@/lib/creation-presets";
import { fetchVideoModels, type VideoModelInfo } from "@/lib/server-api";
import { cn } from "@/lib/utils";

type VideoGeneratorPanelProps = {
  elementId: string;
  elementBounds: { x: number; y: number; width: number; height: number };
  data: VideoGeneratorData;
  excalidrawApi: any;
  accessToken: string;
  canvasScrollZoom: { scrollX: number; scrollY: number; zoom: number };
  onSubmitVideo: (
    input: SubmitVideoInput,
  ) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
};

type FrameAsset = {
  previewUrl: string;
  sourceUrl: string;
};

const ASPECT_RATIOS = ["16:9", "9:16"] as const;
const DURATIONS = [4, 5, 6, 8] as const;
const VIDEO_RESOLUTIONS = ["720p", "1080p", "4k"] as const;

function supportedResolutions(
  model?: VideoModelInfo,
): readonly VideoResolution[] {
  const max = model?.limits?.maxResolution;
  if (max === "2160p") return VIDEO_RESOLUTIONS;
  if (max === "1080p") return VIDEO_RESOLUTIONS.slice(0, 2);
  return VIDEO_RESOLUTIONS.slice(0, 1);
}

export function VideoGeneratorPanel({
  elementId,
  elementBounds,
  data,
  excalidrawApi,
  accessToken,
  canvasScrollZoom,
  onSubmitVideo,
  onClose,
}: VideoGeneratorPanelProps) {
  const [prompt, setPrompt] = useState(data.prompt);
  const [model, setModel] = useState(data.model);
  const [aspectRatio, setAspectRatio] = useState(data.aspectRatio);
  const [duration, setDuration] = useState(data.duration);
  const [resolution, setResolution] = useState(data.resolution);
  const [enableAudio, setEnableAudio] = useState(data.enableAudio ?? true);
  const [cameraMotion, setCameraMotion] = useState<string | undefined>(
    data.cameraMotion,
  );
  const [showCameraBar, setShowCameraBar] = useState(false);
  const [submitting, setSubmitting] = useState(data.status === "generating");
  const [error, setError] = useState<string | null>(data.errorMessage ?? null);
  const [models, setModels] = useState<VideoModelInfo[]>([]);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [showParamsPopover, setShowParamsPopover] = useState(false);
  const [pickingSlot, setPickingSlot] = useState<"first" | "last" | null>(null);
  const [dropSlot, setDropSlot] = useState<"first" | "last" | null>(null);
  const [firstFrame, setFirstFrame] = useState<FrameAsset | null>(() =>
    data.firstFrameUrl
      ? { previewUrl: data.firstFrameUrl, sourceUrl: data.firstFrameUrl }
      : null,
  );
  const [lastFrame, setLastFrame] = useState<FrameAsset | null>(() =>
    data.lastFrameUrl
      ? { previewUrl: data.lastFrameUrl, sourceUrl: data.lastFrameUrl }
      : null,
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const firstFrameInputRef = useRef<HTMLInputElement>(null);
  const lastFrameInputRef = useRef<HTMLInputElement>(null);

  // Sync local state when switching between different video placeholders
  useEffect(() => {
    setPrompt(data.prompt);
    setModel(data.model);
    setAspectRatio(data.aspectRatio);
    setDuration(data.duration);
    setResolution(data.resolution);
    setEnableAudio(data.enableAudio ?? true);
    setCameraMotion(data.cameraMotion);
    setSubmitting(data.status === "generating");
    setError(data.errorMessage ?? null);
    setFirstFrame(
      data.firstFrameUrl
        ? { previewUrl: data.firstFrameUrl, sourceUrl: data.firstFrameUrl }
        : null,
    );
    setLastFrame(
      data.lastFrameUrl
        ? { previewUrl: data.lastFrameUrl, sourceUrl: data.lastFrameUrl }
        : null,
    );
  }, [elementId]);

  useEffect(() => {
    let cancelled = false;
    fetchVideoModels(accessToken)
      .then((r) => {
        if (cancelled) return;
        setModels(r.models);
        setModel((current) => {
          if (r.models.length === 0 || r.models.some((m) => m.id === current)) {
            return current;
          }
          const fallback = r.models[0];
          if (!fallback) return current;
          updateVideoGeneratorElement(excalidrawApi, elementId, {
            model: fallback.id,
          });
          return fallback.id;
        });
      })
      .catch((err) => {
        console.warn("[video-gen] Failed to fetch models:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, excalidrawApi, elementId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowModelDropdown(false);
        setShowParamsPopover(false);
        setPickingSlot(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 132)}px`;
  }, [prompt]);

  const { left: screenX, top: screenY } = useMemo(
    () =>
      clampFloatingPanelPosition({
        elementBounds,
        canvasScrollZoom,
        panelWidth: 540,
        panelHeight: showCameraBar ? 310 : 250,
        placement: "below",
      }),
    [elementBounds, canvasScrollZoom, showCameraBar],
  );

  const currentModel = models.find((m) => m.id === model);
  const supportsAudio = currentModel?.capabilities?.audio !== false;
  const durationOptions = currentModel?.limits?.allowedDurations ?? DURATIONS;
  const resolutionOptions = supportedResolutions(currentModel);
  const currentPriceRate = currentModel?.pricing?.rates.find(
    (rate) => rate.resolution === resolution,
  );

  const currentCreditCost = useMemo(() => {
    if (currentModel) {
      const rates = currentModel.resolutionRates;
      const resKey = String(resolution ?? "720p").toLowerCase();
      const unitRate =
        (rates && typeof rates[resKey] === "number"
          ? rates[resKey]
          : undefined) ??
        (rates && resKey === "1080p" && typeof rates["2k"] === "number"
          ? rates["2k"]
          : undefined) ??
        (rates && typeof rates["720p"] === "number"
          ? rates["720p"]
          : undefined) ??
        currentModel.creditCost;
      if (typeof unitRate === "number") {
        return currentModel.billingMode === "per_second"
          ? Math.ceil(unitRate * Math.max(1, duration))
          : Math.ceil(unitRate);
      }
    }
    try {
      return getVideoCreditCost(model, duration, resolution as VideoResolution);
    } catch {
      return undefined;
    }
  }, [currentModel, duration, model, resolution]);

  const handleAspectRatioChange = useCallback(
    (ratio: string) => {
      setAspectRatio(ratio);
      resizeVideoGeneratorElement(excalidrawApi, elementId, ratio);
      updateVideoGeneratorElement(excalidrawApi, elementId, {
        aspectRatio: ratio,
      });
    },
    [excalidrawApi, elementId],
  );

  const handleDurationChange = useCallback(
    (d: number) => {
      setDuration(d);
      updateVideoGeneratorElement(excalidrawApi, elementId, { duration: d });
    },
    [excalidrawApi, elementId],
  );

  const handleResolutionChange = useCallback(
    (value: VideoResolution) => {
      setResolution(value);
      updateVideoGeneratorElement(excalidrawApi, elementId, {
        resolution: value,
      });
    },
    [excalidrawApi, elementId],
  );

  const handleModelChange = useCallback(
    (m: string) => {
      const selected = models.find((candidate) => candidate.id === m);
      const nextDurations: readonly number[] =
        selected?.limits?.allowedDurations ?? DURATIONS;
      const nextDuration = nextDurations.includes(duration)
        ? duration
        : (nextDurations[0] ?? duration);
      const nextResolutions = supportedResolutions(selected);
      const nextResolution = nextResolutions.includes(
        resolution as VideoResolution,
      )
        ? (resolution as VideoResolution)
        : (nextResolutions[0] ?? "720p");
      setModel(m);
      setDuration(nextDuration);
      setResolution(nextResolution);
      setShowModelDropdown(false);
      updateVideoGeneratorElement(excalidrawApi, elementId, {
        model: m,
        duration: nextDuration,
        resolution: nextResolution,
      });
    },
    [duration, excalidrawApi, elementId, models, resolution],
  );

  const applyFrame = useCallback(
    (slot: "first" | "last", frame: FrameAsset | null) => {
      if (slot === "first") {
        setFirstFrame(frame);
        updateVideoGeneratorElement(excalidrawApi, elementId, {
          firstFrameUrl: frame?.sourceUrl,
        });
      } else {
        setLastFrame(frame);
        updateVideoGeneratorElement(excalidrawApi, elementId, {
          lastFrameUrl: frame?.sourceUrl,
        });
      }
    },
    [excalidrawApi, elementId],
  );

  const loadFileIntoSlot = useCallback(
    (slot: "first" | "last", file: File) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        const url = reader.result as string;
        applyFrame(slot, { previewUrl: url, sourceUrl: url });
      };
      reader.readAsDataURL(file);
    },
    [applyFrame],
  );

  const handleFileUpload = useCallback(
    (slot: "first" | "last") => (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      loadFileIntoSlot(slot, file);
      e.target.value = "";
    },
    [loadFileIntoSlot],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const file = Array.from(e.clipboardData.items)
        .filter((item) => item.type.startsWith("image/"))
        .map((item) => item.getAsFile())
        .find((f): f is File => f !== null);
      if (!file) return;
      e.preventDefault();
      // Fill first frame if empty, otherwise fill last frame
      loadFileIntoSlot(firstFrame ? "last" : "first", file);
    },
    [firstFrame, loadFileIntoSlot],
  );

  const handleSwapFrames = useCallback(() => {
    const prevFirst = firstFrame;
    const prevLast = lastFrame;
    setFirstFrame(prevLast);
    setLastFrame(prevFirst);
    updateVideoGeneratorElement(excalidrawApi, elementId, {
      firstFrameUrl: prevLast?.sourceUrl,
      lastFrameUrl: prevFirst?.sourceUrl,
    });
  }, [firstFrame, lastFrame, excalidrawApi, elementId]);

  const handlePickCanvasFrame = useCallback(
    (img: PickedCanvasImage) => {
      if (!pickingSlot) return;
      applyFrame(pickingSlot, {
        previewUrl: img.previewUrl,
        sourceUrl: img.sourceUrl,
      });
    },
    [pickingSlot, applyFrame],
  );

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() || submitting) return;

    setSubmitting(true);
    setError(null);

    const segments = [prompt.trim()];
    if (cameraMotion) {
      const cam = VIDEO_CAMERA_PRESETS.find((c) => c.id === cameraMotion);
      if (cam && !segments[0]!.includes(cam.label)) {
        segments.push(cam.snippet);
      }
    }

    const inputImages: string[] = [];
    if (firstFrame) inputImages.push(firstFrame.sourceUrl);
    if (lastFrame) inputImages.push(lastFrame.sourceUrl);

    const res = await onSubmitVideo({
      elementId,
      prompt: segments.join("，"),
      model,
      aspectRatio,
      duration,
      resolution,
      ...(inputImages.length ? { inputImages } : {}),
      enableAudio: supportsAudio ? enableAudio : false,
      ...(cameraMotion ? { cameraMotion } : {}),
    });

    if (res.ok) {
      onClose();
    } else {
      if (res.error) setError(res.error);
      setSubmitting(false);
    }
  }, [
    prompt,
    submitting,
    cameraMotion,
    firstFrame,
    lastFrame,
    onSubmitVideo,
    elementId,
    model,
    aspectRatio,
    duration,
    resolution,
    supportsAudio,
    enableAudio,
    onClose,
  ]);

  const resolutionLabel = currentPriceRate?.displayResolution ?? resolution;
  const paramsLabel = `${aspectRatio} · ${duration}s · ${resolutionLabel}`;

  return createPortal(
    <div
      ref={panelRef}
      style={{ left: screenX, top: screenY }}
      className="fixed z-[100] w-[min(94vw,540px)] rounded-2xl border border-border bg-card/95 p-3 shadow-float backdrop-blur-lg"
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onPaste={handlePaste}
    >
      {/* First & Last Frame Slots with Local Upload + Pick from Canvas */}
      <div className="relative mb-2.5 flex items-center gap-2 border-b border-border/60 pb-2.5">
        <input
          ref={firstFrameInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileUpload("first")}
        />
        <input
          ref={lastFrameInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileUpload("last")}
        />

        {/* First Frame Card (supports drag-and-drop) */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDropSlot("first");
          }}
          onDragLeave={() => setDropSlot(null)}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDropSlot(null);
            const file = Array.from(e.dataTransfer.files).find((f) =>
              f.type.startsWith("image/"),
            );
            if (file) loadFileIntoSlot("first", file);
          }}
          className={cn(
            "flex items-center gap-1.5 rounded-xl border bg-muted/40 p-1.5 transition-colors",
            dropSlot === "first"
              ? "border-foreground ring-2 ring-foreground/20"
              : "border-border",
          )}
        >
          <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
            {firstFrame ? (
              <>
                <img
                  src={firstFrame.previewUrl}
                  alt="首帧"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  aria-label="清除首帧"
                  onClick={() => applyFrame("first", null)}
                  className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black"
                >
                  <X className="h-2.5 w-2.5" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => firstFrameInputRef.current?.click()}
                className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-muted-foreground hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-[10px]">首帧</span>
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1 pr-1">
            <span className="text-[10px] font-medium text-foreground">首帧</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => firstFrameInputRef.current?.click()}
                className="rounded-md bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
              >
                上传
              </button>
              <button
                type="button"
                onClick={() =>
                  setPickingSlot((prev) => (prev === "first" ? null : "first"))
                }
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]",
                  pickingSlot === "first"
                    ? "bg-foreground text-background"
                    : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                画布
              </button>
            </div>
          </div>
        </div>

        {/* Swap button */}
        <button
          type="button"
          onClick={handleSwapFrames}
          disabled={!firstFrame && !lastFrame}
          title="首尾帧互换"
          aria-label="首尾帧互换"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-35"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {/* Last Frame Card (supports drag-and-drop) */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDropSlot("last");
          }}
          onDragLeave={() => setDropSlot(null)}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDropSlot(null);
            const file = Array.from(e.dataTransfer.files).find((f) =>
              f.type.startsWith("image/"),
            );
            if (file) loadFileIntoSlot("last", file);
          }}
          className={cn(
            "flex items-center gap-1.5 rounded-xl border bg-muted/40 p-1.5 transition-colors",
            dropSlot === "last"
              ? "border-foreground ring-2 ring-foreground/20"
              : "border-border",
          )}
        >
          <div className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
            {lastFrame ? (
              <>
                <img
                  src={lastFrame.previewUrl}
                  alt="尾帧"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  aria-label="清除尾帧"
                  onClick={() => applyFrame("last", null)}
                  className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black"
                >
                  <X className="h-2.5 w-2.5" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => lastFrameInputRef.current?.click()}
                className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-muted-foreground hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-[10px]">尾帧</span>
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1 pr-1">
            <span className="text-[10px] font-medium text-foreground">尾帧</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => lastFrameInputRef.current?.click()}
                className="rounded-md bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
              >
                上传
              </button>
              <button
                type="button"
                onClick={() =>
                  setPickingSlot((prev) => (prev === "last" ? null : "last"))
                }
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]",
                  pickingSlot === "last"
                    ? "bg-foreground text-background"
                    : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                画布
              </button>
            </div>
          </div>
        </div>

        {/* Canvas Image Picker for First / Last frame */}
        {pickingSlot && (
          <CanvasAssetPickerPopover
            excalidrawApi={excalidrawApi}
            title={
              pickingSlot === "first"
                ? "选取画布图片作为首帧"
                : "选取画布图片作为尾帧"
            }
            onPick={handlePickCanvasFrame}
            onClose={() => setPickingSlot(null)}
          />
        )}
      </div>

      {/* Prompt textarea */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void handleGenerate();
            }
          }}
          placeholder="描述镜头运动、主体动作、光影与氛围（后台队列执行，切换画布不会中断）"
          disabled={submitting}
          style={{ scrollbarWidth: "none" }}
          className="min-h-[54px] max-h-[132px] w-full resize-none border-none bg-transparent pr-16 text-[14px] leading-[22px] text-foreground placeholder:text-muted-foreground focus:outline-none [&::-webkit-scrollbar]:hidden"
        />

        <button
          type="button"
          disabled={!prompt.trim() || submitting}
          onClick={() =>
            setPrompt((prev) => enhanceVideoPrompt(prev, cameraMotion))
          }
          title="一键润色镜头提示词"
          className="absolute right-0 top-0 inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <Wand2 className="h-3 w-3" aria-hidden="true" />
          润色
        </button>
      </div>

      {/* Collapsible Camera Motion Presets */}
      {showCameraBar && (
        <div className="mb-2 mt-1 flex flex-wrap gap-1.5 rounded-xl border border-border/70 bg-muted/30 p-2">
          {VIDEO_CAMERA_PRESETS.map((cam) => {
            const active = cameraMotion === cam.id;
            return (
              <button
                key={cam.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const next = active ? undefined : cam.id;
                  setCameraMotion(next);
                  updateVideoGeneratorElement(excalidrawApi, elementId, {
                    cameraMotion: next,
                  });
                }}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {cam.label}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="mb-2 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
          {error}
        </div>
      )}

      {currentPriceRate && (
        <div className="mb-2 text-[10px] tabular-nums text-muted-foreground">
          {currentPriceRate.displayResolution} ·{" "}
          {currentPriceRate.providerPointsPerSecond}
          {" H3积分/秒 · 约 ¥"}
          {currentPriceRate.cnyPerSecond.min.toFixed(4)}–¥
          {currentPriceRate.cnyPerSecond.max.toFixed(4)}/秒
        </div>
      )}

      {/* Bottom toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 pt-2">
        {/* Left: Params + Camera presets + Native Audio toggle */}
        <div className="flex items-center gap-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowParamsPopover((v) => !v);
                setShowModelDropdown(false);
              }}
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span>{paramsLabel}</span>
            </button>
            {showParamsPopover && (
              <div className="absolute bottom-full left-0 z-50 mb-2 w-[232px] rounded-xl border border-border bg-card p-3 shadow-float">
                <div className="mb-3">
                  <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    画面比例
                  </div>
                  <div className="flex gap-1">
                    {ASPECT_RATIOS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleAspectRatioChange(r)}
                        className={cn(
                          "rounded-lg px-3 py-1 text-xs transition-colors",
                          r === aspectRatio
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:bg-muted/60",
                        )}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-3">
                  <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    视频时长
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {durationOptions.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleDurationChange(d)}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-xs tabular-nums transition-colors",
                          d === duration
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:bg-muted/60",
                        )}
                      >
                        {d}s
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    清晰度
                  </div>
                  <div className="flex gap-1">
                    {resolutionOptions.map((value) => {
                      const providerLabel = currentModel?.pricing?.rates.find(
                        (rate) => rate.resolution === value,
                      )?.displayResolution;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => handleResolutionChange(value)}
                          className={cn(
                            "rounded-lg px-2.5 py-1 text-xs transition-colors",
                            value === resolution
                              ? "bg-foreground text-background"
                              : "text-muted-foreground hover:bg-muted/60",
                          )}
                        >
                          {providerLabel ?? value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Camera Motion toggle */}
          <button
            type="button"
            onClick={() => setShowCameraBar((v) => !v)}
            aria-pressed={showCameraBar || Boolean(cameraMotion)}
            className={cn(
              "inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs transition-colors",
              showCameraBar || cameraMotion
                ? "bg-muted font-medium text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            title="运镜预设"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {cameraMotion
                ? VIDEO_CAMERA_PRESETS.find((c) => c.id === cameraMotion)?.label
                : "运镜"}
            </span>
          </button>

          {/* Native Audio toggle */}
          {supportsAudio && (
            <button
              type="button"
              onClick={() => {
                const next = !enableAudio;
                setEnableAudio(next);
                updateVideoGeneratorElement(excalidrawApi, elementId, {
                  enableAudio: next,
                });
              }}
              aria-pressed={enableAudio}
              title={enableAudio ? "已开启原生同步音频" : "静音视频"}
              className={cn(
                "inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs transition-colors",
                enableAudio
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {enableAudio ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{enableAudio ? "有声" : "静音"}</span>
            </button>
          )}
        </div>

        {/* Right: Model selector + Generate */}
        <div className="flex items-center gap-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowModelDropdown((v) => !v);
                setShowParamsPopover(false);
              }}
              className="flex h-8 max-w-[140px] items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground transition-colors hover:bg-muted"
            >
              {currentModel?.iconUrl && (
                <img
                  src={currentModel.iconUrl}
                  alt=""
                  className="h-3.5 w-3.5 shrink-0 rounded-full"
                />
              )}
              <span className="truncate font-medium text-foreground">
                {currentModel?.displayName ?? model.split("/").pop()}
              </span>
            </button>
            {showModelDropdown && (
              <div className="absolute bottom-full right-0 z-50 mb-2 max-h-[260px] w-[264px] overflow-y-auto rounded-xl border border-border bg-card py-1 shadow-float">
                {models.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-disabled={m.accessible === false}
                    onClick={() => {
                      if (m.accessible === false) {
                        setError(
                          `「${m.displayName}」需要 ${(m.minTier ?? "PRO").toUpperCase()} 及以上会员才能使用，请前往定价页升级。`,
                        );
                        setShowModelDropdown(false);
                        return;
                      }
                      handleModelChange(m.id);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors",
                      m.accessible === false
                        ? "cursor-not-allowed opacity-55 hover:bg-muted/50"
                        : m.id === model
                          ? "bg-muted"
                          : "hover:bg-muted",
                    )}
                  >
                    {m.iconUrl && (
                      <img
                        src={m.iconUrl}
                        alt=""
                        className="h-3.5 w-3.5 rounded-full"
                      />
                    )}
                    <span className="flex flex-1 items-center gap-1 text-foreground">
                      <span className="truncate">{m.displayName}</span>
                      <ModelTierBadge
                        minTier={m.minTier}
                        locked={m.accessible === false}
                      />
                    </span>
                    {typeof m.creditCost === "number" && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] tabular-nums text-muted-foreground">
                        <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                        {m.creditCost}
                        {m.billingMode === "per_second" ? "/秒" : "/次"}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={!prompt.trim() || submitting}
            className="flex h-8 items-center justify-center gap-1 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            {submitting ? (
              <div className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-primary-foreground/30 border-t-primary-foreground" />
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {typeof currentCreditCost === "number" ? (
                  <span className="tabular-nums">{currentCreditCost}</span>
                ) : (
                  <span>生成</span>
                )}
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
