"use client";

import {
  ArrowUpRight,
  Circle,
  Hand,
  ImageUp,
  Minus,
  MousePointer2,
  Pencil,
  Sparkles,
  Square,
  Type,
  Video,
} from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { CanvasJobQueuePill } from "@/components/canvas/canvas-job-queue-pill";
import {
  CanvasSelectionToolbar,
  type SelectedImageActionTarget,
  type SelectedVideoActionTarget,
  type SelectionToolbarTarget,
} from "@/components/canvas/canvas-selection-toolbar";
import { ImageGeneratorPanel } from "@/components/canvas/image-generator-panel";
import {
  StoryboardPreviewModal,
  type StoryboardClip,
} from "@/components/canvas/storyboard-preview-modal";
import { VideoGeneratorPanel } from "@/components/canvas/video-generator-panel";
import { VideoPlayerPanel } from "@/components/canvas/video-player-panel";
import {
  MediaLightboxDialog,
  type LightboxMediaItem,
} from "@/components/gallery/media-lightbox-dialog";
import { useToast } from "@/components/toast";
import { useCanvasGenerationJobs } from "@/hooks/use-canvas-generation-jobs";
import {
  createExcalidrawImageElement,
  isVideoUrl,
  scaleToFit,
} from "@/lib/canvas-elements";
import {
  createImageGeneratorElement,
  getImageGeneratorData,
  isImageGeneratorElement,
  type ImageGeneratorData,
} from "@/lib/canvas-image-generator";
import {
  createVideoGeneratorElement,
  getVideoGeneratorData,
  isVideoGeneratorElement,
  type VideoGeneratorData,
} from "@/lib/canvas-video-generator";
import {
  extractVideoFrame,
  type ExtractedFrame,
} from "@/lib/video-frame-extractor";

type ToolType =
  | "hand"
  | "selection"
  | "rectangle"
  | "ellipse"
  | "arrow"
  | "line"
  | "freedraw"
  | "text"
  | "image";

const TOOL_GROUPS: (ToolType | null)[] = [
  "hand",
  "selection",
  null,
  "rectangle",
  "ellipse",
  "arrow",
  "line",
  "freedraw",
  null,
  "text",
  "image",
];

const TOOL_ICONS: Record<
  ToolType,
  React.ComponentType<{ className?: string }>
> = {
  hand: Hand,
  selection: MousePointer2,
  rectangle: Square,
  ellipse: Circle,
  arrow: ArrowUpRight,
  line: Minus,
  freedraw: Pencil,
  text: Type,
  image: ImageUp,
};

const TOOL_LABELS: Record<ToolType, string> = {
  hand: "拖拽画布 (H)",
  selection: "选择 (V)",
  rectangle: "矩形 (R)",
  ellipse: "椭圆 (O)",
  arrow: "箭头 (A)",
  line: "直线 (L)",
  freedraw: "画笔 (P)",
  text: "文字 (T)",
  image: "图片 (9)",
};

type CanvasToolMenuProps = {
  accessToken: string;
  excalidrawApi: any;
  leftPanelOpen?: boolean;
  projectId?: string;
  canvasId?: string;
  onAskAgent?: () => void;
};

function shortFileId(): string {
  return (
    Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
  ).slice(0, 18);
}

/** Memoized shimmer overlay for a single generating element */
const GeneratingOverlay = memo(function GeneratingOverlay({
  id,
  screenX,
  screenY,
  screenW,
  screenH,
  model,
}: {
  id: string;
  screenX: number;
  screenY: number;
  screenW: number;
  screenH: number;
  model?: string;
}) {
  return (
    <div
      key={id}
      className="pointer-events-none fixed overflow-hidden rounded-lg"
      style={{
        left: screenX,
        top: screenY,
        width: screenW,
        height: screenH,
        zIndex: 99,
      }}
    >
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-muted">
        <svg
          className="h-12 w-12 text-muted-foreground/40"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
        </svg>
        {model && (
          <span className="mt-2 rounded-full bg-foreground/5 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {model
              .split("/")
              .pop()
              ?.split("-")
              .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" ")}
          </span>
        )}
        <span className="mt-1 text-[11px] text-muted-foreground">
          后台生成中...
        </span>
      </div>
      <div className="absolute inset-0 animate-shimmer-scan">
        <div
          className="h-full w-1/2"
          style={{
            background:
              "linear-gradient(110deg, transparent 0%, rgba(255,255,255,0.5) 50%, transparent 100%)",
          }}
        />
      </div>
    </div>
  );
});

export function CanvasToolMenu({
  accessToken,
  excalidrawApi,
  leftPanelOpen,
  projectId,
  canvasId,
  onAskAgent,
}: CanvasToolMenuProps) {
  const { success: toastSuccess, error: toastError } = useToast();
  const [activeTool, setActiveTool] = useState<string>("selection");

  // Non-blocking canvas-level generation job manager
  const {
    tasks,
    submitImageBatch,
    submitVideo,
    cancelTask,
    clearFinishedTasks,
    focusTaskElement,
  } = useCanvasGenerationJobs({
    excalidrawApi,
    accessToken,
    ...(projectId ? { projectId } : {}),
    ...(canvasId ? { canvasId } : {}),
  });

  // Image generator state
  const [activeGeneratorId, setActiveGeneratorId] = useState<string | null>(
    null,
  );
  const [generatorData, setGeneratorData] =
    useState<ImageGeneratorData | null>(null);
  const [generatorBounds, setGeneratorBounds] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Video generator state
  const [activeVideoGenId, setActiveVideoGenId] = useState<string | null>(null);
  const [videoGenData, setVideoGenData] = useState<VideoGeneratorData | null>(
    null,
  );
  const [videoGenBounds, setVideoGenBounds] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Video player state (for completed video elements)
  const [activeVideoPlayerId, setActiveVideoPlayerId] = useState<string | null>(
    null,
  );
  const [videoPlayerData, setVideoPlayerData] = useState<{
    videoUrl: string;
    mimeType: string;
    durationSeconds?: number;
    title?: string;
    prompt?: string;
    model?: string;
    aspectRatio?: string;
    resolution?: string;
  } | null>(null);
  const [videoPlayerBounds, setVideoPlayerBounds] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Contextual toolbar target (selected image / video / multi-video)
  const [selectionTarget, setSelectionTarget] =
    useState<SelectionToolbarTarget | null>(null);
  const [extractingFrame, setExtractingFrame] = useState(false);

  // Lightbox & Storyboard modal state
  const [inspectItem, setInspectItem] = useState<LightboxMediaItem | null>(
    null,
  );
  const [storyboardClips, setStoryboardClips] = useState<StoryboardClip[]>([]);
  const [storyboardOpen, setStoryboardOpen] = useState(false);

  const [canvasScrollZoom, setCanvasScrollZoom] = useState({
    scrollX: 0,
    scrollY: 0,
    zoom: 1,
  });

  // Track generating elements for shimmer overlay
  const [generatingElements, setGeneratingElements] = useState<
    Array<{
      id: string;
      screenX: number;
      screenY: number;
      screenW: number;
      screenH: number;
      model?: string;
    }>
  >([]);

  const activeGeneratorIdRef = useRef(activeGeneratorId);
  activeGeneratorIdRef.current = activeGeneratorId;
  const activeVideoGenIdRef = useRef(activeVideoGenId);
  activeVideoGenIdRef.current = activeVideoGenId;
  const activeVideoPlayerIdRef = useRef(activeVideoPlayerId);
  activeVideoPlayerIdRef.current = activeVideoPlayerId;
  const prevGeneratingKeyRef = useRef("");
  const prevSelectionKeyRef = useRef("");

  const closeAllPanels = useCallback(() => {
    setActiveGeneratorId(null);
    setGeneratorData(null);
    setGeneratorBounds(null);
    setActiveVideoGenId(null);
    setVideoGenData(null);
    setVideoGenBounds(null);
    setActiveVideoPlayerId(null);
    setVideoPlayerData(null);
    setVideoPlayerBounds(null);
  }, []);

  // Subscribe to Excalidraw changes
  useEffect(() => {
    if (!excalidrawApi) return;

    const unsubscribe = excalidrawApi.onChange(
      (elements: any[], appState: any) => {
        const tool = appState?.activeTool?.type;
        if (tool) setActiveTool((prev: string) => (prev === tool ? prev : tool));

        const scrollX = appState?.scrollX ?? 0;
        const scrollY = appState?.scrollY ?? 0;
        const zoom = appState?.zoom?.value ?? 1;
        setCanvasScrollZoom((prev) => {
          if (
            prev.scrollX === scrollX &&
            prev.scrollY === scrollY &&
            prev.zoom === zoom
          ) {
            return prev;
          }
          return { scrollX, scrollY, zoom };
        });

        const selectedIds = appState?.selectedElementIds ?? {};
        const selectedElements = elements.filter(
          (el: any) => selectedIds[el.id] && !el.isDeleted,
        );

        const currentId = activeGeneratorIdRef.current;
        const currentVideoId = activeVideoGenIdRef.current;

        if (selectedElements.length === 1) {
          const sel = selectedElements[0];

          if (isImageGeneratorElement(sel)) {
            if (currentId !== sel.id) {
              setActiveGeneratorId(sel.id as string);
              setGeneratorData(getImageGeneratorData(sel));
              if (currentVideoId) {
                setActiveVideoGenId(null);
                setVideoGenData(null);
                setVideoGenBounds(null);
              }
              if (activeVideoPlayerIdRef.current) {
                setActiveVideoPlayerId(null);
                setVideoPlayerData(null);
                setVideoPlayerBounds(null);
              }
            }
            setGeneratorBounds({
              x: sel.x as number,
              y: sel.y as number,
              width: sel.width as number,
              height: sel.height as number,
            });
            if (prevSelectionKeyRef.current !== "") {
              prevSelectionKeyRef.current = "";
              setSelectionTarget(null);
            }
          } else if (isVideoGeneratorElement(sel)) {
            if (currentVideoId !== sel.id) {
              setActiveVideoGenId(sel.id as string);
              setVideoGenData(getVideoGeneratorData(sel));
              if (currentId) {
                setActiveGeneratorId(null);
                setGeneratorData(null);
                setGeneratorBounds(null);
              }
              if (activeVideoPlayerIdRef.current) {
                setActiveVideoPlayerId(null);
                setVideoPlayerData(null);
                setVideoPlayerBounds(null);
              }
            }
            setVideoGenBounds({
              x: sel.x as number,
              y: sel.y as number,
              width: sel.width as number,
              height: sel.height as number,
            });
            if (prevSelectionKeyRef.current !== "") {
              prevSelectionKeyRef.current = "";
              setSelectionTarget(null);
            }
          } else if (
            sel.type === "embeddable" &&
            (isVideoUrl(sel.link as string) || sel.customData?.isVideo === true)
          ) {
            if (activeVideoPlayerIdRef.current !== sel.id) {
              setActiveVideoPlayerId(sel.id as string);
              setVideoPlayerData({
                videoUrl: sel.link as string,
                mimeType: (sel.customData?.mimeType as string) ?? "video/mp4",
                ...(sel.customData?.durationSeconds != null
                  ? {
                      durationSeconds: sel.customData.durationSeconds as number,
                    }
                  : {}),
                ...(sel.customData?.title != null
                  ? { title: sel.customData.title as string }
                  : {}),
                ...(sel.customData?.prompt != null
                  ? { prompt: sel.customData.prompt as string }
                  : {}),
                ...(sel.customData?.model != null
                  ? { model: sel.customData.model as string }
                  : {}),
                ...(sel.customData?.aspectRatio != null
                  ? { aspectRatio: sel.customData.aspectRatio as string }
                  : {}),
                ...(sel.customData?.resolution != null
                  ? { resolution: sel.customData.resolution as string }
                  : {}),
              });
              if (currentId) {
                setActiveGeneratorId(null);
                setGeneratorData(null);
                setGeneratorBounds(null);
              }
              if (currentVideoId) {
                setActiveVideoGenId(null);
                setVideoGenData(null);
                setVideoGenBounds(null);
              }
            }
            const bounds = {
              x: sel.x as number,
              y: sel.y as number,
              width: sel.width as number,
              height: sel.height as number,
            };
            setVideoPlayerBounds(bounds);

            const key = `vid:${sel.id}:${bounds.x}:${bounds.y}:${bounds.width}:${bounds.height}`;
            if (key !== prevSelectionKeyRef.current) {
              prevSelectionKeyRef.current = key;
              setSelectionTarget({
                kind: "video",
                id: sel.id as string,
                bounds,
                title:
                  (sel.customData?.title as string) ||
                  (sel.customData?.prompt as string)?.slice(0, 40) ||
                  "AI 视频",
                videoUrl: sel.link as string,
                mimeType: (sel.customData?.mimeType as string) ?? "video/mp4",
                durationSeconds: sel.customData?.durationSeconds as
                  | number
                  | undefined,
                prompt: sel.customData?.prompt as string | undefined,
                model: sel.customData?.model as string | undefined,
                aspectRatio: sel.customData?.aspectRatio as string | undefined,
                resolution: sel.customData?.resolution as string | undefined,
              });
            }
          } else if (sel.type === "image" && sel.fileId) {
            if (currentId || currentVideoId || activeVideoPlayerIdRef.current) {
              closeAllPanels();
            }
            const bounds = {
              x: sel.x as number,
              y: sel.y as number,
              width: sel.width as number,
              height: sel.height as number,
            };
            const key = `img:${sel.id}:${bounds.x}:${bounds.y}:${bounds.width}:${bounds.height}`;
            if (key !== prevSelectionKeyRef.current) {
              prevSelectionKeyRef.current = key;
              const files: Record<string, any> = excalidrawApi.getFiles() ?? {};
              const file = files[sel.fileId];
              const dataUrl: string =
                typeof file?.dataURL === "string" ? file.dataURL : "";
              const storageUrl: string | undefined =
                (typeof sel.customData?.storageUrl === "string" &&
                sel.customData.storageUrl
                  ? sel.customData.storageUrl
                  : undefined) ??
                (typeof file?.storageUrl === "string" && file.storageUrl
                  ? file.storageUrl
                  : undefined);
              const previewUrl = dataUrl || storageUrl || "";
              if (previewUrl) {
                const batchGroupId =
                  typeof sel.customData?.batchGroupId === "string"
                    ? sel.customData.batchGroupId
                    : undefined;
                const batchSiblingCount = batchGroupId
                  ? elements.filter(
                      (other: any) =>
                        !other.isDeleted &&
                        other.id !== sel.id &&
                        other.customData?.batchGroupId === batchGroupId,
                    ).length
                  : 0;
                const inputImages = Array.isArray(sel.customData?.inputImages)
                  ? sel.customData.inputImages.filter(
                      (u: unknown): u is string => typeof u === "string",
                    )
                  : undefined;

                setSelectionTarget({
                  kind: "image",
                  id: sel.id as string,
                  bounds,
                  title:
                    (sel.customData?.title as string) ||
                    (sel.customData?.prompt as string)?.slice(0, 40) ||
                    "画布图片",
                  previewUrl,
                  sourceUrl: storageUrl || dataUrl,
                  prompt: sel.customData?.prompt as string | undefined,
                  model: sel.customData?.model as string | undefined,
                  aspectRatio: sel.customData?.aspectRatio as string | undefined,
                  quality: sel.customData?.quality as string | undefined,
                  inputImages,
                  batchGroupId,
                  batchSiblingCount,
                });
              }
            }
          } else {
            if (currentId || currentVideoId || activeVideoPlayerIdRef.current) {
              closeAllPanels();
            }
            if (prevSelectionKeyRef.current !== "") {
              prevSelectionKeyRef.current = "";
              setSelectionTarget(null);
            }
          }
        } else {
          if (currentId || currentVideoId || activeVideoPlayerIdRef.current) {
            closeAllPanels();
          }

          // Multi-video selection -> Storyboard Sequential Preview!
          const selectedVideos = selectedElements.filter(
            (el: any) =>
              el.type === "embeddable" &&
              (isVideoUrl(el.link as string) || el.customData?.isVideo === true),
          );

          if (selectedVideos.length >= 2) {
            const sorted = [...selectedVideos].sort((a, b) =>
              Math.abs((a.y ?? 0) - (b.y ?? 0)) > 160
                ? (a.y ?? 0) - (b.y ?? 0)
                : (a.x ?? 0) - (b.x ?? 0),
            );
            const minX = Math.min(...sorted.map((v) => v.x ?? 0));
            const minY = Math.min(...sorted.map((v) => v.y ?? 0));
            const maxX = Math.max(
              ...sorted.map((v) => (v.x ?? 0) + (v.width ?? 400)),
            );
            const maxY = Math.max(
              ...sorted.map((v) => (v.y ?? 0) + (v.height ?? 225)),
            );
            const key = `multi:${sorted.map((v) => v.id).join(",")}:${minX}:${minY}`;
            if (key !== prevSelectionKeyRef.current) {
              prevSelectionKeyRef.current = key;
              setSelectionTarget({
                kind: "multi-video",
                bounds: {
                  x: minX,
                  y: minY,
                  width: maxX - minX,
                  height: maxY - minY,
                },
                videos: sorted.map((v, idx) => ({
                  kind: "video",
                  id: v.id as string,
                  bounds: {
                    x: v.x ?? 0,
                    y: v.y ?? 0,
                    width: v.width ?? 400,
                    height: v.height ?? 225,
                  },
                  title:
                    (v.customData?.title as string) || `镜头 ${idx + 1}`,
                  videoUrl: v.link as string,
                  mimeType: (v.customData?.mimeType as string) ?? "video/mp4",
                  durationSeconds: v.customData?.durationSeconds as
                    | number
                    | undefined,
                  prompt: v.customData?.prompt as string | undefined,
                  model: v.customData?.model as string | undefined,
                  aspectRatio: v.customData?.aspectRatio as string | undefined,
                  resolution: v.customData?.resolution as string | undefined,
                })),
              });
            }
          } else if (prevSelectionKeyRef.current !== "") {
            prevSelectionKeyRef.current = "";
            setSelectionTarget(null);
          }
        }

        // Generating elements shimmer overlay
        const generatingRaw = elements.filter(
          (el: any) =>
            !el.isDeleted &&
            (isImageGeneratorElement(el) || isVideoGeneratorElement(el)) &&
            el.customData?.status === "generating",
        );

        const genKey = generatingRaw
          .map(
            (el: any) =>
              `${el.id}:${el.x}:${el.y}:${el.width}:${el.height}:${scrollX}:${scrollY}:${zoom}`,
          )
          .join("|");

        if (genKey !== prevGeneratingKeyRef.current) {
          prevGeneratingKeyRef.current = genKey;
          setGeneratingElements(
            generatingRaw.map((el: any) => ({
              id: el.id as string,
              screenX: ((el.x as number) + scrollX) * zoom,
              screenY: ((el.y as number) + scrollY) * zoom,
              screenW: (el.width as number) * zoom,
              screenH: (el.height as number) * zoom,
              ...(el.customData?.model
                ? { model: el.customData.model as string }
                : {}),
            })),
          );
        }
      },
    );

    return unsubscribe;
  }, [excalidrawApi, closeAllPanels]);

  const handleToolChange = useCallback(
    (tool: ToolType) => {
      excalidrawApi?.setActiveTool({ type: tool });
    },
    [excalidrawApi],
  );

  const selectGeneratorOnCanvas = useCallback(
    (elementId: string, kind: "image" | "video") => {
      if (!excalidrawApi) return;
      excalidrawApi.updateScene({
        appState: { selectedElementIds: { [elementId]: true } },
      });
      const el = excalidrawApi
        .getSceneElements()
        .find((e: any) => e.id === elementId);
      if (!el) return;
      const bounds = {
        x: el.x as number,
        y: el.y as number,
        width: el.width as number,
        height: el.height as number,
      };
      if (kind === "image") {
        setActiveGeneratorId(elementId);
        setGeneratorData(getImageGeneratorData(el));
        setGeneratorBounds(bounds);
      } else {
        setActiveVideoGenId(elementId);
        setVideoGenData(getVideoGeneratorData(el));
        setVideoGenBounds(bounds);
      }
    },
    [excalidrawApi],
  );

  const handleCreateImageGenerator = useCallback(() => {
    if (!excalidrawApi) return;
    const elementId = createImageGeneratorElement(excalidrawApi);
    selectGeneratorOnCanvas(elementId, "image");
  }, [excalidrawApi, selectGeneratorOnCanvas]);

  const handleCreateVideoGenerator = useCallback(() => {
    if (!excalidrawApi) return;
    const videoId = createVideoGeneratorElement(excalidrawApi, {
      aspectRatio: "16:9",
    });
    selectGeneratorOnCanvas(videoId, "video");
  }, [excalidrawApi, selectGeneratorOnCanvas]);

  // --- Contextual Toolbar Handlers ---

  const handleImageToVideo = useCallback(
    (target: SelectedImageActionTarget) => {
      if (!excalidrawApi) return;
      const ratio = target.bounds.height > target.bounds.width ? "9:16" : "16:9";
      const id = createVideoGeneratorElement(excalidrawApi, {
        aspectRatio: ratio,
        firstFrameUrl: target.sourceUrl,
        ...(target.prompt ? { prompt: target.prompt } : {}),
        x: target.bounds.x + target.bounds.width + 48,
        y: target.bounds.y,
      });
      selectGeneratorOnCanvas(id, "video");
    },
    [excalidrawApi, selectGeneratorOnCanvas],
  );

  const handleImageVariation = useCallback(
    (target: SelectedImageActionTarget) => {
      if (!excalidrawApi) return;
      const id = createImageGeneratorElement(excalidrawApi, {
        aspectRatio: target.aspectRatio ?? "1:1",
        ...(target.model ? { model: target.model } : {}),
        ...(target.quality ? { quality: target.quality } : {}),
        prompt: target.prompt ?? "保持主体与构图氛围，生成细节更丰富的视觉变体",
        inputImages: [target.sourceUrl],
        batchCount: 2,
        x: target.bounds.x + target.bounds.width + 48,
        y: target.bounds.y,
      });
      selectGeneratorOnCanvas(id, "image");
    },
    [excalidrawApi, selectGeneratorOnCanvas],
  );

  const handleRecallImageParams = useCallback(
    (target: SelectedImageActionTarget) => {
      if (!excalidrawApi) return;
      const id = createImageGeneratorElement(excalidrawApi, {
        aspectRatio: target.aspectRatio ?? "1:1",
        ...(target.model ? { model: target.model } : {}),
        ...(target.quality ? { quality: target.quality } : {}),
        ...(target.prompt ? { prompt: target.prompt } : {}),
        x: target.bounds.x + target.bounds.width + 48,
        y: target.bounds.y,
      });
      selectGeneratorOnCanvas(id, "image");
    },
    [excalidrawApi, selectGeneratorOnCanvas],
  );

  const handleRecallVideoParams = useCallback(
    (target: SelectedVideoActionTarget) => {
      if (!excalidrawApi) return;
      const id = createVideoGeneratorElement(excalidrawApi, {
        aspectRatio: target.aspectRatio ?? "16:9",
        ...(target.model ? { model: target.model } : {}),
        ...(target.durationSeconds ? { duration: target.durationSeconds } : {}),
        ...(target.resolution ? { resolution: target.resolution } : {}),
        ...(target.prompt ? { prompt: target.prompt } : {}),
        x: target.bounds.x + target.bounds.width + 48,
        y: target.bounds.y,
      });
      selectGeneratorOnCanvas(id, "video");
    },
    [excalidrawApi, selectGeneratorOnCanvas],
  );

  const insertFrameOnCanvas = useCallback(
    (
      frame: ExtractedFrame,
      anchorBounds: { x: number; y: number; width: number; height: number },
      label: string,
    ) => {
      if (!excalidrawApi) return;
      const fileId = shortFileId();
      excalidrawApi.addFiles([
        {
          id: fileId,
          dataURL: frame.dataUrl,
          mimeType: "image/png",
          created: Date.now(),
        },
      ]);
      const scaled = scaleToFit(frame.width, frame.height, 420);
      const imgEl = createExcalidrawImageElement({
        fileId,
        x: anchorBounds.x + anchorBounds.width + 40,
        y: anchorBounds.y,
        width: scaled.width,
        height: scaled.height,
        title: label,
        source: "generated",
      });
      excalidrawApi.updateScene({
        elements: [...excalidrawApi.getSceneElements(), imgEl],
        appState: { selectedElementIds: { [imgEl.id as string]: true } },
        captureUpdate: "IMMEDIATELY",
      });
      toastSuccess("已截取视频画面到画布");
    },
    [excalidrawApi, toastSuccess],
  );

  const handleExtendVideoFromLastFrame = useCallback(
    async (
      videoUrl: string,
      anchorBounds: { x: number; y: number; width: number; height: number },
      meta?: {
        prompt?: string | undefined;
        model?: string | undefined;
        aspectRatio?: string | undefined;
        durationSeconds?: number | undefined;
        resolution?: string | undefined;
      },
    ) => {
      if (!excalidrawApi || extractingFrame) return;
      setExtractingFrame(true);
      try {
        const frame = await extractVideoFrame(videoUrl, "last");
        const ratio =
          meta?.aspectRatio ??
          (frame.height > frame.width ? "9:16" : "16:9");
        const id = createVideoGeneratorElement(excalidrawApi, {
          aspectRatio: ratio,
          ...(meta?.model ? { model: meta.model } : {}),
          ...(meta?.durationSeconds ? { duration: meta.durationSeconds } : {}),
          ...(meta?.resolution ? { resolution: meta.resolution } : {}),
          prompt: meta?.prompt
            ? `承接上一镜头动作自然延续：${meta.prompt}`
            : "承接上一镜头画面自然延续动作与镜头运动",
          firstFrameUrl: frame.dataUrl,
          x: anchorBounds.x + anchorBounds.width + 48,
          y: anchorBounds.y,
        });
        selectGeneratorOnCanvas(id, "video");
        toastSuccess("已自动抽取尾帧并设为下一段视频首帧");
      } catch (err) {
        console.warn("[canvas-tool-menu] last-frame extract failed:", err);
        toastError("尾帧抽取失败，请尝试在播放器中手动截图或上传首帧");
      } finally {
        setExtractingFrame(false);
      }
    },
    [
      excalidrawApi,
      extractingFrame,
      selectGeneratorOnCanvas,
      toastSuccess,
      toastError,
    ],
  );

  const handleKeepBestInBatch = useCallback(
    (target: SelectedImageActionTarget) => {
      if (!excalidrawApi || !target.batchGroupId) return;
      const all = excalidrawApi.getSceneElements() as any[];
      let removed = 0;
      const updated = all.map((el) => {
        if (
          !el.isDeleted &&
          el.id !== target.id &&
          el.customData?.batchGroupId === target.batchGroupId
        ) {
          removed += 1;
          return { ...el, isDeleted: true };
        }
        return el;
      });
      if (removed > 0) {
        excalidrawApi.updateScene({
          elements: updated,
          appState: { selectedElementIds: { [target.id]: true } },
          captureUpdate: "IMMEDIATELY",
        });
        toastSuccess(`已保留当前图片，清理了同批 ${removed} 张草稿`);
      }
    },
    [excalidrawApi, toastSuccess],
  );

  const handleInspectMedia = useCallback(
    (target: SelectedImageActionTarget | SelectedVideoActionTarget) => {
      if (target.kind === "image") {
        setInspectItem({
          id: target.id,
          mediaType: "image",
          url: target.previewUrl,
          title: target.title,
          prompt: target.prompt,
          model: target.model ?? null,
          aspectRatio: target.aspectRatio ?? null,
          quality: target.quality ?? null,
          inputImages: target.inputImages,
          width: Math.round(target.bounds.width),
          height: Math.round(target.bounds.height),
        });
      } else {
        setInspectItem({
          id: target.id,
          mediaType: "video",
          url: target.videoUrl,
          title: target.title,
          prompt: target.prompt,
          model: target.model ?? null,
          aspectRatio: target.aspectRatio ?? null,
          resolution: target.resolution ?? null,
          durationSeconds: target.durationSeconds ?? null,
          width: Math.round(target.bounds.width),
          height: Math.round(target.bounds.height),
        });
      }
    },
    [],
  );

  const handleDownloadTarget = useCallback(
    (target: SelectedImageActionTarget | SelectedVideoActionTarget) => {
      const a = document.createElement("a");
      a.href = target.kind === "image" ? target.previewUrl : target.videoUrl;
      a.download = `${target.title}.${target.kind === "image" ? "png" : "mp4"}`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.click();
    },
    [],
  );

  const handleOpenStoryboard = useCallback(
    (videos: SelectedVideoActionTarget[]) => {
      setStoryboardClips(
        videos.map((v) => ({
          id: v.id,
          url: v.videoUrl,
          title: v.title,
          durationSeconds: v.durationSeconds,
          prompt: v.prompt,
        })),
      );
      setStoryboardOpen(true);
    },
    [],
  );

  const handleCloseGenerator = useCallback(() => {
    setActiveGeneratorId(null);
    setGeneratorData(null);
    setGeneratorBounds(null);
  }, []);

  const handleCloseVideoGenerator = useCallback(() => {
    setActiveVideoGenId(null);
    setVideoGenData(null);
    setVideoGenBounds(null);
  }, []);

  const handleCloseVideoPlayer = useCallback(() => {
    setActiveVideoPlayerId(null);
    setVideoPlayerData(null);
    setVideoPlayerBounds(null);
  }, []);

  return (
    <>
      {/* Main Bottom Tool Menu */}
      <div
        className="absolute bottom-5 z-30 flex items-center gap-0.5 rounded-xl border border-border bg-card/80 p-1 shadow-card backdrop-blur-lg transition-[left,transform] duration-200"
        style={{
          left: leftPanelOpen ? "calc(140px + 50%)" : "50%",
          transform: "translateX(-50%)",
        }}
      >
        {TOOL_GROUPS.map((tool, i) => {
          if (tool === null) {
            return <div key={`sep-${i}`} className="mx-0.5 h-6 w-px bg-border" />;
          }

          const Icon = TOOL_ICONS[tool];
          const isActive = activeTool === tool;

          return (
            <button
              key={tool}
              type="button"
              title={TOOL_LABELS[tool]}
              aria-label={TOOL_LABELS[tool]}
              onMouseDown={(e) => {
                e.preventDefault();
                handleToolChange(tool);
              }}
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
                isActive
                  ? "bg-foreground/[0.08] text-foreground"
                  : "text-foreground/60 hover:bg-foreground/[0.04] hover:text-foreground"
              }`}
            >
              <Icon className="size-[16px]" />
            </button>
          );
        })}

        <div className="mx-0.5 h-6 w-px bg-border" />

        {/* AI Image */}
        <button
          type="button"
          title="AI 生成图片（支持参考图与 1/2/4 批量出图）"
          aria-label="AI 生成图片"
          onClick={handleCreateImageGenerator}
          className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
            activeGeneratorId
              ? "bg-foreground/[0.08] text-foreground"
              : "text-foreground/60 hover:bg-foreground/[0.04] hover:text-foreground"
          }`}
        >
          <Sparkles className="size-[16px]" />
        </button>

        {/* AI Video */}
        <button
          type="button"
          title="AI 生成视频（支持画布首尾帧、运镜与原生音频）"
          aria-label="AI 生成视频"
          onClick={handleCreateVideoGenerator}
          className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
            activeVideoGenId
              ? "bg-foreground/[0.08] text-foreground"
              : "text-foreground/60 hover:bg-foreground/[0.04] hover:text-foreground"
          }`}
        >
          <Video className="size-[16px]" />
        </button>
      </div>

      {/* Contextual Floating Action Toolbar above selected Image / Video / Multi-Video */}
      {selectionTarget && (
        <CanvasSelectionToolbar
          target={selectionTarget}
          canvasScrollZoom={canvasScrollZoom}
          extractingFrame={extractingFrame}
          onImageToVideo={handleImageToVideo}
          onImageVariation={handleImageVariation}
          onRecallImageParams={handleRecallImageParams}
          onInspectMedia={handleInspectMedia}
          onDownload={handleDownloadTarget}
          onExtendVideoFromLastFrame={(v) =>
            void handleExtendVideoFromLastFrame(v.videoUrl, v.bounds, {
              prompt: v.prompt,
              model: v.model,
              aspectRatio: v.aspectRatio,
              durationSeconds: v.durationSeconds,
              resolution: v.resolution,
            })
          }
          onRecallVideoParams={handleRecallVideoParams}
          onOpenStoryboard={handleOpenStoryboard}
          onKeepBestInBatch={handleKeepBestInBatch}
          onAskAgent={onAskAgent}
        />
      )}

      {/* Image Generator Panel */}
      {activeGeneratorId && generatorData && generatorBounds && (
        <ImageGeneratorPanel
          elementId={activeGeneratorId}
          elementBounds={generatorBounds}
          data={generatorData}
          excalidrawApi={excalidrawApi}
          accessToken={accessToken}
          canvasScrollZoom={canvasScrollZoom}
          onSubmitBatch={submitImageBatch}
          onClose={handleCloseGenerator}
        />
      )}

      {/* Video Generator Panel */}
      {activeVideoGenId && videoGenData && videoGenBounds && (
        <VideoGeneratorPanel
          elementId={activeVideoGenId}
          elementBounds={videoGenBounds}
          data={videoGenData}
          excalidrawApi={excalidrawApi}
          accessToken={accessToken}
          canvasScrollZoom={canvasScrollZoom}
          onSubmitVideo={submitVideo}
          onClose={handleCloseVideoGenerator}
        />
      )}

      {/* Video Player Panel */}
      {activeVideoPlayerId && videoPlayerData && videoPlayerBounds && (
        <VideoPlayerPanel
          elementId={activeVideoPlayerId}
          elementBounds={videoPlayerBounds}
          videoUrl={videoPlayerData.videoUrl}
          mimeType={videoPlayerData.mimeType}
          {...(videoPlayerData.durationSeconds != null
            ? { durationSeconds: videoPlayerData.durationSeconds }
            : {})}
          {...(videoPlayerData.title != null
            ? { title: videoPlayerData.title }
            : {})}
          canvasScrollZoom={canvasScrollZoom}
          onCaptureFrameToCanvas={(frame) =>
            insertFrameOnCanvas(
              frame,
              videoPlayerBounds,
              `${videoPlayerData.title || "视频"}-关键帧`,
            )
          }
          onExtendFromLastFrame={() =>
            void handleExtendVideoFromLastFrame(
              videoPlayerData.videoUrl,
              videoPlayerBounds,
              {
                prompt: videoPlayerData.prompt,
                model: videoPlayerData.model,
                aspectRatio: videoPlayerData.aspectRatio,
                durationSeconds: videoPlayerData.durationSeconds,
                resolution: videoPlayerData.resolution,
              },
            )
          }
          onClose={handleCloseVideoPlayer}
        />
      )}

      {/* Floating Background Job Queue Pill & Drawer */}
      <CanvasJobQueuePill
        tasks={tasks}
        onFocusTask={focusTaskElement}
        onCancelTask={(t) => void cancelTask(t)}
        onClearFinished={clearFinishedTasks}
      />

      {/* Shimmer overlays for generating elements */}
      {generatingElements.length > 0 &&
        createPortal(
          <>
            {generatingElements.map((el) => (
              <GeneratingOverlay key={el.id} {...el} />
            ))}
          </>,
          document.body,
        )}

      {/* Lightbox for inspecting selected canvas media & recipe */}
      <MediaLightboxDialog
        items={inspectItem ? [inspectItem] : []}
        activeIndex={inspectItem ? 0 : null}
        onClose={() => setInspectItem(null)}
        remixLabel="复用参数在画布重绘"
        onRemix={() => {
          if (selectionTarget?.kind === "image") {
            handleRecallImageParams(selectionTarget);
          } else if (selectionTarget?.kind === "video") {
            handleRecallVideoParams(selectionTarget);
          }
        }}
        onImageToVideo={
          selectionTarget?.kind === "image"
            ? () => handleImageToVideo(selectionTarget)
            : undefined
        }
      />

      {/* Storyboard Sequential Preview Modal */}
      <StoryboardPreviewModal
        clips={storyboardClips}
        open={storyboardOpen}
        onClose={() => setStoryboardOpen(false)}
      />
    </>
  );
}
