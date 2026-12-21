import type {
  GeneratedImage,
  GeneratedVideo,
  ImageGenerateParams,
  VideoGenerateParams,
} from "../types.js";
import { aspectRatioToDimensions, fetchAsBase64, GenerationError } from "../utils.js";

const QUALITY_TO_RESOLUTION: Record<string, "1K" | "2K" | "4K"> = {
  standard: "1K",
  hd: "2K",
  ultra: "4K",
};

export function normalizeV1BaseUrl(rawBaseUrl?: string): string {
  const clean = (rawBaseUrl || "https://gateway.change2pro.com")
    .trim()
    .replace(/\/+$/, "");
  if (clean.endsWith("/v1")) return clean;
  return `${clean}/v1`;
}

/**
 * OpenAI-compatible & Change2Pro Gateway Image Provider.
 *
 * Supports:
 * - POST /v1/images/generations (JSON body with `model`, `prompt`, `n`, `resolution`, `aspect_ratio`)
 * - POST /v1/images/edits (multipart/form-data with `model`, `prompt`, `image[]` for reference-image editing)
 * - Handles both `data[0].url` and `data[0].b64_json` responses.
 */
export class C2PImageProvider {
  private readonly apiKey: string;
  private readonly v1Base: string;

  constructor(apiKey: string, baseUrl?: string) {
    this.apiKey = apiKey;
    this.v1Base = normalizeV1BaseUrl(baseUrl);
  }

  async generate(params: ImageGenerateParams): Promise<GeneratedImage> {
    const model = params.model.replace(/^(openai\/|openai:|google-official\/|google:)/, "");
    const aspectRatio = params.aspectRatio ?? "1:1";
    const resolution = QUALITY_TO_RESOLUTION[params.quality ?? "hd"] ?? "2K";

    let response: Response;
    if (params.inputImages && params.inputImages.length > 0) {
      // Image editing / reference image flow via multipart POST /v1/images/edits
      const form = new FormData();
      form.append("model", model);
      form.append("prompt", params.prompt);
      form.append("n", "1");
      form.append("resolution", resolution);
      form.append("aspect_ratio", aspectRatio);

      const fetched = await Promise.all(
        params.inputImages.map((url) => fetchAsBase64("c2p-images", url)),
      );
      fetched.forEach((img, idx) => {
        const bytes = Buffer.from(img.data, "base64");
        const ext = img.mimeType.includes("jpeg")
          ? "jpg"
          : img.mimeType.includes("webp")
            ? "webp"
            : "png";
        const blob = new Blob([bytes], { type: img.mimeType });
        form.append("image[]", blob, `reference-${idx + 1}.${ext}`);
      });

      response = await fetch(`${this.v1Base}/images/edits`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: AbortSignal.timeout(300_000),
      });
    } else {
      // Text-to-image flow via JSON POST /v1/images/generations
      response = await fetch(`${this.v1Base}/images/generations`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt: params.prompt,
          n: 1,
          resolution,
          aspect_ratio: aspectRatio,
        }),
        signal: AbortSignal.timeout(300_000),
      });
    }

    if (!response.ok) {
      const errText = (await response.text().catch(() => "")).slice(0, 400);
      throw new GenerationError(
        "c2p-images",
        "api_error",
        `Gateway image API error (HTTP ${response.status}): ${errText}`,
      );
    }

    const json = (await response.json()) as {
      data?: Array<{ url?: string; b64_json?: string }>;
    };
    const first = json.data?.[0];
    if (!first || (!first.url && !first.b64_json)) {
      throw new GenerationError(
        "c2p-images",
        "no_output",
        "Gateway image API returned no url or b64_json",
      );
    }

    const url = first.url ?? `data:image/png;base64,${first.b64_json}`;
    const { width, height } = aspectRatioToDimensions(aspectRatio);
    return {
      url,
      mimeType: "image/png",
      width,
      height,
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolutionToDims(resolution: string, aspectRatio: string) {
  const baseH =
    resolution === "480p" ? 480 : resolution === "1080p" ? 1080 : resolution === "2k" ? 1440 : 720;
  const [wStr, hStr] = aspectRatio.split(":");
  const w = Number(wStr);
  const h = Number(hStr);
  if (!w || !h) return { width: Math.round((baseH * 16) / 9), height: baseH };
  const ratio = w / h;
  return ratio >= 1
    ? { width: Math.round(baseH * ratio), height: baseH }
    : { width: baseH, height: Math.round(baseH / ratio) };
}

/**
 * Change2Pro Gateway Video Provider.
 *
 * Supports both Change2Pro video protocols:
 * - `c2p-videos` (Seedance / MiniMax): POST /v1/videos -> GET /v1/videos/{id}
 * - `grok-videos` (Grok): POST /v1/videos/generations -> GET /v1/videos/generations/{id}
 */
export class C2PVideoProvider {
  private readonly apiKey: string;
  private readonly v1Base: string;
  private readonly mode: "c2p-videos" | "grok-videos";

  constructor(
    apiKey: string,
    baseUrl?: string,
    mode: "c2p-videos" | "grok-videos" = "c2p-videos",
  ) {
    this.apiKey = apiKey;
    this.v1Base = normalizeV1BaseUrl(baseUrl);
    this.mode = mode;
  }

  async generate(params: VideoGenerateParams): Promise<GeneratedVideo> {
    const model = params.model.replace(/^(openai\/|openai:|google-official\/|google:)/, "");
    const duration = params.duration ?? 5;
    const resolution = params.resolution ?? "720p";
    const aspectRatio = params.aspectRatio ?? "16:9";

    const isGrok = this.mode === "grok-videos" || model.startsWith("grok-");
    const taskPath = isGrok ? "/videos/generations" : "/videos";

    let body: Record<string, unknown>;
    if (isGrok) {
      body = {
        model,
        prompt: params.prompt,
        duration,
        resolution,
        aspect_ratio: aspectRatio,
        ...(params.inputImages?.[0] ? { image_url: params.inputImages[0] } : {}),
      };
    } else {
      const content: Array<Record<string, unknown>> = [
        { type: "text", text: params.prompt },
      ];
      if (params.inputImages?.length) {
        for (const imgUrl of params.inputImages) {
          content.push({
            type: "image_url",
            role: "reference_image",
            image_url: { url: imgUrl },
          });
        }
      }
      body = {
        model,
        content,
        duration,
        resolution,
        ratio: aspectRatio,
        ...(params.enableAudio != null ? { generate_audio: params.enableAudio } : {}),
      };
    }

    // Step 1: Submit task (never auto-retry creation to avoid duplicate billing)
    const createRes = await fetch(`${this.v1Base}${taskPath}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });

    if (!createRes.ok) {
      const errText = (await createRes.text().catch(() => "")).slice(0, 400);
      const errCode =
        createRes.status === 400 || createRes.status === 422
          ? "invalid_input"
          : "api_error";
      throw new GenerationError(
        this.mode,
        errCode,
        `Gateway video create error (HTTP ${createRes.status}): ${errText}`,
      );
    }

    const created = (await createRes.json()) as { id?: string };
    const taskId = created.id;
    if (!taskId) {
      throw new GenerationError(
        this.mode,
        "no_output",
        "Gateway video create response missing task id",
      );
    }

    // Step 2: Poll until terminal state (up to 10 minutes)
    const deadline = Date.now() + 600_000;
    const pollUrl = `${this.v1Base}${taskPath}/${encodeURIComponent(taskId)}`;

    while (Date.now() < deadline) {
      await sleep(5_000);
      let pollRes: Response;
      try {
        pollRes = await fetch(pollUrl, {
          method: "GET",
          headers: { Authorization: `Bearer ${this.apiKey}` },
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        continue;
      }

      if ([429, 500, 502, 503, 504].includes(pollRes.status)) {
        const retryAfter = Number.parseInt(pollRes.headers.get("retry-after") ?? "5", 10);
        await sleep(Math.max(5, Number.isFinite(retryAfter) ? retryAfter : 5) * 1000);
        continue;
      }

      if (!pollRes.ok) {
        const errText = (await pollRes.text().catch(() => "")).slice(0, 300);
        throw new GenerationError(
          this.mode,
          "api_error",
          `Gateway video poll error (HTTP ${pollRes.status}): ${errText}`,
        );
      }

      const task = (await pollRes.json()) as {
        status?: string;
        duration_seconds?: number;
        video?: { url?: string };
        content?: { video_url?: string };
        error?: { message?: string } | string;
      };

      const status = String(task.status ?? "").toLowerCase();
      if (["completed", "done", "succeeded"].includes(status)) {
        const directUrl = task.video?.url ?? task.content?.video_url;
        const { width, height } = resolutionToDims(resolution, aspectRatio);
        const actualDuration =
          typeof task.duration_seconds === "number" ? task.duration_seconds : duration;

        if (directUrl) {
          return {
            url: directUrl,
            mimeType: "video/mp4",
            width,
            height,
            durationSeconds: actualDuration,
          };
        }

        // Fallback: download authenticated content endpoint into a data URI
        const dlRes = await fetch(`${pollUrl}/content`, {
          headers: { Authorization: `Bearer ${this.apiKey}` },
          signal: AbortSignal.timeout(120_000),
        });
        if (!dlRes.ok) {
          throw new GenerationError(
            this.mode,
            "api_error",
            `Gateway video download failed (HTTP ${dlRes.status})`,
          );
        }
        const buf = Buffer.from(await dlRes.arrayBuffer());
        return {
          url: `data:video/mp4;base64,${buf.toString("base64")}`,
          mimeType: "video/mp4",
          width,
          height,
          durationSeconds: actualDuration,
        };
      }

      if (["failed", "expired", "canceled", "cancelled"].includes(status)) {
        const errMsg =
          typeof task.error === "string"
            ? task.error
            : task.error?.message ?? `Video task ended with status: ${status}`;
        throw new GenerationError(this.mode, "api_error", errMsg);
      }
    }

    throw new GenerationError(
      this.mode,
      "timeout",
      `Gateway video task ${taskId} timed out after 10 minutes`,
    );
  }
}
