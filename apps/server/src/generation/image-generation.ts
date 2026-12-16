import type { GeneratedImage, ImageGenerateParams } from "./types.js";
import { getActiveDynamicModelsService } from "../features/admin/dynamic-models-service.js";
import { C2PImageProvider } from "./providers/c2p-gateway.js";
import { GoogleImageProvider } from "./providers/google-image.js";
import { ReplicateImageProvider } from "./providers/replicate-image.js";
import { VolcesImageProvider } from "./providers/volces-image.js";
import { getImageProvider } from "./providers/registry.js";

/**
 * Generates an image, honouring per-model dynamic routing overrides from
 * `model_catalog.config` (custom relay baseUrl, bound credentialId,
 * upstreamModel rename, or apiProtocol override) before falling back to
 * the globally registered provider.
 */
export async function generateImage(
  providerName: string,
  params: ImageGenerateParams,
): Promise<GeneratedImage> {
  const dynService = getActiveDynamicModelsService();
  const route = dynService ? await dynService.resolveModelRoute(params.model) : null;

  if (route && (route.apiKey || route.baseUrl || route.upstreamModel || route.apiProtocol)) {
    const effectiveModel = route.upstreamModel || params.model;
    const effectiveParams: ImageGenerateParams = {
      ...params,
      model: effectiveModel,
    };
    const protocol = (route.apiProtocol || route.provider || providerName).toLowerCase();

    if (
      (protocol === "openai" ||
        protocol === "openai-images" ||
        protocol === "c2p-images" ||
        protocol === "custom") &&
      (route.apiKey || process.env.OPENAI_API_KEY)
    ) {
      const apiKey = route.apiKey || process.env.OPENAI_API_KEY!;
      const baseUrl = route.baseUrl || process.env.OPENAI_BASE_URL;
      console.log(
        `[image-gen] Dynamic route -> c2p/openai-images model=${effectiveModel} baseUrl=${baseUrl ?? "official"}`,
      );
      return new C2PImageProvider(apiKey, baseUrl).generate(effectiveParams);
    }

    if ((protocol === "google" || protocol === "google-genai") && (route.apiKey || process.env.GOOGLE_API_KEY)) {
      const apiKey = route.apiKey || process.env.GOOGLE_API_KEY!;
      const baseUrl = route.baseUrl || process.env.GOOGLE_API_BASE;
      console.log(
        `[image-gen] Dynamic route -> google-genai model=${effectiveModel} baseUrl=${baseUrl ?? "official"}`,
      );
      return new GoogleImageProvider(apiKey, baseUrl).generate(effectiveParams);
    }

    if (protocol === "volces" && (route.apiKey || process.env.VOLCES_API_KEY)) {
      const apiKey = route.apiKey || process.env.VOLCES_API_KEY!;
      const baseUrl = route.baseUrl || process.env.VOLCES_BASE_URL;
      console.log(
        `[image-gen] Dynamic route -> volces model=${effectiveModel} baseUrl=${baseUrl ?? "official"}`,
      );
      return new VolcesImageProvider(apiKey, baseUrl).generate(effectiveParams);
    }

    if (protocol === "replicate" && (route.apiKey || process.env.REPLICATE_API_TOKEN)) {
      const apiKey = route.apiKey || process.env.REPLICATE_API_TOKEN!;
      console.log(`[image-gen] Dynamic route -> replicate model=${effectiveModel}`);
      return new ReplicateImageProvider(apiKey).generate(effectiveParams);
    }
  }

  const provider = getImageProvider(providerName);
  return provider.generate(params);
}
