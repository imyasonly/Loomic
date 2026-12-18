"use client";

import {
  ImageUp,
  Layers,
  Palette,
  Sparkles,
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
import type { SubmitImageBatchInput } from "@/hooks/use-canvas-generation-jobs";
import {
  resizeImageGeneratorElement,
  updateImageGeneratorElement,
  type ImageGeneratorData,
} from "@/lib/canvas-image-generator";
import {
  clampFloatingPanelPosition,
  cycleReferenceRole,
  enhanceImagePrompt,
  IMAGE_STYLE_PRESETS,
  REFERENCE_ROLE_LABELS,
  type ReferenceRole,
} from "@/lib/creation-presets";
import { fetchImageModels, type ImageModelInfo } from "@/lib/server-api";
import { cn } from "@/lib/utils";

type ImageGeneratorPanelProps = {
  elementId: string;
  elementBounds: { x: number; y: number; width: number; height: number };
  data: ImageGeneratorData;
  excalidrawApi: any;
  accessToken: string;
  canvasScrollZoom: { scrollX: number; scrollY: number; zoom: number };
  onSubmitBatch: (
    input: SubmitImageBatchInput,
  ) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
};

type RefImageItem = {
  id: string;
  previewUrl: string;
  sourceUrl: string;
  role: ReferenceRole;
  label?: string;
};

const ASPECT_RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4"] as const;
const QUALITIES = [
  { value: "standard", label: "1K" },
  { value: "hd", label: "2K" },
  { value: "ultra", label: "4K" },
] as const;
const BATCH_COUNTS = [1, 2, 4] as const;

function generateId(): string {
  return (
    Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
  ).slice(0, 16);
}

export function ImageGeneratorPanel({
  elementId,
  elementBounds,
  data,
  excalidrawApi,
  accessToken,
  canvasScrollZoom,
  onSubmitBatch,
  onClose,
}: ImageGeneratorPanelProps) {
  const [prompt, setPrompt] = useState(data.prompt);
  const [model, setModel] = useState(data.model);
  const [aspectRatio, setAspectRatio] = useState(data.aspectRatio);
  const [quality, setQuality] = useState(data.quality);
  const [batchCount, setBatchCount] = useState<1 | 2 | 4>(
    data.batchCount ?? 1,
  );
  const [stylePreset, setStylePreset] = useState<string | undefined>(
    data.stylePreset,
  );
  const [showStyles, setShowStyles] = useState(false);
  const [submitting, setSubmitting] = useState(data.status === "generating");
  const [error, setError] = useState<string | null>(data.errorMessage ?? null);
  const [models, setModels] = useState<ImageModelInfo[]>([]);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [showRatioDropdown, setShowRatioDropdown] = useState(false);
  const [showQualityDropdown, setShowQualityDropdown] = useState(false);
  const [showCanvasPicker, setShowCanvasPicker] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  const [refImages, setRefImages] = useState<RefImageItem[]>(() =>
    (data.inputImages ?? []).map((url, idx) => ({
      id: `init-ref-${idx}`,
      previewUrl: url,
      sourceUrl: url,
      role: "subject",
    })),
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);

  // Sync local state when user selects a different generator placeholder
  useEffect(() => {
    setPrompt(data.prompt);
    setModel(data.model);
    setAspectRatio(data.aspectRatio);
    setQuality(data.quality);
    setBatchCount(data.batchCount ?? 1);
    setStylePreset(data.stylePreset);
    setSubmitting(data.status === "generating");
    setError(data.errorMessage ?? null);
    setRefImages(
      (data.inputImages ?? []).map((url, idx) => ({
        id: `init-ref-${idx}`,
        previewUrl: url,
        sourceUrl: url,
        role: "subject",
      })),
    );
  }, [elementId]);

  useEffect(() => {
    let cancelled = false;
    fetchImageModels(accessToken)
      .then((r) => {
        if (!cancelled) setModels(r.models);
      })
      .catch((err) => {
        console.warn("[image-gen] Failed to fetch models:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowModelDropdown(false);
        setShowRatioDropdown(false);
        setShowQualityDropdown(false);
        setShowCanvasPicker(false);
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
        panelWidth: 500,
        panelHeight: showStyles ? 268 : 200,
        placement: "below",
      }),
    [elementBounds, canvasScrollZoom, showStyles],
  );

  const currentModel = models.find((m) => m.id === model);
  const totalCreditCost =
    typeof currentModel?.creditCost === "number"
      ? currentModel.creditCost * batchCount
      : undefined;

  const handleAspectRatioChange = useCallback(
    (ratio: string) => {
      setAspectRatio(ratio);
      setShowRatioDropdown(false);
      resizeImageGeneratorElement(excalidrawApi, elementId, ratio);
      updateImageGeneratorElement(excalidrawApi, elementId, {
        aspectRatio: ratio,
      });
    },
    [excalidrawApi, elementId],
  );

  const handleQualityChange = useCallback(
    (q: string) => {
      setQuality(q);
      setShowQualityDropdown(false);
      updateImageGeneratorElement(excalidrawApi, elementId, { quality: q });
    },
    [excalidrawApi, elementId],
  );

  const handleModelChange = useCallback(
    (m: string) => {
      setModel(m);
      setShowModelDropdown(false);
      updateImageGeneratorElement(excalidrawApi, elementId, { model: m });
    },
    [excalidrawApi, elementId],
  );

  const handlePickCanvasImage = useCallback(
    (img: PickedCanvasImage) => {
      setRefImages((prev) => {
        if (prev.length >= 6) return prev;
        const next: RefImageItem[] = [
          ...prev,
          {
            id: generateId(),
            previewUrl: img.previewUrl,
            sourceUrl: img.sourceUrl,
            role: "subject",
            label: img.title,
          },
        ];
        updateImageGeneratorElement(excalidrawApi, elementId, {
          inputImages: next.map((r) => r.sourceUrl),
        });
        return next;
      });
    },
    [excalidrawApi, elementId],
  );

  const addImageFiles = useCallback(
    (files: File[]) => {
      files
        .filter((f) => f.type.startsWith("image/"))
        .forEach((file) => {
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = reader.result as string;
            setRefImages((prev) => {
              if (prev.length >= 6) return prev;
              const next: RefImageItem[] = [
                ...prev,
                {
                  id: generateId(),
                  previewUrl: dataUrl,
                  sourceUrl: dataUrl,
                  role: "subject",
                  label: file.name || "粘贴参考图",
                },
              ];
              updateImageGeneratorElement(excalidrawApi, elementId, {
                inputImages: next.map((r) => r.sourceUrl),
              });
              return next;
            });
          };
          reader.readAsDataURL(file);
        });
    },
    [excalidrawApi, elementId],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const files = Array.from(e.clipboardData.items)
        .filter((item) => item.type.startsWith("image/"))
        .map((item) => item.getAsFile())
        .filter((f): f is File => f !== null);
      if (files.length > 0) {
        e.preventDefault();
        addImageFiles(files);
      }
    },
    [addImageFiles],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDraggingOver(false);
      const files = Array.from(e.dataTransfer.files).filter((f) =>
        f.type.startsWith("image/"),
      );
      if (files.length > 0) {
        addImageFiles(files);
      }
    },
    [addImageFiles],
  );

  const handleEnhancePrompt = useCallback(() => {
    if (!prompt.trim()) return;
    setPrompt((prev) => enhanceImagePrompt(prev, stylePreset));
  }, [prompt, stylePreset]);

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() || submitting) return;

    setSubmitting(true);
    setError(null);

    // Build final prompt incorporating selected style preset & reference role hints
    const segments = [prompt.trim()];
    if (stylePreset) {
      const preset = IMAGE_STYLE_PRESETS.find((s) => s.id === stylePreset);
      if (preset && !segments[0]!.includes(preset.label)) {
        segments.push(preset.snippet);
      }
    }
    if (refImages.length > 0) {
      const roleNotes = refImages
        .map(
          (img, idx) =>
            `参考图${idx + 1}作为${REFERENCE_ROLE_LABELS[img.role]}参考`,
        )
        .join("、");
      if (!segments[0]!.includes("参考图")) {
        segments.push(roleNotes);
      }
    }

    const finalPrompt = segments.join("，");
    const inputImageUrls = refImages.map((r) => r.sourceUrl).filter(Boolean);

    // Hand off to canvas-level non-blocking job runner
    const res = await onSubmitBatch({
      primaryElementId: elementId,
      prompt: finalPrompt,
      model,
      aspectRatio,
      quality,
      ...(inputImageUrls.length ? { inputImages: inputImageUrls } : {}),
      ...(stylePreset ? { stylePreset } : {}),
      batchCount,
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
    stylePreset,
    refImages,
    onSubmitBatch,
    elementId,
    model,
    aspectRatio,
    quality,
    batchCount,
    onClose,
  ]);

  return createPortal(
    <div
      ref={panelRef}
      style={{ left: screenX, top: screenY }}
      className={cn(
        "fixed z-[100] w-[min(94vw,500px)] rounded-2xl border bg-card/95 p-3 shadow-float backdrop-blur-lg transition-colors",
        draggingOver ? "border-foreground ring-2 ring-foreground/20" : "border-border",
      )}
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDraggingOver(true);
      }}
      onDragLeave={() => setDraggingOver(false)}
      onDrop={handleDrop}
    >
      {/* Reference images strip (with clickable Subject / Style / Composition role badge) */}
      {refImages.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-border/60 pb-2">
          {refImages.map((img) => (
            <div key={img.id} className="group relative flex items-center gap-1.5 rounded-xl border border-border bg-muted/40 p-1 pr-2">
              <img
                src={img.previewUrl}
                alt={img.label ?? "参考图"}
                className="h-9 w-9 rounded-lg object-cover"
              />
              <button
                type="button"
                onClick={() =>
                  setRefImages((prev) =>
                    prev.map((item) =>
                      item.id === img.id
                        ? { ...item, role: cycleReferenceRole(item.role) }
                        : item,
                    ),
                  )
                }
                title="点击切换参考角色（主体 / 风格 / 构图）"
                className="rounded-md bg-background px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-xs hover:bg-muted"
              >
                {REFERENCE_ROLE_LABELS[img.role]}
              </button>
              <button
                type="button"
                aria-label="移除参考图"
                onClick={() =>
                  setRefImages((prev) => {
                    const next = prev.filter((r) => r.id !== img.id);
                    updateImageGeneratorElement(excalidrawApi, elementId, {
                      inputImages: next.map((r) => r.sourceUrl),
                    });
                    return next;
                  })
                }
                className="flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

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
          placeholder="描述你想生成的画面（支持 Ctrl+V 粘贴或拖入参考图，回车生成）"
          disabled={submitting}
          style={{ scrollbarWidth: "none" }}
          className="min-h-[64px] max-h-[132px] w-full resize-none border-none bg-transparent pr-16 text-[14px] leading-[20px] text-foreground placeholder:text-muted-foreground focus:outline-none [&::-webkit-scrollbar]:hidden"
        />

        {/* Instant prompt enhancer button */}
        <button
          type="button"
          disabled={!prompt.trim() || submitting}
          onClick={handleEnhancePrompt}
          title="一键润色扩写提示词"
          className="absolute right-0 top-0 inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <Wand2 className="h-3 w-3" aria-hidden="true" />
          润色
        </button>
      </div>

      {/* Collapsible Style Presets Drawer (Fooocus-inspired) */}
      {showStyles && (
        <div className="mb-2 mt-1 flex flex-wrap gap-1.5 rounded-xl border border-border/70 bg-muted/30 p-2">
          {IMAGE_STYLE_PRESETS.map((preset) => {
            const active = stylePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const next = active ? undefined : preset.id;
                  setStylePreset(next);
                  updateImageGeneratorElement(excalidrawApi, elementId, {
                    stylePreset: next,
                  });
                }}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {preset.label}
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

      {/* Bottom toolbar */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 pt-2">
        {/* Left controls: Model + Upload Ref + Pick from Canvas + Style Presets */}
        <div className="flex items-center gap-0.5">
          {/* Model selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowModelDropdown((v) => !v);
                setShowCanvasPicker(false);
                setShowQualityDropdown(false);
                setShowRatioDropdown(false);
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
              <div className="absolute bottom-full left-0 z-50 mb-2 max-h-[260px] w-[264px] overflow-y-auto rounded-xl border border-border bg-card py-1 shadow-float">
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
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Local Reference Image Upload */}
          <input
            ref={refInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = e.target.files;
              if (files && files.length > 0) {
                addImageFiles(Array.from(files));
              }
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => refInputRef.current?.click()}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="上传本地参考图"
            aria-label="上传本地参考图"
          >
            <ImageUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Pick Reference Image from Canvas */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowCanvasPicker((v) => !v);
                setShowModelDropdown(false);
              }}
              aria-pressed={showCanvasPicker}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                showCanvasPicker
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              title="从当前画布选取参考图"
              aria-label="从当前画布选取参考图"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {showCanvasPicker && (
              <CanvasAssetPickerPopover
                excalidrawApi={excalidrawApi}
                title="选取画布图片作为参考图"
                onPick={handlePickCanvasImage}
                onClose={() => setShowCanvasPicker(false)}
              />
            )}
          </div>

          {/* Style Presets toggle */}
          <button
            type="button"
            onClick={() => setShowStyles((v) => !v)}
            aria-pressed={showStyles || Boolean(stylePreset)}
            className={cn(
              "inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs transition-colors",
              showStyles || stylePreset
                ? "bg-muted font-medium text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            title="风格预设"
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {stylePreset
                ? IMAGE_STYLE_PRESETS.find((s) => s.id === stylePreset)?.label
                : "风格"}
            </span>
          </button>
        </div>

        {/* Right controls: Batch count + Quality + Ratio + Generate */}
        <div className="flex items-center gap-1">
          {/* Batch count segmented pills (1 / 2 / 4) */}
          <div
            role="group"
            aria-label="生成数量"
            className="inline-flex h-8 items-center rounded-lg border border-border bg-muted/40 p-0.5"
          >
            {BATCH_COUNTS.map((cnt) => (
              <button
                key={cnt}
                type="button"
                aria-pressed={batchCount === cnt}
                onClick={() => {
                  setBatchCount(cnt);
                  updateImageGeneratorElement(excalidrawApi, elementId, {
                    batchCount: cnt,
                  });
                }}
                title={`同时生成 ${cnt} 张`}
                className={cn(
                  "rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors",
                  batchCount === cnt
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {cnt}张
              </button>
            ))}
          </div>

          {/* Quality (1K/2K/4K) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowQualityDropdown((v) => !v);
                setShowRatioDropdown(false);
              }}
              className="flex h-8 items-center rounded-lg px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              {QUALITIES.find((q) => q.value === quality)?.label ?? "2K"}
            </button>
            {showQualityDropdown && (
              <div className="absolute bottom-full right-0 z-50 mb-2 rounded-xl border border-border bg-card py-1 shadow-float">
                {QUALITIES.map((q) => (
                  <button
                    key={q.value}
                    type="button"
                    onClick={() => handleQualityChange(q.value)}
                    className={cn(
                      "flex w-full items-center px-3 py-1.5 text-xs transition-colors hover:bg-muted",
                      q.value === quality
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Aspect ratio */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowRatioDropdown((v) => !v);
                setShowQualityDropdown(false);
              }}
              className="flex h-8 items-center rounded-lg px-2 text-xs font-medium tabular-nums text-foreground transition-colors hover:bg-muted"
            >
              {aspectRatio}
            </button>
            {showRatioDropdown && (
              <div className="absolute bottom-full right-0 z-50 mb-2 rounded-xl border border-border bg-card py-1 shadow-float">
                {ASPECT_RATIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleAspectRatioChange(r)}
                    className={cn(
                      "flex w-full items-center px-3 py-1.5 text-xs tabular-nums transition-colors hover:bg-muted",
                      r === aspectRatio
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Generate CTA */}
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
                {typeof totalCreditCost === "number" ? (
                  <span className="tabular-nums">{totalCreditCost}</span>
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
