"use client";

import {
  CheckCheck,
  Clapperboard,
  CopyPlus,
  Download,
  Expand,
  Film,
  Loader2,
  MessageSquareShare,
  RotateCcw,
  Scissors,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { clampFloatingPanelPosition } from "@/lib/creation-presets";

export type SelectedImageActionTarget = {
  kind: "image";
  id: string;
  bounds: { x: number; y: number; width: number; height: number };
  title: string;
  previewUrl: string;
  sourceUrl: string;
  prompt?: string | undefined;
  model?: string | undefined;
  aspectRatio?: string | undefined;
  quality?: string | undefined;
  inputImages?: string[] | undefined;
  batchGroupId?: string | undefined;
  batchSiblingCount?: number | undefined;
};

export type SelectedVideoActionTarget = {
  kind: "video";
  id: string;
  bounds: { x: number; y: number; width: number; height: number };
  title: string;
  videoUrl: string;
  mimeType: string;
  durationSeconds?: number | undefined;
  prompt?: string | undefined;
  model?: string | undefined;
  aspectRatio?: string | undefined;
  resolution?: string | undefined;
};

export type SelectedMultiVideoTarget = {
  kind: "multi-video";
  bounds: { x: number; y: number; width: number; height: number };
  videos: SelectedVideoActionTarget[];
};

export type SelectionToolbarTarget =
  | SelectedImageActionTarget
  | SelectedVideoActionTarget
  | SelectedMultiVideoTarget;

type CanvasSelectionToolbarProps = {
  target: SelectionToolbarTarget;
  canvasScrollZoom: { scrollX: number; scrollY: number; zoom: number };
  extractingFrame?: boolean;
  onImageToVideo: (target: SelectedImageActionTarget) => void;
  onImageVariation: (target: SelectedImageActionTarget) => void;
  onRecallImageParams: (target: SelectedImageActionTarget) => void;
  onInspectMedia: (
    target: SelectedImageActionTarget | SelectedVideoActionTarget,
  ) => void;
  onDownload: (
    target: SelectedImageActionTarget | SelectedVideoActionTarget,
  ) => void;
  onExtendVideoFromLastFrame: (target: SelectedVideoActionTarget) => void;
  onRecallVideoParams: (target: SelectedVideoActionTarget) => void;
  onOpenStoryboard: (videos: SelectedVideoActionTarget[]) => void;
  onKeepBestInBatch?: ((target: SelectedImageActionTarget) => void) | undefined;
  onAskAgent?: (() => void) | undefined;
};

export function CanvasSelectionToolbar({
  target,
  canvasScrollZoom,
  extractingFrame = false,
  onImageToVideo,
  onImageVariation,
  onRecallImageParams,
  onInspectMedia,
  onDownload,
  onExtendVideoFromLastFrame,
  onRecallVideoParams,
  onOpenStoryboard,
  onKeepBestInBatch,
  onAskAgent,
}: CanvasSelectionToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [statusMsg, setStatusMsg] = useState("");

  // Roving tabindex fallback only when native `focusgroup` is not supported (Modern Web Guidance)
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar) return;
    if ("focusGroup" in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>("button"));

    const items = getItems();
    items.forEach((b, i) => {
      b.tabIndex = i === 0 ? 0 : -1;
    });

    const onFocusIn = (e: FocusEvent) => {
      const list = getItems();
      const t = e.target as HTMLButtonElement;
      if (list.includes(t)) {
        list.forEach((b) => {
          b.tabIndex = b === t ? 0 : -1;
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const list = getItems();
      const idx = list.indexOf(document.activeElement as HTMLButtonElement);
      if (idx === -1 || list.length === 0) return;

      let nextIdx: number | null = null;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % list.length;
      else if (e.key === "ArrowLeft")
        nextIdx = (idx - 1 + list.length) % list.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = list.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        list[nextIdx]?.focus();
      }
    };

    bar.addEventListener("focusin", onFocusIn);
    bar.addEventListener("keydown", onKeyDown);
    return () => {
      bar.removeEventListener("focusin", onFocusIn);
      bar.removeEventListener("keydown", onKeyDown);
    };
  }, [target.kind]);

  const panelWidth =
    target.kind === "multi-video"
      ? 220
      : target.kind === "video"
        ? 390
        : target.batchSiblingCount
          ? 560
          : 470;

  const { left, top } = useMemo(
    () =>
      clampFloatingPanelPosition({
        elementBounds: target.bounds,
        canvasScrollZoom,
        panelWidth,
        panelHeight: 44,
        placement: "above",
        gap: 12,
      }),
    [target.bounds, canvasScrollZoom, panelWidth],
  );

  const btnCls =
    "inline-flex min-h-[28px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return createPortal(
    <>
      <p role="status" className="sr-only">
        {statusMsg}
      </p>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="画布元素快捷操作栏"
        {...({ focusgroup: "toolbar wrap" } as Record<string, string>)}
        style={{ left, top }}
        className="fixed z-[95] flex items-center gap-0.5 rounded-xl border border-border bg-card/95 p-1 shadow-float backdrop-blur-lg"
        onKeyDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {target.kind === "image" && (
          <>
            <div role="group" aria-label="生成操作" className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onImageToVideo(target)}
                title="以此图为首帧生成视频"
                className={btnCls}
              >
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>图生视频</span>
              </button>
              <button
                type="button"
                onClick={() => onImageVariation(target)}
                title="以该图为参考生成 2 张变体"
                className={btnCls}
              >
                <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>生成变体</span>
              </button>
              {target.prompt && (
                <button
                  type="button"
                  onClick={() => onRecallImageParams(target)}
                  title="复现原提示词与模型参数重绘"
                  className={btnCls}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>复现参数</span>
                </button>
              )}
              {onKeepBestInBatch && (target.batchSiblingCount ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onKeepBestInBatch(target);
                    setStatusMsg("已仅保留此张并清理同批其余草稿");
                  }}
                  title={`仅保留此张并删除同批其余 ${target.batchSiblingCount} 张草稿`}
                  className={btnCls}
                >
                  <CheckCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  <span>仅留此张</span>
                </button>
              )}
              {onAskAgent && (
                <button
                  type="button"
                  onClick={onAskAgent}
                  title="打开右侧 Agent 对话精修此图"
                  className={btnCls}
                >
                  <MessageSquareShare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agent 精修</span>
                </button>
              )}
            </div>

            <span
              role="separator"
              aria-orientation="vertical"
              className="mx-0.5 h-4 w-px border-l border-border"
            />

            <div role="group" aria-label="查看与导出" className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onInspectMedia(target)}
                aria-label="放大查看与配方"
                title="放大查看与配方"
                className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Expand className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onDownload(target);
                  setStatusMsg("已开始下载图片");
                }}
                aria-label="下载图片"
                title="下载图片"
                className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        {target.kind === "video" && (
          <>
            <div role="group" aria-label="视频续拍与复用" className="flex items-center gap-0.5">
              <button
                type="button"
                aria-disabled={extractingFrame}
                onClick={() => {
                  if (!extractingFrame) onExtendVideoFromLastFrame(target);
                }}
                title="自动抽取该视频尾帧作为下一段视频首帧"
                className={btnCls}
              >
                {extractingFrame ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>尾帧续拍</span>
              </button>
              {target.prompt && (
                <button
                  type="button"
                  onClick={() => onRecallVideoParams(target)}
                  title="复现该视频提示词与参数"
                  className={btnCls}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>复现参数</span>
                </button>
              )}
              {onAskAgent && (
                <button
                  type="button"
                  onClick={onAskAgent}
                  title="打开右侧 Agent 对话继续调整"
                  className={btnCls}
                >
                  <MessageSquareShare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agent 精修</span>
                </button>
              )}
            </div>

            <span
              role="separator"
              aria-orientation="vertical"
              className="mx-0.5 h-4 w-px border-l border-border"
            />

            <div role="group" aria-label="查看与导出" className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onInspectMedia(target)}
                aria-label="大图预览与配方"
                title="全屏预览与配方"
                className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Expand className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onDownload(target);
                  setStatusMsg("已开始下载视频");
                }}
                aria-label="下载视频"
                title="下载视频"
                className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        {target.kind === "multi-video" && (
          <button
            type="button"
            onClick={() => onOpenStoryboard(target.videos)}
            className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg bg-foreground px-3 py-1 text-xs font-medium text-background transition-opacity hover:opacity-90"
          >
            <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>分镜串播预览 ({target.videos.length} 段)</span>
          </button>
        )}
      </div>
    </>,
    document.body,
  );
}
