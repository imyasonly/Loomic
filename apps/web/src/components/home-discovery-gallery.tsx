"use client";

import {
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";

import {
  MediaLightboxDialog,
  type LightboxMediaItem,
} from "@/components/gallery/media-lightbox-dialog";
import type {
  HomeDiscoveryCase,
  HomeDiscoveryCategory,
  HomeDiscoverySelection,
} from "@/lib/home-discovery-seeds";
import { cn } from "@/lib/utils";

type HomeDiscoveryGalleryProps = {
  categories: HomeDiscoveryCategory[];
  onCaseSelect: (selection: HomeDiscoverySelection) => void;
  /** Optional callback to populate HomePrompt without immediately creating a project */
  onFillPrompt?: (selection: HomeDiscoverySelection) => void;
};

type MediaFilter = "all" | "image" | "video";
type SortMode = "featured" | "views" | "likes";

type EnrichedCase = HomeDiscoveryCase & {
  categoryKey: string;
  categoryLabel: string;
  resolvedMediaType: "image" | "video";
  resolvedAspectClass: string;
};

const ASPECT_CLASS_MAP: Record<string, string> = {
  "4/5": "aspect-[4/5]",
  "3/4": "aspect-[3/4]",
  "1/1": "aspect-square",
  "16/9": "aspect-video",
  "9/16": "aspect-[9/16]",
};

const FALLBACK_ASPECTS = [
  "aspect-[4/5]",
  "aspect-[3/4]",
  "aspect-square",
  "aspect-video",
  "aspect-[4/5]",
] as const;

function formatMetric(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    notation: value >= 1000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

function DiscoveryCard({
  item,
  onOpenDetail,
  onQuickRemix,
}: {
  item: EnrichedCase;
  onOpenDetail: () => void;
  onQuickRemix: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hoverPlaying, setHoverPlaying] = useState(false);
  const isVideo = item.resolvedMediaType === "video";

  const handleMouseEnter = useCallback(() => {
    if (!item.videoUrl) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.play().then(() => setHoverPlaying(true)).catch(() => {});
  }, [item.videoUrl]);

  const handleMouseLeave = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
    setHoverPlaying(false);
  }, []);

  return (
    <article
      className="group relative mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Primary clickable preview area opens Detail / Remix Lightbox */}
      <button
        type="button"
        aria-label={item.title}
        onClick={onOpenDetail}
        className="block w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div
          className={cn(
            "relative w-full overflow-hidden bg-muted",
            item.resolvedAspectClass,
          )}
        >
          {item.videoUrl ? (
            <video
              ref={videoRef}
              src={item.videoUrl}
              poster={item.coverImageUrl}
              width={640}
              height={360}
              muted
              loop
              playsInline
              preload="none"
              {...({ loading: "lazy" } as Record<string, string>)}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <img
              src={item.coverImageUrl}
              alt={item.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          )}

          {/* Top badges: category + media type / duration */}
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              {item.categoryLabel}
            </span>
            {isVideo && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                {item.durationSeconds ? `${item.durationSeconds}s` : "视频"}
              </span>
            )}
          </div>

          {/* Center play indicator for video cards when not playing */}
          {isVideo && !hoverPlaying && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-transform duration-300 group-hover:scale-110">
                <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
              </span>
            </div>
          )}

          {/* Bottom gradient title + hover prompt preview */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3.5 pt-10">
            <p className="line-clamp-2 text-sm font-medium leading-snug text-white">
              {item.title}
            </p>
            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-white/75 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              {item.prompt}
            </p>
          </div>
        </div>
      </button>

      {/* Card footer: author, metrics, and one-click Remix */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <img
            src={item.authorAvatarUrl}
            alt=""
            className="h-5 w-5 shrink-0 rounded-full object-cover"
          />
          <span className="truncate text-xs text-foreground">
            {item.authorName}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-2 text-[11px] tabular-nums text-muted-foreground group-hover:hidden">
            <span className="inline-flex items-center gap-0.5">
              <Eye className="h-3 w-3" aria-hidden="true" />
              {formatMetric(item.viewCount)}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Heart className="h-3 w-3" aria-hidden="true" />
              {formatMetric(item.likeCount)}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickRemix();
            }}
            className="hidden items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-[11px] font-medium text-background transition-opacity hover:opacity-90 group-hover:inline-flex"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            做同款
          </button>
        </div>
      </div>
    </article>
  );
}

export function HomeDiscoveryGallery({
  categories,
  onCaseSelect,
  onFillPrompt,
}: HomeDiscoveryGalleryProps) {
  const [activeCategoryKey, setActiveCategoryKey] = useState<string>("all");
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("featured");
  const [searchQuery, setSearchQuery] = useState("");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const allCases = useMemo<EnrichedCase[]>(() => {
    let idx = 0;
    return categories.flatMap((category) =>
      category.cases.map((item) => {
        const resolvedMediaType: "image" | "video" =
          item.mediaType ??
          (item.videoUrl || category.key.includes("video") ? "video" : "image");
        const resolvedAspectClass =
          (item.aspectRatio && ASPECT_CLASS_MAP[item.aspectRatio]) ||
          (resolvedMediaType === "video"
            ? "aspect-video"
            : FALLBACK_ASPECTS[idx % FALLBACK_ASPECTS.length]!);
        idx += 1;
        return {
          ...item,
          categoryKey: category.key,
          categoryLabel: category.label,
          resolvedMediaType,
          resolvedAspectClass,
        };
      }),
    );
  }, [categories]);

  const visibleCases = useMemo<EnrichedCase[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allCases.filter((item) => {
      if (activeCategoryKey !== "all" && item.categoryKey !== activeCategoryKey) {
        return false;
      }
      if (mediaFilter !== "all" && item.resolvedMediaType !== mediaFilter) {
        return false;
      }
      if (q) {
        const hay = [
          item.title,
          item.prompt,
          item.categoryLabel,
          item.authorName,
          item.model ?? "",
          ...(item.tags ?? []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === "views") {
      return [...filtered].sort((a, b) => b.viewCount - a.viewCount);
    }
    if (sortMode === "likes") {
      return [...filtered].sort((a, b) => b.likeCount - a.likeCount);
    }
    return filtered;
  }, [allCases, activeCategoryKey, mediaFilter, searchQuery, sortMode]);

  const lightboxItems = useMemo<LightboxMediaItem[]>(
    () =>
      visibleCases.map((item) => ({
        id: item.id,
        mediaType: item.resolvedMediaType,
        url: item.videoUrl ?? item.coverImageUrl,
        posterUrl: item.coverImageUrl,
        title: item.title,
        prompt: item.prompt,
        model: item.model ?? null,
        aspectRatio: item.aspectRatio ?? null,
        durationSeconds: item.durationSeconds ?? null,
        categoryLabel: item.categoryLabel,
        authorName: item.authorName,
        authorAvatarUrl: item.authorAvatarUrl,
        tags: item.tags,
      })),
    [visibleCases],
  );

  const toSelection = useCallback((item: EnrichedCase): HomeDiscoverySelection => {
    const {
      sourceUrl: _sourceUrl,
      resolvedMediaType: _resolvedMediaType,
      resolvedAspectClass: _resolvedAspectClass,
      ...selectionCase
    } = item;
    return selectionCase;
  }, []);

  const handleRemixByItem = useCallback(
    (lightboxItem: LightboxMediaItem) => {
      const matched = visibleCases.find((c) => c.id === lightboxItem.id);
      if (matched) {
        onCaseSelect(toSelection(matched));
      }
    },
    [visibleCases, onCaseSelect, toSelection],
  );

  const handleFillPromptByItem = useCallback(
    (lightboxItem: LightboxMediaItem) => {
      const matched = visibleCases.find((c) => c.id === lightboxItem.id);
      if (matched && onFillPrompt) {
        onFillPrompt(toSelection(matched));
      }
    },
    [visibleCases, onFillPrompt, toSelection],
  );

  if (categories.length === 0) {
    return null;
  }

  return (
    <section className="mt-14 w-full">
      {/* Header & Controls */}
      <div className="mb-5 flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              灵感发现
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              点击任意作品查看完整 Prompt 与生成配方，支持一键做同款或填入输入框微调。
            </p>
          </div>

          {/* Right controls: media filter + search + sort */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Media type segmented control */}
            <div
              role="group"
              aria-label="按媒体类型筛选"
              className="inline-flex rounded-full border border-border bg-muted/40 p-0.5"
            >
              {(
                [
                  { key: "all", label: "全部", Icon: null },
                  { key: "image", label: "图片", Icon: ImageIcon },
                  { key: "video", label: "视频", Icon: Film },
                ] as const
              ).map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={mediaFilter === key}
                  onClick={() => setMediaFilter(key)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    mediaFilter === key
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
                  {label}
                </button>
              ))}
            </div>

            {/* Search input */}
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索灵感、风格或模型..."
                aria-label="搜索灵感发现"
                className="h-8 w-44 rounded-full border border-border bg-background pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none sm:w-52"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="清空搜索"
                  className="absolute right-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Sort dropdown */}
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="排序方式"
              className="h-8 rounded-full border border-border bg-background px-3 text-xs text-foreground focus:border-foreground/40 focus:outline-none"
            >
              <option value="featured">推荐排序</option>
              <option value="views">最多浏览</option>
              <option value="likes">最多点赞</option>
            </select>
          </div>
        </div>

        {/* Category pills */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={activeCategoryKey === "all"}
            onClick={() => setActiveCategoryKey("all")}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
              activeCategoryKey === "all"
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background text-muted-foreground hover:border-foreground/25 hover:text-foreground",
            )}
          >
            全部 ({allCases.length})
          </button>
          {categories.map((category) => (
            <button
              key={category.key}
              type="button"
              aria-pressed={activeCategoryKey === category.key}
              onClick={() => setActiveCategoryKey(category.key)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                activeCategoryKey === category.key
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background text-muted-foreground hover:border-foreground/25 hover:text-foreground",
              )}
            >
              {category.label}
            </button>
          ))}
        </div>
      </div>

      {/* Masonry Waterfall Grid */}
      {visibleCases.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 py-14 text-center">
          <p className="text-sm font-medium text-foreground">
            没有找到匹配的灵感案例
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            试试切换分类、媒体类型或清空搜索词
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveCategoryKey("all");
              setMediaFilter("all");
              setSearchQuery("");
            }}
            className="mt-3 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            重置筛选
          </button>
        </div>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4">
          {visibleCases.map((item, idx) => (
            <DiscoveryCard
              key={item.id}
              item={item}
              onOpenDetail={() => setLightboxIndex(idx)}
              onQuickRemix={() => onCaseSelect(toSelection(item))}
            />
          ))}
        </div>
      )}

      {/* Detail / Recipe / Remix Lightbox */}
      <MediaLightboxDialog
        items={lightboxItems}
        activeIndex={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onRemix={handleRemixByItem}
        remixLabel="做同款 · 新建项目"
        {...(onFillPrompt
          ? {
              onFillPrompt: handleFillPromptByItem,
              fillPromptLabel: "填入首页微调",
            }
          : {})}
      />
    </section>
  );
}
