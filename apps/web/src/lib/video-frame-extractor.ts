import { getServerBaseUrl } from "@/lib/env";

export type ExtractedFrame = {
  dataUrl: string;
  width: number;
  height: number;
};

/**
 * Capture the current visible frame from an already-loaded HTMLVideoElement.
 */
export function captureFrameFromVideoElement(
  video: HTMLVideoElement,
): ExtractedFrame | null {
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;
  if (!width || !height) return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  try {
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/png");
    return { dataUrl, width, height };
  } catch {
    return null;
  }
}

async function loadAndSeekFrame(
  src: string,
  target: "last" | number,
): Promise<ExtractedFrame> {
  return new Promise<ExtractedFrame>((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    let settled = false;
    const cleanup = () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    };

    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(reason));
    };

    const timeout = setTimeout(() => fail("Video frame extraction timed out"), 15_000);

    video.onerror = () => {
      clearTimeout(timeout);
      fail("Failed to load video for frame extraction");
    };

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const seekTime =
        target === "last"
          ? Math.max(0, duration - 0.08)
          : Math.min(Math.max(0, target), Math.max(0, duration - 0.05));
      try {
        video.currentTime = seekTime;
      } catch {
        clearTimeout(timeout);
        fail("Failed to seek video");
      }
    };

    video.onseeked = () => {
      clearTimeout(timeout);
      if (settled) return;
      const frame = captureFrameFromVideoElement(video);
      settled = true;
      cleanup();
      if (!frame) {
        reject(new Error("Canvas frame capture blocked by CORS"));
      } else {
        resolve(frame);
      }
    };

    video.src = src;
  });
}

/**
 * Extract a frame (defaults to the last frame for seamless video continuation)
 * from a video URL. Falls back through the server proxy when direct CORS capture fails.
 */
export async function extractVideoFrame(
  videoUrl: string,
  target: "last" | number = "last",
): Promise<ExtractedFrame> {
  try {
    return await loadAndSeekFrame(videoUrl, target);
  } catch {
    const proxyUrl = `${getServerBaseUrl()}/api/proxy-image?url=${encodeURIComponent(videoUrl)}`;
    return await loadAndSeekFrame(proxyUrl, target);
  }
}
