import { describe, expect, it } from "vitest";

import {
  DAILY_CHECKIN_REWARDS,
  getVideoCreditCost,
  rollDailyCheckInReward,
} from "./credits.js";

describe("getVideoCreditCost", () => {
  it("preserves base-plus-duration pricing for existing models", () => {
    expect(getVideoCreditCost("kwaivgi/kling-v2.6", 5, "720p")).toBe(25);
    expect(getVideoCreditCost("kwaivgi/kling-v2.6", 8, "720p")).toBe(40);
    expect(
      getVideoCreditCost("google-vertex/veo-3.1-generate-001", 6, "1080p"),
    ).toBe(190);
  });

  it.each([
    [4, "720p", 41],
    [5, "720p", 51],
    [15, "720p", 153],
    [4, "1080p", 68],
    [5, "1080p", 85],
    [15, "1080p", 255],
  ] as const)(
    "charges Metaso H3 points for %ss at %s and rounds up to %s credits",
    (duration, resolution, expected) => {
      expect(
        getVideoCreditCost("metaso/minimax-h3", duration, resolution),
      ).toBe(expected);
    },
  );

  it("rejects unpriced Metaso resolutions", () => {
    expect(() => getVideoCreditCost("metaso/minimax-h3", 5, "4k")).toThrow(
      "No credit rate configured",
    );
  });

  it("rejects invalid duration values", () => {
    expect(() => getVideoCreditCost("metaso/minimax-h3", 0)).toThrow(
      "positive integer",
    );
    expect(() => getVideoCreditCost("metaso/minimax-h3", 4.5)).toThrow(
      "positive integer",
    );
  });

  it("retains the default fallback for unknown models", () => {
    expect(getVideoCreditCost("unknown/model", 5, "720p")).toBe(80);
  });
});

describe("rollDailyCheckInReward", () => {
  it("keeps rewards within 1–10 credits and makes 10 rare", () => {
    expect(DAILY_CHECKIN_REWARDS.map((reward) => reward.credits)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    const totalWeight = DAILY_CHECKIN_REWARDS.reduce(
      (sum, reward) => sum + reward.weight,
      0,
    );
    expect(totalWeight).toBe(1000);
    const tenReward = DAILY_CHECKIN_REWARDS.find(
      (reward) => reward.credits === 10,
    );
    expect((tenReward?.weight ?? 0) / totalWeight).toBeLessThanOrEqual(0.02);
  });

  it("maps boundary rolls to the expected reward", () => {
    expect(rollDailyCheckInReward(() => 0)).toBe(1);
    expect(rollDailyCheckInReward(() => 0.9849)).toBe(9);
    expect(rollDailyCheckInReward(() => 0.985)).toBe(10);
    expect(rollDailyCheckInReward(() => 0.999999)).toBe(10);
  });
});
