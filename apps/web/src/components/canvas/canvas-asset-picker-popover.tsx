"use client";

import { Layers, X } from "lucide-react";
import { useMemo } from "react";

export type PickedCanvasImage = {
  id: string;
  title: string;
  previewUrl: string;
  /** Prefer storageUrl over dataURL when sending to generation APIs */
  sourceUrl: string;
};

export function collectCanvasImages(excalidrawApi: any): PickedCanvasImage[] {
  if (!excalidrawApi) return [];
  const elements = (excalidrawApi.getSceneElements?.() ?? []) as any[];
  const files: Record<string, any> = excalidrawApi.getFiles?.() ?? {};
  const list: PickedCanvasImage[] = [];
  let idx = 0;

  for (const el of elements) {
    if (el.isDeleted || el.type !== "image" || !el.fileId) continue;
    idx += 1;
    const file = files[el.fileId];
    const dataURL: string =
      typeof file?.dataURL === "string" ? file.dataURL : "";
    const storageUrl: string | undefined =
      (typeof el.customData?.storageUrl === "string" && el.customData.storageUrl
        ? el.customData.storageUrl
        : undefined) ??
      (typeof file?.storageUrl === "string" && file.storageUrl
        ? file.storageUrl
        : undefined);
    const previewUrl = dataURL || storageUrl || "";
    if (!previewUrl) continue;
    list.push({
      id: el.id as string,
      title:
        (typeof el.customData?.title === "string" && el.customData.title) ||
        `画布图片 ${idx}`,
      previewUrl,
      sourceUrl: storageUrl || dataURL,
    });
  }

  return list.reverse();
}

export function CanvasAssetPickerPopover({
  excalidrawApi,
  title = "从当前画布选取图片",
  onPick,
  onClose,
}: {
  excalidrawApi: any;
  title?: string;
  onPick: (img: PickedCanvasImage) => void;
  onClose: () => void;
}) {
  const images = useMemo(
    () => collectCanvasImages(excalidrawApi),
    [excalidrawApi],
  );

  return (
    <div className="absolute bottom-full left-0 z-50 mb-2 w-[276px] rounded-2xl border border-border bg-card p-3 shadow-float">
      <div className="mb-2 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Layers className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          {title}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭画布选图"
          className="flex h-5 w-5 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {images.length === 0 ? (
        <p className="py-5 text-center text-xs text-muted-foreground">
          当前画布暂无可选图片
        </p>
      ) : (
        <div className="grid max-h-[200px] grid-cols-3 gap-2 overflow-y-auto pr-0.5">
          {images.map((img) => (
            <button
              key={img.id}
              type="button"
              onClick={() => {
                onPick(img);
                onClose();
              }}
              title={img.title}
              className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted transition-all hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <img
                src={img.previewUrl}
                alt={img.title}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 py-0.5 text-[9px] text-white opacity-0 transition-opacity group-hover:opacity-100">
                {img.title}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
