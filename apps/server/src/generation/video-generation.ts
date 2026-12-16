import type { GeneratedVideo, VideoGenerateParams } from "./types.js";
import { getActiveDynamicModelsService } from "../features/admin/dynamic-models-service.js";
import { C2PVideoProvider } from "./providers/c2p-gateway.js";
import { GoogleVideoProvider } from "./providers/google-video.js";
import { MetasoVideoProvider } from "./providers/metaso-video.js";
import { ReplicateVideoProvider } from "./providers/replicate-video.js";
import { getVideoProvider } from "./providers/registry.js";

/**
 * Generates a video, honouring per-model dynamic routing overrides from
 * `model_catalog.config` (Change2Pro unified /v1/videos, Grok /v1/videos/generations,
 * Google Gemini with custom baseUrl, Metaso, Replicate) before falling back to
 * the globally registered provider.
 */
export async function generateVideo(
  providerName: string,
  params: VideoGenerateParams,
): Promise<GeneratedVideo> {
  const dynService = getActiveDynamicModelsService();
  const route = dynService ? await dynService.resolveModelRoute(params.model) : null;

  if (route && (route.apiKey || route.baseUrl || route.upstreamModel || route.apiProtocol)) {
    const effectiveModel = route.upstreamModel || params.model;
    const effectiveParams: VideoGenerateParams = {
      ...params,
      model: effectiveModel,
    };
    const protocol = (route.apiProtocol || route.provider || providerName).toLowerCase();

    if (
      (protocol === "c2p-videos" ||
        protocol === "grok-videos" ||
        protocol === "openai" ||
        protocol === "custom") &&
      (route.apiKey || process.env.OPENAI_API_KEY)
    ) {
      const apiKey = route.apiKey || process.env.OPENAI_API_KEY!;
      const baseUrl = route.baseUrl || process.env.OPENAI_BASE_URL;
      const mode: "c2p-videos" | "grok-videos" =
        protocol === "grok-videos" || effectiveModel.startsWith("grok-")
          ? "grok-videos"
          : "c2p-videos";
      console.log(
        `[video-gen] Dynamic route -> ${mode} model=${effectiveModel} baseUrl=${baseUrl ?? "official"}`,
      );
      return new C2PVideoProvider(apiKey, baseUrl, mode).generate(effectiveParams);
    }

    if ((protocol === "google" || protocol === "google-genai") && (route.apiKey || process.env.GOOGLE_API_KEY)) {
      const apiKey = route.apiKey || process.env.GOOGLE_API_KEY!;
      const baseUrl = route.baseUrl || process.env.GOOGLE_API_BASE;
      console.log(
        `[video-gen] Dynamic route -> google-genai model=${effectiveModel} baseUrl=${baseUrl ?? "official"}`,
      );
      return new GoogleVideoProvider(apiKey, baseUrl).generate(effectiveParams);
    }

    if (protocol === "metaso" && (route.apiKey || process.env.METASO_API_KEY)) {
      const apiKey = route.apiKey || process.env.METASO_API_KEY!;
      const baseUrl = route.baseUrl || process.env.METASO_API_BASE;
      return new MetasoVideoProvider(apiKey, baseUrl).generate(effectiveParams);
    }

    if (protocol === "replicate" && (route.apiKey || process.env.REPLICATE_API_TOKEN)) {
      const apiKey = route.apiKey || process.env.REPLICATE_API_TOKEN!;
      return new ReplicateVideoProvider(apiKey).generate(effectiveParams);
    }
  }

  const provider = getVideoProvider(providerName);
  return provider.generate(params);
}
