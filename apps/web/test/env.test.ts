import { describe, expect, it } from "vitest";
import { loadWebEnv } from "../src/lib/env";

describe("loadWebEnv", () => {
  it("returns default server base url when not configured", () => {
    const env = loadWebEnv({ serverBaseUrl: "https://studio.riffwave.top" });
    expect(env.serverBaseUrl).toBe("https://studio.riffwave.top");
  });
});
