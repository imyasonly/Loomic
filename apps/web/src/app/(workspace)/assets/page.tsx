"use client";

import {
  CheckSquare,
  Download,
  ExternalLink,
  Film,
  Grid2x2,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  MediaLightboxDialog,
  type LightboxMediaItem,
} from "@/components/gallery/media-lightbox-dialog";
import { useToast } from "@/components/toast";
import { useCreateProject } from "@/hooks/use-create-project";
import { useAuth } from "@/lib/auth-context";
import {
  ApiAuthError,
  deleteGalleryAsset,
  fetchGalleryAssets,
  type GalleryAssetItem,
} from "@/lib/server-api";
import { cn, formatDate } from "@/lib/utils";

const FAVORITES_STORAGE_KEY = "loomic:favorite-assets";

type MediaTab = "all" | "image" | "video" | "favorites";
type LayoutMode = "masonry" | "grid";

function loadFavorites(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

function saveFavorites(ids: Set<string>) {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Non-fatal
  }
}

function formatModelShort(model: string | null): string | null {
  if (!model) return null;
  const tail = model.split("/").pop() ?? model;
  return tail
    .split("-")
    .map((p) => (p ? p[0]!.toUpperCase() + p.slice(1) : p))
    .join(" ");
}

function aspectClassForItem(item: GalleryAssetItem, layout: LayoutMode): string {
  if (layout === "grid") return "aspect-square";
  if (item.width && item.height) {
    const ratio = item.width / item.height;
    if (ratio >= 1.55) return "aspect-video";
    if (ratio >= 1.15) return "aspect-[4/3]";
    if (ratio <= 0.65) return "aspect-[9/16]";
    if (ratio <= 0.85) return "aspect-[3/4]";
    return "aspect-square";
  }
  switch (item.aspectRatio) {
    case "16:9":
      return "aspect-video";
    case "9:16":
      return "aspect-[9/16]";
    case "4:3":
      return "aspect-[4/3]";
    case "3:4":
      return "aspect-[3/4]";
    default:
      return item.mediaType === "video" ? "aspect-video" : "aspect-square";
  }
}

function AssetCard({
  item,
  layout,
  favorited,
  selectionMode,
  selected,
  onToggleSelect,
  onToggleFavorite,
  onOpen,
  onRemix,
}: {
  item: GalleryAssetItem;
  layout: LayoutMode;
  favorited: boolean;
  selectionMode: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  onToggleFavorite: () => void;
  onOpen: () => void;
  onRemix: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const handleMouseEnter = useCallback(() => {
    if (item.mediaType !== "video") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.play().then(() => setPlaying(true)).catch(() => {});
  }, [item.mediaType]);

  const handleMouseLeave = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
    setPlaying(false);
  }, []);

  const modelLabel = formatModelShort(item.model);

  return (
    <article
      className={cn(
        "group relative overflow-hidden rounded-2xl border bg-card shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover",
        layout === "masonry" && "mb-4 break-inside-avoid",
        selected ? "border-foreground ring-2 ring-foreground/20" : "border-border",
      )}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={selectionMode ? onToggleSelect : onOpen}
        aria-label={item.title}
        className="block w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div
          className={cn(
            "relative w-full overflow-hidden bg-muted",
            aspectClassForItem(item, layout),
          )}
        >
          {item.mediaType === "video" ? (
            <video
              ref={videoRef}
              src={item.url}
              width={item.width ?? 640}
              height={item.height ?? 360}
              muted
              loop
              playsInline
              preload="metadata"
              {...({ loading: "lazy" } as Record<string, string>)}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <img
              src={item.url}
              alt={item.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          )}

          {/* Top left: media/duration pill or selection checkbox */}
          <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
            {selectionMode ? (
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-md border backdrop-blur-md",
                  selected
                    ? "border-foreground bg-foreground text-background"
                    : "border-white/50 bg-black/40 text-white",
                )}
              >
                {selected ? (
                  <CheckSquare className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Square className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            ) : item.mediaType === "video" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
                <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                {item.durationSeconds ? `${item.durationSeconds}s` : "视频"}
              </span>
            ) : modelLabel ? (
              <span className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/95 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
                {modelLabel}
              </span>
            ) : null}
          </div>

          {/* Center play badge for video when paused */}
          {item.mediaType === "video" && !playing && !selectionMode && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm">
                <Play className="h-4 w-4 translate-x-0.5 fill-current" aria-hidden="true" />
              </span>
            </div>
          )}

          {/* Bottom hover overlay */}
          {!selectionMode && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-3 pt-8 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              <p className="line-clamp-2 text-xs font-medium leading-snug text-white">
                {item.prompt || item.title}
              </p>
            </div>
          )}
        </div>
      </button>

      {/* Top right favorite button */}
      {!selectionMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={favorited ? "取消收藏" : "收藏作品"}
          aria-pressed={favorited}
          className={cn(
            "absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md transition-all",
            favorited
              ? "bg-rose-500 text-white opacity-100"
              : "bg-black/45 text-white opacity-0 hover:bg-black/65 group-hover:opacity-100",
          )}
        >
          <Heart
            className={cn("h-3.5 w-3.5", favorited && "fill-current")}
            aria-hidden="true"
          />
        </button>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-foreground">
            {item.title}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
            {item.projectName && (
              <span className="truncate max-w-[110px]">{item.projectName}</span>
            )}
            <span>{formatDate(item.createdAt)}</span>
          </div>
        </div>

        {!selectionMode && item.prompt && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemix();
            }}
            title="做同款"
            className="hidden shrink-0 items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-[11px] font-medium text-background transition-opacity hover:opacity-90 group-hover:inline-flex"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            同款
          </button>
        )}
      </div>
    </article>
  );
}

export default function AssetsGalleryPage() {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const { success: toastSuccess, error: toastError } = useToast();
  const { create: createNewProject } = useCreateProject();

  const [items, setItems] = useState<GalleryAssetItem[]>([]);
  const [counts, setCounts] = useState({ total: 0, images: 0, videos: 0 });
  const [facets, setFacets] = useState<{
    projects: Array<{ id: string; name: string }>;
    models: string[];
  }>({ projects: [], models: [] });
  const [loading, setLoading] = useState(true);

  const [mediaTab, setMediaTab] = useState<MediaTab>("all");
  const [projectFilter, setProjectFilter] = useState<string>("");
  const [modelFilter, setModelFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("masonry");

  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavorites());
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const accessToken = session?.access_token;

  const loadAssets = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await fetchGalleryAssets(accessToken, { limit: 160 });
      setItems(res.items);
      setCounts(res.counts);
      setFacets(res.facets);
    } catch (err) {
      if (err instanceof ApiAuthError) {
        await signOut();
        router.replace("/login");
        return;
      }
      toastError("加载作品画廊失败");
    } finally {
      setLoading(false);
    }
  }, [accessToken, signOut, router, toastError]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      saveFavorites(next);
      return next;
    });
  }, []);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (mediaTab === "image" && item.mediaType !== "image") return false;
      if (mediaTab === "video" && item.mediaType !== "video") return false;
      if (mediaTab === "favorites" && !favorites.has(item.id)) return false;
      if (projectFilter && item.projectId !== projectFilter) return false;
      if (modelFilter && item.model !== modelFilter) return false;
      if (q) {
        const hay = [
          item.title,
          item.prompt,
          item.model ?? "",
          item.projectName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, mediaTab, favorites, projectFilter, modelFilter, searchQuery]);

  const lightboxItems = useMemo<LightboxMediaItem[]>(
    () =>
      visibleItems.map((item) => ({
        id: item.id,
        mediaType: item.mediaType,
        url: item.url,
        title: item.title,
        prompt: item.prompt,
        model: item.model,
        aspectRatio: item.aspectRatio,
        quality: item.quality,
        resolution: item.resolution,
        durationSeconds: item.durationSeconds,
        width: item.width,
        height: item.height,
        projectName: item.projectName,
        canvasId: item.canvasId,
        inputImages: item.inputImages,
        createdAt: item.createdAt,
      })),
    [visibleItems],
  );

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleBatchDownload = useCallback(() => {
    const targets = visibleItems.filter((item) => selectedIds.has(item.id));
    targets.forEach((item, index) => {
      setTimeout(() => {
        const ext = item.mediaType === "video" ? "mp4" : "png";
        const a = document.createElement("a");
        a.href = item.url;
        a.download = `${item.title.slice(0, 40) || "loomic"}-${index + 1}.${ext}`;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.click();
      }, index * 180);
    });
    toastSuccess(`已开始下载 ${targets.length} 个作品`);
  }, [visibleItems, selectedIds, toastSuccess]);

  const handleDeleteItem = useCallback(
    async (lightboxItem: LightboxMediaItem) => {
      const matched = items.find((i) => i.id === lightboxItem.id);
      if (!matched?.assetId || !accessToken) {
        toastError("该记录暂不支持删除");
        return;
      }
      try {
        await deleteGalleryAsset(accessToken, matched.assetId);
        setItems((prev) => prev.filter((i) => i.id !== matched.id));
        setCounts((prev) => ({
          total: Math.max(0, prev.total - 1),
          images:
            matched.mediaType === "image"
              ? Math.max(0, prev.images - 1)
              : prev.images,
          videos:
            matched.mediaType === "video"
              ? Math.max(0, prev.videos - 1)
              : prev.videos,
        }));
        toastSuccess("作品已删除");
      } catch {
        toastError("删除作品失败");
      }
    },
    [items, accessToken, toastSuccess, toastError],
  );

  const handleRemix = useCallback(
    (item: { prompt?: string | undefined; url: string; mediaType: "image" | "video"; title: string }) => {
      if (item.prompt) {
        void createNewProject({ prompt: item.prompt });
      } else {
        void createNewProject({
          prompt: `参考这张作品的视觉风格与构图，帮我延展创作一组新的视觉设计`,
        });
      }
    },
    [createNewProject],
  );

  const favoriteCount = useMemo(
    () => items.filter((i) => favorites.has(i.id)).length,
    [items, favorites],
  );

  return (
    <div className="flex h-full flex-col overflow-auto px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            作品画廊
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            跨项目汇总你的所有 AI 图片与视频资产 · 支持查看配方、一键同款与批量导出
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAssets()}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", loading && "animate-spin")}
              aria-hidden="true"
            />
            刷新
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectionMode((v) => !v);
              setSelectedIds(new Set());
            }}
            aria-pressed={selectionMode}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              selectionMode
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background text-foreground hover:bg-muted",
            )}
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            {selectionMode ? "退出批量" : "批量管理"}
          </button>
        </div>
      </div>

      {/* Batch Action Bar */}
      {selectionMode && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-muted/50 px-4 py-2.5">
          <div className="flex items-center gap-3 text-xs text-foreground">
            <span className="font-medium">已选择 {selectedIds.size} 项</span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(new Set(visibleItems.map((i) => i.id)))
              }
              className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              全选当前 ({visibleItems.length})
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              >
                清空
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={handleBatchDownload}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            批量下载 ({selectedIds.size})
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Media Tabs */}
        <div
          role="group"
          aria-label="资产分类"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { key: "all", label: `全部 (${counts.total})`, Icon: null },
              { key: "image", label: `图片 (${counts.images})`, Icon: ImageIcon },
              { key: "video", label: `视频 (${counts.videos})`, Icon: Film },
              {
                key: "favorites",
                label: `已收藏 (${favoriteCount})`,
                Icon: Heart,
              },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={mediaTab === key}
              onClick={() => setMediaTab(key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                mediaTab === key
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              )}
            >
              {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>

        {/* Facets + Search + View toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {facets.projects.length > 0 && (
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              aria-label="按项目筛选"
              className="h-8 max-w-[160px] rounded-full border border-border bg-background px-3 text-xs text-foreground focus:border-foreground/40 focus:outline-none"
            >
              <option value="">全部项目</option>
              {facets.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          {facets.models.length > 0 && (
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              aria-label="按模型筛选"
              className="h-8 max-w-[170px] rounded-full border border-border bg-background px-3 text-xs text-foreground focus:border-foreground/40 focus:outline-none"
            >
              <option value="">全部模型</option>
              {facets.models.map((m) => (
                <option key={m} value={m}>
                  {formatModelShort(m) ?? m}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索 Prompt 或项目..."
              aria-label="搜索我的作品"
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

          <div
            role="group"
            aria-label="布局切换"
            className="inline-flex rounded-full border border-border bg-muted/40 p-0.5"
          >
            <button
              type="button"
              onClick={() => setLayoutMode("masonry")}
              aria-label="瀑布流视图"
              aria-pressed={layoutMode === "masonry"}
              title="瀑布流视图"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition-colors",
                layoutMode === "masonry"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("grid")}
              aria-label="等高网格视图"
              aria-pressed={layoutMode === "grid"}
              title="等高网格视图"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition-colors",
                layoutMode === "grid"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Gallery Body */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[4/5] animate-pulse rounded-2xl border border-border bg-muted/60"
            />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 py-20 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-foreground">
            {items.length === 0
              ? "还没有生成的图片或视频作品"
              : "没有符合当前筛选条件的作品"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {items.length === 0
              ? "去首页或画布里生成第一张图或第一段视频，它会自动出现在这里。"
              : "试试切换分类或清空搜索关键词。"}
          </p>
          {items.length === 0 ? (
            <button
              type="button"
              onClick={() => router.push("/home")}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background transition-opacity hover:opacity-90"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              去开始创作
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMediaTab("all");
                setProjectFilter("");
                setModelFilter("");
                setSearchQuery("");
              }}
              className="mt-4 rounded-full border border-border bg-background px-4 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              重置全部筛选
            </button>
          )}
        </div>
      ) : layoutMode === "masonry" ? (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4">
          {visibleItems.map((item, idx) => (
            <AssetCard
              key={item.id}
              item={item}
              layout="masonry"
              favorited={favorites.has(item.id)}
              selectionMode={selectionMode}
              selected={selectedIds.has(item.id)}
              onToggleSelect={() => handleToggleSelect(item.id)}
              onToggleFavorite={() => toggleFavorite(item.id)}
              onOpen={() => setLightboxIndex(idx)}
              onRemix={() => handleRemix(item)}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visibleItems.map((item, idx) => (
            <AssetCard
              key={item.id}
              item={item}
              layout="grid"
              favorited={favorites.has(item.id)}
              selectionMode={selectionMode}
              selected={selectedIds.has(item.id)}
              onToggleSelect={() => handleToggleSelect(item.id)}
              onToggleFavorite={() => toggleFavorite(item.id)}
              onOpen={() => setLightboxIndex(idx)}
              onRemix={() => handleRemix(item)}
            />
          ))}
        </div>
      )}

      {/* Lightbox */}
      <MediaLightboxDialog
        items={lightboxItems}
        activeIndex={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onRemix={handleRemix}
        remixLabel="用同款新建项目"
        onOpenCanvas={(item) => {
          if (item.canvasId) {
            router.push(`/canvas?id=${item.canvasId}`);
          }
        }}
        isFavorite={(id) => favorites.has(id)}
        onToggleFavorite={(item) => toggleFavorite(item.id)}
        onDelete={(item) => void handleDeleteItem(item)}
      />
    </div>
  );
}
