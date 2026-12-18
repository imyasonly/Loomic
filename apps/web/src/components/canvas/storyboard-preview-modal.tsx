"use client";

import {
  ArrowLeft,
  ArrowRight,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { getServerBaseUrl } from "@/lib/env";
import { cn } from "@/lib/utils";

export type StoryboardClip = {
  id: string;
  url: string;
  title: string;
  durationSeconds?: number | undefined;
  prompt?: string | undefined;
};

type StoryboardPreviewModalProps = {
  clips: StoryboardClip[];
  open: boolean;
  onClose: () => void;
};

export function StoryboardPreviewModal({
  clips: initialClips,
  open,
  onClose,
}: StoryboardPreviewModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const titleId = useId();
  const [clips, setClips] = useState<StoryboardClip[]>(initialClips);
  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState("");
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setClips(initialClips);
    setActiveIdx(0);
    setPlaying(true);
  }, [initialClips, open]);

  const closeDialog = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog?.removeAttribute("open");
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
    } else if (dialog.open || dialog.hasAttribute("open")) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);

    const supportsClosedBy =
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype;
    if (supportsClosedBy) {
      return () => dialog.removeEventListener("close", handleClose);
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
    let downOutside = false;
    const onDown = (e: PointerEvent) => {
      downOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (downOutside && isOutside(e)) closeDialog();
      downOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [open, onClose]);

  const currentClip = clips[activeIdx] ?? null;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !open) return;
    if (playing) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [activeIdx, playing, open]);

  const handleEnded = useCallback(() => {
    if (activeIdx < clips.length - 1) {
      setActiveIdx((i) => i + 1);
    } else {
      setPlaying(false);
    }
  }, [activeIdx, clips.length]);

  const moveClip = useCallback((index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= clips.length) return;
    setClips((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
    setActiveIdx(target);
  }, [clips.length]);

  const handleExportCombined = useCallback(async () => {
    if (exporting || clips.length === 0) return;
    if (typeof MediaRecorder === "undefined") {
      setExportError("当前浏览器不支持 MediaRecorder 合片导出");
      return;
    }

    setExporting(true);
    setExportError(null);
    setPlaying(false);
    videoRef.current?.pause();

    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D context unavailable");

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "";

      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start(250);

      for (let i = 0; i < clips.length; i++) {
        const clip = clips[i]!;
        setExportProgress(`导出镜头 ${i + 1}/${clips.length}...`);

        const loadClip = async (src: string) =>
          new Promise<void>((resolve, reject) => {
            const v = document.createElement("video");
            v.crossOrigin = "anonymous";
            v.muted = true;
            v.playsInline = true;
            v.preload = "auto";
            let rafId = 0;

            const cleanup = () => {
              cancelAnimationFrame(rafId);
              v.pause();
              v.removeAttribute("src");
              v.load();
            };

            const drawLoop = () => {
              if (v.ended || v.paused) return;
              try {
                ctx.fillStyle = "#000000";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                const vw = v.videoWidth || canvas.width;
                const vh = v.videoHeight || canvas.height;
                const scale = Math.min(canvas.width / vw, canvas.height / vh);
                const dw = vw * scale;
                const dh = vh * scale;
                ctx.drawImage(
                  v,
                  (canvas.width - dw) / 2,
                  (canvas.height - dh) / 2,
                  dw,
                  dh,
                );
              } catch (err) {
                cleanup();
                reject(err);
                return;
              }
              rafId = requestAnimationFrame(drawLoop);
            };

            v.onerror = () => {
              cleanup();
              reject(new Error(`无法加载镜头 ${i + 1}`));
            };
            v.onended = () => {
              cleanup();
              resolve();
            };
            v.oncanplay = () => {
              v.play()
                .then(() => {
                  rafId = requestAnimationFrame(drawLoop);
                })
                .catch((err) => {
                  cleanup();
                  reject(err);
                });
            };
            v.src = src;
          });

        try {
          await loadClip(clip.url);
        } catch {
          const proxied = `${getServerBaseUrl()}/api/proxy-image?url=${encodeURIComponent(clip.url)}`;
          await loadClip(proxied);
        }
      }

      recorder.stop();
      await stopped;

      const blob = new Blob(chunks, { type: mimeType || "video/webm" });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `storyboard-${clips.length}shots-${Date.now()}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
      setExportProgress("");
    } catch (err) {
      console.warn("[storyboard] export failed:", err);
      setExportError("合片导出失败（部分视频源可能受跨域限制）");
      setExportProgress("");
    } finally {
      setExporting(false);
    }
  }, [clips, exporting]);

  const totalDuration = clips.reduce(
    (sum, c) => sum + (c.durationSeconds ?? 5),
    0,
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className="loomic-lightbox m-auto max-h-[92vh] w-[min(95vw,980px)] overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl open:flex open:flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <Film className="h-4 w-4 text-foreground" aria-hidden="true" />
          <h1 id={titleId} className="text-sm font-semibold text-foreground">
            分镜串播预览
          </h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs tabular-nums text-muted-foreground">
            {clips.length} 段镜头 · 约 {totalDuration}s
          </span>
        </div>

        <button
          type="button"
          onClick={closeDialog}
          aria-label="关闭分镜预览"
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Main video stage */}
      <div className="relative flex min-h-[340px] flex-1 flex-col items-center justify-center bg-zinc-950 p-4">
        {currentClip ? (
          <>
            <video
              ref={videoRef}
              key={`${currentClip.id}-${activeIdx}`}
              src={currentClip.url}
              width={1280}
              height={720}
              controls
              playsInline
              onEnded={handleEnded}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              className="max-h-[54vh] w-full max-w-[820px] rounded-xl bg-black object-contain shadow-2xl"
            />
            <div className="mt-3 flex items-center gap-3 text-xs text-white/85">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-medium">
                Shot {activeIdx + 1} / {clips.length}
              </span>
              <span className="max-w-[460px] truncate">{currentClip.title}</span>
            </div>
          </>
        ) : null}
      </div>

      {/* Playback controls + Reorderable Storyboard Strip */}
      <div className="space-y-3 border-t border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-xs font-medium text-background transition-opacity hover:opacity-90"
            >
              {playing ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  暂停
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  连续播放
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveIdx(0);
                setPlaying(true);
                if (videoRef.current) {
                  videoRef.current.currentTime = 0;
                  videoRef.current.play().catch(() => {});
                }
              }}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-background px-3 text-xs text-foreground transition-colors hover:bg-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              从头串播
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportCombined()}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{exportProgress || "合并导出中..."}</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>合并导出视频</span>
                </>
              )}
            </button>
          </div>

          <span className="text-[11px] text-muted-foreground">
            {exportError ? (
              <span className="text-destructive">{exportError}</span>
            ) : (
              "点击镜头卡片跳转，可用左右箭头微调镜头顺序"
            )}
          </span>
        </div>

        {/* Shot strip */}
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {clips.map((clip, idx) => {
            const active = idx === activeIdx;
            return (
              <div
                key={clip.id}
                className={cn(
                  "flex w-[168px] shrink-0 flex-col overflow-hidden rounded-xl border transition-all",
                  active
                    ? "border-foreground bg-muted/60 ring-1 ring-foreground/20"
                    : "border-border bg-background hover:border-foreground/30",
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setPlaying(true);
                  }}
                  className="relative aspect-video w-full overflow-hidden bg-black text-left"
                >
                  <video
                    src={clip.url}
                    width={168}
                    height={95}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                    #{idx + 1}
                  </span>
                  {clip.durationSeconds != null && (
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] tabular-nums text-white">
                      {clip.durationSeconds}s
                    </span>
                  )}
                </button>
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <span className="truncate text-[11px] font-medium text-foreground">
                    {clip.title}
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveClip(idx, -1)}
                      aria-label={`前移镜头 ${idx + 1}`}
                      className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === clips.length - 1}
                      onClick={() => moveClip(idx, 1)}
                      aria-label={`后移镜头 ${idx + 1}`}
                      className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
