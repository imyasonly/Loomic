"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Film,
  Heart,
  Image as ImageIcon,
  Info,
  LocateFixed,
  Pencil,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type LightboxMediaItem = {
  id: string;
  mediaType: "image" | "video";
  url: string;
  posterUrl?: string | undefined;
  title: string;
  prompt?: string | undefined;
  model?: string | null | undefined;
  aspectRatio?: string | null | undefined;
  quality?: string | null | undefined;
  resolution?: string | null | undefined;
  durationSeconds?: number | null | undefined;
  width?: number | null | undefined;
  height?: number | null | undefined;
  categoryLabel?: string | undefined;
  authorName?: string | undefined;
  authorAvatarUrl?: string | undefined;
  projectName?: string | null | undefined;
  canvasId?: string | null | undefined;
  tags?: string[] | undefined;
  inputImages?: string[] | undefined;
  createdAt?: string | undefined;
};

type MediaLightboxDialogProps = {
  items: LightboxMediaItem[];
  activeIndex: number | null;
  onIndexChange?: ((index: number) => void) | undefined;
  onClose: () => void;
  /** Primary remix action (e.g. create new project or regenerate on canvas) */
  onRemix?: ((item: LightboxMediaItem) => void) | undefined;
  remixLabel?: string | undefined;
  /** Secondary prompt-tweak action (e.g. fill home prompt input) */
  onFillPrompt?: ((item: LightboxMediaItem) => void) | undefined;
  fillPromptLabel?: string | undefined;
  /** Image-to-video shortcut */
  onImageToVideo?: ((item: LightboxMediaItem) => void) | undefined;
  /** Focus element on current canvas */
  onFocusOnCanvas?: ((item: LightboxMediaItem) => void) | undefined;
  /** Jump to source canvas page */
  onOpenCanvas?: ((item: LightboxMediaItem) => void) | undefined;
  /** Favorite toggle */
  isFavorite?: ((id: string) => boolean) | undefined;
  onToggleFavorite?: ((item: LightboxMediaItem) => void) | undefined;
  /** Delete action */
  onDelete?: ((item: LightboxMediaItem) => void) | undefined;
};

function formatModelName(model: string): string {
  const short = model.split("/").pop() ?? model;
  return short
    .split("-")
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(" ");
}

export function MediaLightboxDialog({
  items,
  activeIndex,
  onIndexChange,
  onClose,
  onRemix,
  remixLabel = "做同款 · 新建项目",
  onFillPrompt,
  fillPromptLabel = "填入微调",
  onImageToVideo,
  onFocusOnCanvas,
  onOpenCanvas,
  isFavorite,
  onToggleFavorite,
  onDelete,
}: MediaLightboxDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [showInfo, setShowInfo] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePos, setComparePos] = useState(50);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const currentItem = isOpen ? items[activeIndex]! : null;
  const hasPrev = isOpen && activeIndex > 0;
  const hasNext = isOpen && activeIndex < items.length - 1;

  // Reset zoom/copy/compare state when switching items
  useEffect(() => {
    setZoomed(false);
    setCompareMode(false);
    setComparePos(50);
    setCopied(false);
  }, [activeIndex]);

  const closeDialog = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog?.removeAttribute("open");
      onClose();
    }
  }, [onClose]);

  // Sync native <dialog> top-layer modal open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      }
    } else if (dialog.open || dialog.hasAttribute("open")) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [isOpen]);

  // Native light-dismiss fallback for browsers lacking <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;

    const handleClose = () => {
      onClose();
    };
    dialog.addEventListener("close", handleClose);

    const supportsClosedBy =
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype;

    if (supportsClosedBy) {
      return () => {
        dialog.removeEventListener("close", handleClose);
      };
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        closeDialog();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [isOpen, onClose]);

  const handlePrev = useCallback(() => {
    if (hasPrev && onIndexChange && activeIndex !== null) {
      onIndexChange(activeIndex - 1);
    }
  }, [hasPrev, onIndexChange, activeIndex]);

  const handleNext = useCallback(() => {
    if (hasNext && onIndexChange && activeIndex !== null) {
      onIndexChange(activeIndex + 1);
    }
  }, [hasNext, onIndexChange, activeIndex]);

  // Keyboard navigation (Left/Right arrows; Esc is natively handled by <dialog>)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, handlePrev, handleNext]);

  const handleCopyPrompt = useCallback(async () => {
    if (!currentItem?.prompt) return;
    try {
      await navigator.clipboard.writeText(currentItem.prompt);
      setCopied(true);
      setStatusMessage("提示词已复制到剪贴板");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMessage("复制失败，请手动复制");
    }
  }, [currentItem]);

  const handleDownload = useCallback(() => {
    if (!currentItem) return;
    const ext = currentItem.mediaType === "video" ? "mp4" : "png";
    const safeTitle = (currentItem.title || "loomic-creation")
      .replace(/[\\/:*?"<>|]+/g, "-")
      .slice(0, 60);
    const a = document.createElement("a");
    a.href = currentItem.url;
    a.download = `${safeTitle}.${ext}`;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.click();
    setStatusMessage("已开始下载文件");
  }, [currentItem]);

  const favorited = currentItem && isFavorite ? isFavorite(currentItem.id) : false;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className={cn(
        "loomic-lightbox m-auto max-h-[92vh] w-[min(96vw,1220px)] overflow-hidden rounded-2xl border border-border/70 bg-card p-0 text-card-foreground shadow-2xl",
        "open:flex open:flex-col md:open:flex-row",
      )}
    >
      {/* Screen-reader live announcement for copy/download feedback */}
      <p role="status" className="sr-only">
        {statusMessage}
      </p>

      {currentItem && (
        <>
          {/* Left / Main theatrical media stage */}
          <div className="relative flex min-h-[320px] flex-1 flex-col items-center justify-center bg-zinc-950/95 p-4 md:min-h-[600px] md:p-6">
            {/* Top floating bar */}
            <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md">
                  {currentItem.mediaType === "video" ? (
                    <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {currentItem.mediaType === "video" ? "视频" : "图片"}
                </span>
                {items.length > 1 && activeIndex !== null && (
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs tabular-nums text-white/80 backdrop-blur-md">
                    {activeIndex + 1} / {items.length}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {currentItem.mediaType === "image" &&
                  currentItem.inputImages &&
                  currentItem.inputImages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompareMode((v) => !v);
                        setZoomed(false);
                      }}
                      aria-pressed={compareMode}
                      title="与参考图左右分屏对比"
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium backdrop-blur-md transition-colors",
                        compareMode
                          ? "bg-white text-zinc-950"
                          : "bg-white/10 text-white hover:bg-white/20",
                      )}
                    >
                      <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>原图对比</span>
                    </button>
                  )}
                {currentItem.mediaType === "image" && !compareMode && (
                  <button
                    type="button"
                    onClick={() => setZoomed((v) => !v)}
                    aria-label={zoomed ? "缩小图片" : "放大图片"}
                    title={zoomed ? "缩小" : "放大"}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
                  >
                    {zoomed ? (
                      <ZoomOut className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ZoomIn className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowInfo((v) => !v)}
                  aria-label={showInfo ? "隐藏配方详情" : "显示配方详情"}
                  aria-pressed={showInfo}
                  title="详情与提示词"
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition-colors",
                    showInfo
                      ? "bg-white text-zinc-950"
                      : "bg-white/10 text-white hover:bg-white/20",
                  )}
                >
                  <Info className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={closeDialog}
                  aria-label="关闭预览"
                  title="关闭 (Esc)"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Prev / Next arrows */}
            {hasPrev && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="上一个作品"
                className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/75"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            {hasNext && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="下一个作品"
                className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/75"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            {/* Media content */}
            <div className="flex max-h-[76vh] w-full items-center justify-center overflow-auto">
              {currentItem.mediaType === "video" ? (
                <video
                  key={currentItem.url}
                  src={currentItem.url}
                  poster={currentItem.posterUrl}
                  width={currentItem.width ?? 1280}
                  height={currentItem.height ?? 720}
                  controls
                  autoPlay
                  loop
                  playsInline
                  preload="metadata"
                  className="max-h-[74vh] max-w-full rounded-xl bg-black object-contain shadow-2xl"
                />
              ) : compareMode && currentItem.inputImages?.[0] ? (
                <div className="relative select-none overflow-hidden rounded-xl bg-black shadow-2xl">
                  {/* Right / After (Generated result) */}
                  <img
                    src={currentItem.url}
                    alt={`${currentItem.title} 生成成品`}
                    draggable={false}
                    className="block max-h-[72vh] max-w-full object-contain"
                  />
                  {/* Left / Before (Original reference image clipped to comparePos%) */}
                  <div
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }}
                  >
                    <img
                      src={currentItem.inputImages[0]}
                      alt="原参考图"
                      draggable={false}
                      className="h-full w-full object-contain bg-zinc-950"
                    />
                  </div>
                  {/* Divider line & handle */}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
                    style={{ left: `${comparePos}%` }}
                  >
                    <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-black/75 text-white shadow-lg">
                      <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                  </div>
                  {/* Corner labels */}
                  <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                    原参考图
                  </span>
                  <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                    生成成品
                  </span>
                  {/* Full-area accessible range slider */}
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={comparePos}
                    onChange={(e) => setComparePos(Number(e.target.value))}
                    aria-label="拖动调整原图与成品对比分割线"
                    className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                  />
                </div>
              ) : (
                <img
                  src={currentItem.url}
                  alt={currentItem.title}
                  onClick={() => setZoomed((v) => !v)}
                  className={cn(
                    "rounded-xl object-contain shadow-2xl transition-transform duration-300",
                    zoomed
                      ? "max-h-none max-w-none scale-150 cursor-zoom-out"
                      : "max-h-[74vh] max-w-full cursor-zoom-in",
                  )}
                />
              )}
            </div>
          </div>

          {/* Right collapsible Recipe & Action Drawer */}
          {showInfo && (
            <aside className="flex w-full shrink-0 flex-col border-t border-border bg-card md:w-[360px] md:border-l md:border-t-0">
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                {/* Header & Author/Category */}
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    {currentItem.categoryLabel && (
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                        {currentItem.categoryLabel}
                      </span>
                    )}
                    {currentItem.projectName && (
                      <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground">
                        项目：{currentItem.projectName}
                      </span>
                    )}
                  </div>
                  <h1
                    id={titleId}
                    className="text-base font-semibold leading-snug text-foreground"
                  >
                    {currentItem.title}
                  </h1>

                  {currentItem.authorName && (
                    <div className="mt-2.5 flex items-center gap-2">
                      {currentItem.authorAvatarUrl && (
                        <img
                          src={currentItem.authorAvatarUrl}
                          alt=""
                          className="h-6 w-6 rounded-full object-cover"
                        />
                      )}
                      <span className="text-xs text-muted-foreground">
                        {currentItem.authorName}
                      </span>
                    </div>
                  )}
                </div>

                {/* Generation Recipe Metadata */}
                {(currentItem.model ||
                  currentItem.aspectRatio ||
                  currentItem.quality ||
                  currentItem.resolution ||
                  currentItem.durationSeconds ||
                  (currentItem.width && currentItem.height)) && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      生成配方
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentItem.model && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground">
                          <Sparkles className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                          {formatModelName(currentItem.model)}
                        </span>
                      )}
                      {currentItem.aspectRatio && (
                        <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs tabular-nums text-muted-foreground">
                          {currentItem.aspectRatio}
                        </span>
                      )}
                      {(currentItem.resolution || currentItem.quality) && (
                        <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs uppercase text-muted-foreground">
                          {currentItem.resolution ??
                            (currentItem.quality === "ultra"
                              ? "4K"
                              : currentItem.quality === "hd"
                                ? "2K"
                                : "1K")}
                        </span>
                      )}
                      {currentItem.durationSeconds != null && (
                        <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs tabular-nums text-muted-foreground">
                          {currentItem.durationSeconds}s
                        </span>
                      )}
                      {currentItem.width && currentItem.height ? (
                        <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs tabular-nums text-muted-foreground">
                          {currentItem.width}×{currentItem.height}
                        </span>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* Prompt Box */}
                {currentItem.prompt && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Prompt 提示词
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt()}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                            已复制
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            复制
                          </>
                        )}
                      </button>
                    </div>
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-foreground/90 whitespace-pre-wrap">
                      {currentItem.prompt}
                    </div>
                  </div>
                )}

                {/* Reference Images if any */}
                {currentItem.inputImages && currentItem.inputImages.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      参考图 ({currentItem.inputImages.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {currentItem.inputImages.slice(0, 6).map((src, idx) => (
                        <img
                          key={`${src.slice(0, 48)}-${idx}`}
                          src={src}
                          alt={`参考图 ${idx + 1}`}
                          loading="lazy"
                          className="h-14 w-14 rounded-lg border border-border object-cover"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Tags */}
                {currentItem.tags && currentItem.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {currentItem.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-muted/70 px-2.5 py-0.5 text-[11px] text-muted-foreground"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="space-y-2 border-t border-border bg-muted/20 p-4">
                {onRemix && (
                  <button
                    type="button"
                    onClick={() => {
                      closeDialog();
                      onRemix(currentItem);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    {remixLabel}
                  </button>
                )}

                <div className="flex flex-wrap gap-2">
                  {onFillPrompt && currentItem.prompt && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDialog();
                        onFillPrompt(currentItem);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      {fillPromptLabel}
                    </button>
                  )}

                  {onImageToVideo && currentItem.mediaType === "image" && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDialog();
                        onImageToVideo(currentItem);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      图生视频
                    </button>
                  )}

                  {onFocusOnCanvas && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDialog();
                        onFocusOnCanvas(currentItem);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                      定位到画布
                    </button>
                  )}

                  {onOpenCanvas && currentItem.canvasId && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDialog();
                        onOpenCanvas(currentItem);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      打开所在画布
                    </button>
                  )}
                </div>

                {/* Secondary utility row */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1">
                    {onToggleFavorite && (
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(currentItem)}
                        aria-pressed={favorited}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors",
                          favorited
                            ? "bg-rose-500/10 text-rose-500"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Heart
                          className={cn("h-3.5 w-3.5", favorited && "fill-current")}
                          aria-hidden="true"
                        />
                        {favorited ? "已收藏" : "收藏"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleDownload}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      下载
                    </button>
                  </div>

                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDialog();
                        onDelete(currentItem);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      删除
                    </button>
                  )}
                </div>
              </div>
            </aside>
          )}
        </>
      )}
    </dialog>
  );
}
