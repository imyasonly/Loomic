import type { ModelCatalogItem } from "@loomic/shared";
import { describe, expect, it } from "vitest";

import { createSettingsService } from "./settings-service.js";

function makeUserClient(savedDefaultModel: string | null) {
  return () =>
    ({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: savedDefaultModel ? { default_model: savedDefaultModel } : null,
              error: null,
            }),
          }),
        }),
      }),
    }) as any;
}

function makeCatalogItem(
  id: string,
  overrides: Partial<ModelCatalogItem> = {},
): ModelCatalogItem {
  return {
    id,
    capability: "llm",
    provider: "custom",
    displayName: id,
    description: "",
    creditCost: 0,
    minPlan: "free",
    isEnabled: true,
    isFeatured: false,
    sortOrder: 10,
    config: {},
    ...overrides,
  };
}

const dummyUser = {
  id: "user-1",
  accessToken: "tok",
  email: "test@example.com",
} as any;

describe("createSettingsService", () => {
  it("falls back to the single enabled admin catalog LLM when workspace has no saved setting", async () => {
    const service = createSettingsService({
      createUserClient: makeUserClient(null),
      defaultModel: "gpt-4.1",
      dynamicModelsService: {
        getEnabledCatalog: async () => [makeCatalogItem("glm-5.3-flash")],
      },
    });

    const settings = await service.getWorkspaceSettings(dummyUser, "ws-1");
    expect(settings.defaultModel).toBe("glm-5.3-flash");
  });

  it("falls back to featured/first enabled LLM when saved workspace model is disabled", async () => {
    const service = createSettingsService({
      createUserClient: makeUserClient("deepseek:deepseek-chat"),
      defaultModel: "gpt-4.1",
      dynamicModelsService: {
        getEnabledCatalog: async () => [
          makeCatalogItem("custom-a", { isFeatured: false }),
          makeCatalogItem("glm-5.3-flash", { isFeatured: true }),
        ],
      },
    });

    const settings = await service.getWorkspaceSettings(dummyUser, "ws-1");
    expect(settings.defaultModel).toBe("glm-5.3-flash");
  });

  it("keeps saved workspace default model when it is still enabled in catalog", async () => {
    const service = createSettingsService({
      createUserClient: makeUserClient("custom-a"),
      defaultModel: "gpt-4.1",
      dynamicModelsService: {
        getEnabledCatalog: async () => [
          makeCatalogItem("custom-a", { isFeatured: false }),
          makeCatalogItem("glm-5.3-flash", { isFeatured: true }),
        ],
      },
    });

    const settings = await service.getWorkspaceSettings(dummyUser, "ws-1");
    expect(settings.defaultModel).toBe("custom-a");
  });

  it("falls back to defaultModel when catalog is empty", async () => {
    const service = createSettingsService({
      createUserClient: makeUserClient(null),
      defaultModel: "openai:gpt-4o",
      dynamicModelsService: {
        getEnabledCatalog: async () => [],
      },
    });

    const settings = await service.getWorkspaceSettings(dummyUser, "ws-1");
    expect(settings.defaultModel).toBe("openai:gpt-4o");
  });
});
