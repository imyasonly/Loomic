// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HomeDiscoveryGallery } from "@/components/home-discovery-gallery";
import { homeDiscoverySeedCategories } from "@/lib/home-discovery-seeds";

describe("HomeDiscoveryGallery", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows all discovery cards by default", () => {
    render(
      <HomeDiscoveryGallery
        categories={homeDiscoverySeedCategories}
        onCaseSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("灵感发现")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "The ART & Cultural Arts Center" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Vintage Car Poster" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cat Tarot Cards" }),
    ).toBeInTheDocument();
  });

  it("filters cards by category tab, media type, and search query", async () => {
    render(
      <HomeDiscoveryGallery
        categories={homeDiscoverySeedCategories}
        onCaseSelect={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "品牌设计" }));
    expect(
      screen.getByRole("button", { name: "The ART & Cultural Arts Center" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Vintage Car Poster" }),
    ).not.toBeInTheDocument();

    // Switch back to all and filter by video media type
    await userEvent.click(screen.getByRole("button", { name: /^全部 \(/ }));
    await userEvent.click(screen.getByRole("button", { name: "视频" }));
    expect(
      screen.getByRole("button", { name: "Mixtapes Emotions !" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Vintage Car Poster" }),
    ).not.toBeInTheDocument();

    // Switch back to all and search by keyword
    await userEvent.click(screen.getByRole("button", { name: "全部" }));
    await userEvent.type(screen.getByLabelText("搜索灵感发现"), "Tarot");
    expect(
      screen.getByRole("button", { name: "Cat Tarot Cards" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Vintage Car Poster" }),
    ).not.toBeInTheDocument();
  });

  it("opens detail lightbox on card click and triggers remix & fill-prompt callbacks", async () => {
    const onCaseSelect = vi.fn();
    const onFillPrompt = vi.fn();

    render(
      <HomeDiscoveryGallery
        categories={homeDiscoverySeedCategories}
        onCaseSelect={onCaseSelect}
        onFillPrompt={onFillPrompt}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "The ART & Cultural Arts Center" }),
    );

    // Recipe details should be visible in lightbox
    expect(screen.getByText("生成配方")).toBeInTheDocument();
    expect(screen.getByText("Prompt 提示词")).toBeInTheDocument();
    expect(
      screen.getAllByText(/请基于 ART & Cultural Arts Center 这个灵感方向/)
        .length,
    ).toBeGreaterThanOrEqual(2);

    // Click primary remix CTA
    await userEvent.click(
      screen.getByRole("button", { name: /做同款 · 新建项目/ }),
    );

    expect(onCaseSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "ji5ey5l",
        title: "The ART & Cultural Arts Center",
        authorName: "Studio Arken",
        categoryKey: "branding-design",
        categoryLabel: "品牌设计",
        likeCount: 7,
        viewCount: 549,
      }),
    );

    // Reopen and test fill-prompt CTA
    await userEvent.click(
      screen.getByRole("button", { name: "The ART & Cultural Arts Center" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: /填入首页微调/ }),
    );

    expect(onFillPrompt).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "ji5ey5l",
        prompt: expect.stringContaining("ART & Cultural Arts Center"),
      }),
    );
  });
});
