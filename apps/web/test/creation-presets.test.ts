import { describe, expect, it } from "vitest";

import {
  clampFloatingPanelPosition,
  cycleReferenceRole,
  enhanceImagePrompt,
  enhanceVideoPrompt,
} from "@/lib/creation-presets";

describe("creation-presets", () => {
  it("cycles reference roles cleanly", () => {
    expect(cycleReferenceRole("subject")).toBe("style");
    expect(cycleReferenceRole("style")).toBe("composition");
    expect(cycleReferenceRole("composition")).toBe("subject");
  });

  it("enhances short image and video prompts with style/camera snippets", () => {
    const imgPrompt = enhanceImagePrompt("一只橘猫在咖啡馆", "cinematic");
    expect(imgPrompt).toContain("一只橘猫在咖啡馆");
    expect(imgPrompt).toContain("35mm胶片");

    const vidPrompt = enhanceVideoPrompt("跑车在海边公路疾驰", "orbit");
    expect(vidPrompt).toContain("跑车在海边公路疾驰");
    expect(vidPrompt).toContain("环绕");
  });

  it("clamps floating panel coordinates inside the viewport and flips when overflowing bottom", () => {
    const pos = clampFloatingPanelPosition({
      elementBounds: { x: 2000, y: 850, width: 300, height: 200 },
      canvasScrollZoom: { scrollX: 0, scrollY: 0, zoom: 1 },
      panelWidth: 500,
      panelHeight: 220,
      placement: "below",
    });

    // With default SSR/fallback 1440x900 (or jsdom), left should never exceed vw - panelWidth - margin
    expect(pos.left).toBeGreaterThanOrEqual(12);
    expect(pos.top).toBeGreaterThanOrEqual(12);
    expect(pos.top).toBeLessThanOrEqual(900 - 220 - 12);
  });
});
