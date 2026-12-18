"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  createAdminDiscoveryCase,
  createAdminHomeExample,
  deleteAdminDiscoveryCase,
  deleteAdminHomeExample,
  fetchAdminHomeContent,
  updateAdminDiscoveryCase,
  updateAdminHomeExample,
} from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

export default function AdminContentPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [tab, setTab] = useState<"examples" | "discovery">("examples");
  const [exampleCats, setExampleCats] = useState<Array<Record<string, unknown>>>([]);
  const [examples, setExamples] = useState<Array<Record<string, unknown>>>([]);
  const [discoveryCats, setDiscoveryCats] = useState<Array<Record<string, unknown>>>([]);
  const [discoveryCases, setDiscoveryCases] = useState<Array<Record<string, unknown>>>([]);

  const [title, setTitle] = useState("");
  const [categoryKey, setCategoryKey] = useState("");
  const [prompt, setPrompt] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const [discCategoryKey, setDiscCategoryKey] = useState("");
  const [discTitle, setDiscTitle] = useState("");
  const [discCoverUrl, setDiscCoverUrl] = useState("");
  const [discAuthorName, setDiscAuthorName] = useState("Loomic Studio");
  const [discAuthorAvatarUrl, setDiscAuthorAvatarUrl] = useState("");
  const [discSeedPrompt, setDiscSeedPrompt] = useState("");
  const [discSubmitting, setDiscSubmitting] = useState(false);
  const [discError, setDiscError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    const data = await fetchAdminHomeContent(session.access_token);
    setExampleCats(data.exampleCategories);
    setExamples(data.examples);
    setDiscoveryCats(data.discoveryCategories);
    setDiscoveryCases(data.discoveryCases);
    if (!categoryKey && data.exampleCategories[0]?.key) {
      setCategoryKey(String(data.exampleCategories[0].key));
    }
    if (!discCategoryKey) {
      const firstValidDiscCat =
        data.discoveryCategories.find((c) => String(c.key) !== "all") ??
        data.discoveryCategories[0];
      if (firstValidDiscCat?.key) {
        setDiscCategoryKey(String(firstValidDiscCat.key));
      }
    }
  }, [session?.access_token, categoryKey, discCategoryKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddExample = async () => {
    if (!session?.access_token || !title.trim() || !prompt.trim() || !categoryKey) return;
    await createAdminHomeExample(session.access_token, {
      category_key: categoryKey,
      title: title.trim(),
      prompt: prompt.trim(),
      image_urls: imageUrl.trim() ? [imageUrl.trim()] : [],
      sort_order: examples.length + 1,
      is_active: true,
    });
    setTitle("");
    setPrompt("");
    setImageUrl("");
    await load();
  };

  const handleAddDiscoveryCase = async () => {
    if (!session?.access_token) return;
    if (!discCategoryKey || !discTitle.trim() || !discCoverUrl.trim() || !discSeedPrompt.trim()) {
      setDiscError("请填写分类、案例标题、封面图片/视频 URL 与配方 Prompt");
      return;
    }
    setDiscSubmitting(true);
    setDiscError(null);
    try {
      await createAdminDiscoveryCase(session.access_token, {
        category_key: discCategoryKey,
        title: discTitle.trim(),
        cover_image_url: discCoverUrl.trim(),
        author_name: discAuthorName.trim() || "Loomic Studio",
        author_avatar_url: discAuthorAvatarUrl.trim(),
        seed_prompt: discSeedPrompt.trim(),
        sort_order: discoveryCases.length + 1,
        is_active: true,
      });
      setDiscTitle("");
      setDiscCoverUrl("");
      setDiscAuthorAvatarUrl("");
      setDiscSeedPrompt("");
      await load();
    } catch (err) {
      setDiscError(err instanceof Error ? err.message : "发布灵感发现案例失败");
    } finally {
      setDiscSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">首页案例与灵感库运营</h1>
          <p className="text-sm text-muted-foreground">
            管理首页「快速示例」与「灵感发现」卡片的上下架、文案与 Prompt 模板
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === "examples" ? "default" : "outline"}
            onClick={() => setTab("examples")}
          >
            首页示例 ({examples.length})
          </Button>
          <Button
            size="sm"
            variant={tab === "discovery" ? "default" : "outline"}
            onClick={() => setTab("discovery")}
          >
            灵感发现 ({discoveryCases.length})
          </Button>
        </div>
      </div>

      {tab === "examples" && (
        <div className="space-y-5">
          {hasPermission("content:write") && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h2 className="text-sm font-semibold">新增首页示例卡片</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={categoryKey}
                  onChange={(e) => setCategoryKey(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {exampleCats.map((c) => (
                    <option key={String(c.key)} value={String(c.key)}>
                      {String(c.label)} ({String(c.key)})
                    </option>
                  ))}
                </select>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="卡片标题"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="预览图 URL（可选）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={2}
                placeholder="点击卡片后带入的 Prompt 内容..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <Button size="sm" onClick={handleAddExample}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                发布示例
              </Button>
            </div>
          )}

          <div className="grid gap-3">
            {examples.map((ex) => (
              <div
                key={String(ex.id)}
                className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{String(ex.title)}</span>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      {String(ex.category_key)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      排序 #{String(ex.sort_order)}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {String(ex.prompt)}
                  </p>
                </div>
                {hasPermission("content:write") && (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        if (!session?.access_token) return;
                        await updateAdminHomeExample(session.access_token, String(ex.id), {
                          is_active: !ex.is_active,
                        });
                        await load();
                      }}
                    >
                      {ex.is_active ? "下架" : "上架"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        if (!session?.access_token) return;
                        await deleteAdminHomeExample(session.access_token, String(ex.id));
                        await load();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "discovery" && (
        <div className="space-y-5">
          {hasPermission("content:write") && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h2 className="text-sm font-semibold">新增灵感发现案例</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  value={discCategoryKey}
                  onChange={(e) => setDiscCategoryKey(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {discoveryCats
                    .filter((c) => String(c.key) !== "all")
                    .map((c) => (
                      <option key={String(c.key)} value={String(c.key)}>
                        {String(c.label)} ({String(c.key)})
                      </option>
                    ))}
                </select>
                <input
                  value={discTitle}
                  onChange={(e) => setDiscTitle(e.target.value)}
                  placeholder="案例标题 *"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  value={discAuthorName}
                  onChange={(e) => setDiscAuthorName(e.target.value)}
                  placeholder="作者名称（默认 Loomic Studio）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  value={discAuthorAvatarUrl}
                  onChange={(e) => setDiscAuthorAvatarUrl(e.target.value)}
                  placeholder="作者头像 URL（可选）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  value={discCoverUrl}
                  onChange={(e) => setDiscCoverUrl(e.target.value)}
                  placeholder="封面图片或视频 URL *（支持 .jpg/.png/.webp/.mp4/.webm）"
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                {discCoverUrl.trim() && (
                  <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
                    {/\.(mp4|webm|mov)(\?|$)/i.test(discCoverUrl.trim()) ? (
                      <video
                        src={discCoverUrl.trim()}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={discCoverUrl.trim()}
                        alt="封面预览"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                )}
              </div>
              <textarea
                value={discSeedPrompt}
                onChange={(e) => setDiscSeedPrompt(e.target.value)}
                rows={3}
                placeholder="作品创作配方 Prompt *（用户在首页画廊点击「同款做图 / 带入提示词」时使用）"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              {discError && <p className="text-xs text-destructive">{discError}</p>}
              <Button size="sm" onClick={handleAddDiscoveryCase} disabled={discSubmitting}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                {discSubmitting ? "发布中..." : "发布灵感案例"}
              </Button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {discoveryCases.map((item) => {
              const coverUrl = String(item.cover_image_url ?? "");
              const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(coverUrl);
              return (
                <div
                  key={String(item.id)}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
                >
                  <div className="space-y-2">
                    {coverUrl && (
                      <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-muted">
                        {isVideo ? (
                          <video
                            src={coverUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={coverUrl}
                            alt={String(item.title)}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-sm">{String(item.title)}</span>
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px]">
                        {String(item.category_key)}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      作者：{String(item.author_name)} · 浏览 {String(item.view_count)} · 赞{" "}
                      {String(item.like_count)}
                    </div>
                    {Boolean(item.seed_prompt) && (
                      <p className="line-clamp-2 text-xs text-muted-foreground/80">
                        {String(item.seed_prompt)}
                      </p>
                    )}
                  </div>
                  {hasPermission("content:write") && (
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          if (!session?.access_token) return;
                          await updateAdminDiscoveryCase(session.access_token, String(item.id), {
                            is_active: !item.is_active,
                          });
                          await load();
                        }}
                      >
                        {item.is_active ? "已上架（点击下架）" : "已下架（点击上架）"}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={async () => {
                          if (!session?.access_token) return;
                          await deleteAdminDiscoveryCase(session.access_token, String(item.id));
                          await load();
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
