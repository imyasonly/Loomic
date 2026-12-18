"use client";

import { Camera, Download, Loader2, Play, Scissors, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { clampFloatingPanelPosition } from "@/lib/creation-presets";
import {
  captureFrameFromVideoElement,
  extractVideoFrame,
  type ExtractedFrame,
} from "@/lib/video-frame-extractor";

type VideoPlayerPanelProps = {
  elementId: string;
  elementBounds: { x: number; y: number; width: number; height: number };
  videoUrl: string;
  mimeType: string;
  durationSeconds?: number;
  title?: string;
  canvasScrollZoom: { scrollX: number; scrollY: number; zoom: number };
  onCaptureFrameToCanvas?: (frame: ExtractedFrame) => void;
  onExtendFromLastFrame?: () => void;
  onClose: () => void;
};

export function VideoPlayerPanel({
  elementBounds,
  videoUrl,
  mimeType,
  durationSeconds,
  title,
  canvasScrollZoom,
  onCaptureFrameToCanvas,
  onExtendFromLastFrame,
  onClose,
}: VideoPlayerPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [capturing, setCapturing] = useState(false);

  const { left: screenX, top: screenY } = useMemo(
    () =>
      clampFloatingPanelPosition({
        elementBounds,
        canvasScrollZoom,
        panelWidth: 480,
        panelHeight: 380,
        placement: "below",
        gap: 12,
      }),
    [elementBounds, canvasScrollZoom],
  );

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleCaptureCurrentFrame = useCallback(async () => {
    if (!onCaptureFrameToCanvas || capturing) return;
    setCapturing(true);
    try {
      const video = videoRef.current;
      let frame = video ? captureFrameFromVideoElement(video) : null;
      if (!frame) {
        const currentTime = video?.currentTime ?? 0;
        frame = await extractVideoFrame(videoUrl, currentTime);
      }
      onCaptureFrameToCanvas(frame);
    } catch (err) {
      console.warn("[video-player] Failed to capture frame:", err);
    } finally {
      setCapturing(false);
    }
  }, [onCaptureFrameToCanvas, capturing, videoUrl]);

  return createPortal(
    <div
      ref={panelRef}
      style={{ left: screenX, top: screenY }}
      className="fixed z-[100] w-[min(94vw,480px)] overflow-hidden rounded-2xl border border-border bg-card/95 shadow-float backdrop-blur-lg"
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 px-4 py-2.5">
        <div className="flex items-center gap-2 truncate text-sm font-medium text-foreground">
          <Play className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{title || "Video"}</span>
          {durationSeconds != null && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {durationSeconds}s
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭播放器"
          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Video Player */}
      <div className="bg-black">
        <video
          ref={videoRef}
          src={videoUrl}
          crossOrigin="anonymous"
          controls
          autoPlay
          playsInline
          className="max-h-[320px] w-full object-contain"
          style={{ display: "block" }}
        >
          <source src={videoUrl} type={mimeType} />
        </video>
      </div>

      {/* Footer with Frame Capture, Continue Shooting & Download */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 px-3 py-2">
        <div className="flex items-center gap-1">
          {onCaptureFrameToCanvas && (
            <button
              type="button"
              disabled={capturing}
              onClick={() => void handleCaptureCurrentFrame()}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              {capturing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              截取当前帧
            </button>
          )}
          {onExtendFromLastFrame && (
            <button
              type="button"
              onClick={onExtendFromLastFrame}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              尾帧续拍
            </button>
          )}
        </div>

        <a
          href={videoUrl}
          download={`${title || "video"}.mp4`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          下载
        </a>
      </div>
    </div>,
    document.body,
  );
}
