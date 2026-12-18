"use client";

import {
  Download,
  Expand,
  Film,
  Image as ImageIcon,
  LocateFixed,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";

import {
  MediaLightboxDialog,
  type LightboxMediaItem,
} from "@/components/gallery/media-lightbox-dialog";
import { isVideoUrl } from "@/lib/canvas-elements";
import { createImageGeneratorElement } from "@/lib/canvas-image-generator";
import { createVideoGeneratorElement } from "@/lib/canvas-video-generator";
import { cn } from "@/lib/utils";

// biome-ignore lint/suspicious/noExplicitAny: Excalidraw API/element has no public type
type ExcalidrawEl = any;

export type CanvasFilesPanelProps = {
  // biome-ignore lint/suspicious/noExplicitAny: Excalidraw API has no public type definition
  excalidrawApi: any;
  open: boolean;
  onClose: () => void;
};

/* -- Throttle utility -- */
function throttle<T extends (...args: any[]) => void>(
  fn: T,
  ms: number,
): T & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Parameters<T> | null = null;
  const throttled = ((...args: Parameters<T>) => {
    lastArgs = args;
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      if (lastArgs) fn(...lastArgs);
      lastArgs = null;
    }, ms);
  }) as T & { cancel: () => void };
  throttled.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    lastArgs = null;
  };
  return throttled;
}

type CanvasAssetEntry = {
  id: string;
  mediaType: "image" | "video";
  name: string;
  url: string;
  storageUrl?: string;
  prompt?: string;
  model?: string;
  aspectRatio?: string;
  quality?: string;
  resolution?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  x: number;
  y: number;
};

type AssetFilter = "all" | "image" | "video";

const AssetCard = memo(function AssetCard({
  asset,
  onFocus,
  onPreview,
  onDownload,
  onImageToVideo,
}: {
  asset: CanvasAssetEntry;
  onFocus: (asset: CanvasAssetEntry) => void;
  onPreview: (asset: CanvasAssetEntry) => void;
  onDownload: (asset: CanvasAssetEntry) => void;
  onImageToVideo: (asset: CanvasAssetEntry) => void;
}) {
  return (
    <div
      className="group relative overflow-hidden rounded-xl border border-border bg-muted/30 transition-all hover:border-foreground/25 hover:shadow-sm"
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 140px" }}
    >
      {/* Click thumbnail to focus on canvas */}
      <button
        type="button"
        onClick={() => onFocus(asset)}
        title="点击定位到画布元素"
        className="relative block aspect-[4/3] w-full overflow-hidden bg-muted text-left"
      >
        {asset.mediaType === "video" ? (
          <>
            <video
              src={asset.url}
              width={240}
              height={180}
              muted
              playsInline
              preload="metadata"
              {...({ loading: "lazy" } as Record<string, string>)}
              className="h-full w-full object-cover"
            />
            <span className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
              <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              {asset.durationSeconds ? `${asset.durationSeconds}s` : "视频"}
            </span>
          </>
        ) : asset.url ? (
          <img
            alt={asset.name}
            src={asset.url}
            draggable={false}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
            N/A
          </div>
        )}

        {/* Quick hover toolbar */}
        <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/45 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span
            title="定位到画布"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </button>

      {/* Quick hover action pill bar on thumbnail — keeps footer title spacious */}
      <div className="pointer-events-none absolute inset-x-1.5 top-1.5 flex justify-end gap-1 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPreview(asset);
          }}
          title="放大预览与配方"
          aria-label={`预览 ${asset.name}`}
          className="flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
        >
          <Expand className="h-3 w-3" aria-hidden="true" />
        </button>
        {asset.mediaType === "image" && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onImageToVideo(asset);
            }}
            title="以此图为首帧生视频"
            aria-label={`用 ${asset.name} 生成视频`}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
          >
            <Film className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDownload(asset);
          }}
          title="下载"
          aria-label={`下载 ${asset.name}`}
          className="flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-colors hover:bg-black/85"
        >
          <Download className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      {/* Card footer — full width dedicated to readable title */}
      <div className="px-2 py-1.5">
        <span
          title={asset.name}
          className="block truncate text-[11px] font-medium leading-tight text-foreground"
        >
          {asset.name}
        </span>
      </div>
    </div>
  );
});

export function CanvasFilesPanel({
  excalidrawApi,
  open,
  onClose,
}: CanvasFilesPanelProps) {
  const [assets, setAssets] = useState<CanvasAssetEntry[]>([]);
  const [filter, setFilter] = useState<AssetFilter>("all");
  const [search, setSearch] = useState("");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const refreshFiles = useCallback(() => {
    if (!excalidrawApi) return;
    const allElements = excalidrawApi.getSceneElements() as ExcalidrawEl[];
    const files: Record<string, any> = excalidrawApi.getFiles() ?? {};
    const collected: CanvasAssetEntry[] = [];
    let imgIdx = 0;
    let vidIdx = 0;

    for (const el of allElements) {
      if (el.isDeleted) continue;

      if (el.type === "image" && el.fileId) {
        imgIdx++;
        const file = files[el.fileId];
        const storageUrl =
          (typeof el.customData?.storageUrl === "string" &&
            el.customData.storageUrl) ||
          (typeof file?.storageUrl === "string" && file.storageUrl) ||
          undefined;
        const url =
          (typeof file?.dataURL === "string" && file.dataURL) ||
          storageUrl ||
          "";
        const title =
          el.customData?.title ||
          el.customData?.label ||
          el.customData?.prompt?.slice(0, 32) ||
          `Image ${imgIdx}`;
        collected.push({
          id: el.id,
          mediaType: "image",
          name: title,
          url,
          ...(storageUrl ? { storageUrl } : {}),
          ...(typeof el.customData?.prompt === "string"
            ? { prompt: el.customData.prompt }
            : {}),
          ...(typeof el.customData?.model === "string"
            ? { model: el.customData.model }
            : {}),
          ...(typeof el.customData?.aspectRatio === "string"
            ? { aspectRatio: el.customData.aspectRatio }
            : {}),
          ...(typeof el.customData?.quality === "string"
            ? { quality: el.customData.quality }
            : {}),
          width: Math.round(el.width ?? 0),
          height: Math.round(el.height ?? 0),
          x: el.x ?? 0,
          y: el.y ?? 0,
        });
      } else if (
        el.type === "embeddable" &&
        (el.customData?.isVideo === true || isVideoUrl(el.link))
      ) {
        vidIdx++;
        const title =
          el.customData?.title ||
          el.customData?.prompt?.slice(0, 32) ||
          `Video ${vidIdx}`;
        collected.push({
          id: el.id,
          mediaType: "video",
          name: title,
          url: el.link ?? "",
          ...(typeof el.customData?.prompt === "string"
            ? { prompt: el.customData.prompt }
            : {}),
          ...(typeof el.customData?.model === "string"
            ? { model: el.customData.model }
            : {}),
          ...(typeof el.customData?.aspectRatio === "string"
            ? { aspectRatio: el.customData.aspectRatio }
            : {}),
          ...(typeof el.customData?.resolution === "string"
            ? { resolution: el.customData.resolution }
            : {}),
          ...(typeof el.customData?.durationSeconds === "number"
            ? { durationSeconds: el.customData.durationSeconds }
            : {}),
          width: Math.round(el.width ?? 0),
          height: Math.round(el.height ?? 0),
          x: el.x ?? 0,
          y: el.y ?? 0,
        });
      }
    }
    setAssets(collected.reverse());
  }, [excalidrawApi]);

  useEffect(() => {
    if (!open || !excalidrawApi) return;
    refreshFiles();
    const throttledRefresh = throttle(refreshFiles, 250);
    const unsubscribe = excalidrawApi.onChange(() => throttledRefresh());
    return () => {
      throttledRefresh.cancel();
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [open, excalidrawApi, refreshFiles]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && lightboxIndex === null) {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, onClose, lightboxIndex]);

  const counts = useMemo(
    () => ({
      all: assets.length,
      image: assets.filter((a) => a.mediaType === "image").length,
      video: assets.filter((a) => a.mediaType === "video").length,
    }),
    [assets],
  );

  const visibleAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (filter !== "all" && a.mediaType !== filter) return false;
      if (q) {
        const hay = `${a.name} ${a.prompt ?? ""} ${a.model ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, filter, search]);

  const lightboxItems = useMemo<LightboxMediaItem[]>(
    () =>
      visibleAssets.map((a) => ({
        id: a.id,
        mediaType: a.mediaType,
        url: a.url,
        title: a.name,
        prompt: a.prompt,
        model: a.model ?? null,
        aspectRatio: a.aspectRatio ?? null,
        quality: a.quality ?? null,
        resolution: a.resolution ?? null,
        durationSeconds: a.durationSeconds ?? null,
        width: a.width ?? null,
        height: a.height ?? null,
      })),
    [visibleAssets],
  );

  const focusAssetById = useCallback(
    (elementId: string) => {
      if (!excalidrawApi) return;
      const elements = excalidrawApi.getSceneElements() as ExcalidrawEl[];
      const target = elements.find((el) => el.id === elementId && !el.isDeleted);
      if (!target) return;
      excalidrawApi.updateScene({
        appState: { selectedElementIds: { [target.id]: true } },
      });
      if (typeof excalidrawApi.scrollToContent === "function") {
        excalidrawApi.scrollToContent([target], {
          fitToViewport: false,
          animate: true,
        });
      }
    },
    [excalidrawApi],
  );

  const handleDownload = useCallback((asset: CanvasAssetEntry) => {
    if (!asset.url) return;
    const ext = asset.mediaType === "video" ? "mp4" : "png";
    const a = document.createElement("a");
    a.href = asset.url;
    a.download = `${asset.name}.${ext}`;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.click();
  }, []);

  const handleImageToVideo = useCallback(
    (asset: CanvasAssetEntry) => {
      if (!excalidrawApi) return;
      const sourceUrl = asset.storageUrl || asset.url;
      const id = createVideoGeneratorElement(excalidrawApi, {
        aspectRatio: (asset.height ?? 0) > (asset.width ?? 0) ? "9:16" : "16:9",
        firstFrameUrl: sourceUrl,
        ...(asset.prompt ? { prompt: asset.prompt } : {}),
        x: asset.x + (asset.width ?? 400) + 48,
        y: asset.y,
      });
      excalidrawApi.updateScene({
        appState: { selectedElementIds: { [id]: true } },
      });
    },
    [excalidrawApi],
  );

  const handleRemixOnCanvas = useCallback(
    (item: LightboxMediaItem) => {
      if (!excalidrawApi) return;
      const source = visibleAssets.find((a) => a.id === item.id);
      if (!source) return;
      if (source.mediaType === "video") {
        const id = createVideoGeneratorElement(excalidrawApi, {
          aspectRatio: source.aspectRatio ?? "16:9",
          ...(source.model ? { model: source.model } : {}),
          ...(source.prompt ? { prompt: source.prompt } : {}),
          ...(source.resolution ? { resolution: source.resolution } : {}),
          ...(source.durationSeconds ? { duration: source.durationSeconds } : {}),
          x: source.x + (source.width ?? 400) + 48,
          y: source.y,
        });
        excalidrawApi.updateScene({
          appState: { selectedElementIds: { [id]: true } },
        });
      } else {
        const id = createImageGeneratorElement(excalidrawApi, {
          aspectRatio: source.aspectRatio ?? "1:1",
          ...(source.model ? { model: source.model } : {}),
          ...(source.quality ? { quality: source.quality } : {}),
          ...(source.prompt ? { prompt: source.prompt } : {}),
          inputImages: [source.storageUrl || source.url].filter(Boolean),
          x: source.x + (source.width ?? 400) + 48,
          y: source.y,
        });
        excalidrawApi.updateScene({
          appState: { selectedElementIds: { [id]: true } },
        });
      }
    },
    [excalidrawApi, visibleAssets],
  );

  if (!open) return null;

  return (
    <>
      <div
        className="fixed left-0 top-0 z-30 flex h-full w-[296px] flex-col border-r border-border bg-card shadow-float animate-in slide-in-from-left duration-200"
        onKeyDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <div className="flex h-[50px] shrink-0 items-center justify-between border-b border-border/60 px-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-semibold text-foreground">
              画布资产画廊
            </span>
          </div>
          <button
            type="button"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onClose}
            aria-label="关闭文件面板"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Search & Filter tabs */}
        <div className="space-y-2 border-b border-border/60 p-3">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="筛选画布图片或视频..."
              aria-label="筛选画布资产"
              className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-0.5">
            {(
              [
                { key: "all", label: `全部 ${counts.all}`, Icon: null },
                { key: "image", label: `图片 ${counts.image}`, Icon: ImageIcon },
                { key: "video", label: `视频 ${counts.video}`, Icon: Film },
              ] as const
            ).map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition-colors",
                  filter === key
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Asset Grid */}
        <div
          className="flex-1 overflow-y-auto p-3"
          style={{ contain: "layout style" }}
        >
          {visibleAssets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-xs font-medium text-muted-foreground">
                {assets.length === 0 ? "当前画布暂无图片或视频" : "没有匹配的资产"}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground/80">
                在画布生成图片/视频后，会实时汇总在这里
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {visibleAssets.map((asset, idx) => (
                <AssetCard
                  key={asset.id}
                  asset={asset}
                  onFocus={(a) => focusAssetById(a.id)}
                  onPreview={() => setLightboxIndex(idx)}
                  onDownload={handleDownload}
                  onImageToVideo={handleImageToVideo}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox for full preview + recipe + actions */}
      <MediaLightboxDialog
        items={lightboxItems}
        activeIndex={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onRemix={handleRemixOnCanvas}
        remixLabel="复用参数在画布重绘"
        onFocusOnCanvas={(item) => focusAssetById(item.id)}
        onImageToVideo={(item) => {
          const matched = visibleAssets.find((a) => a.id === item.id);
          if (matched) handleImageToVideo(matched);
        }}
      />
    </>
  );
}
