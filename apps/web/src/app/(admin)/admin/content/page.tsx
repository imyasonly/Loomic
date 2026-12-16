"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  createAdminHomeExample,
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
  const [discoveryCases, setDiscoveryCases] = useState<Array<Record<string, unknown>>>([]);

  const [title, setTitle] = useState("");
  const [categoryKey, setCategoryKey] = useState("");
  const [prompt, setPrompt] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    const data = await fetchAdminHomeContent(session.access_token);
    setExampleCats(data.exampleCategories);
    setExamples(data.examples);
    setDiscoveryCases(data.discoveryCases);
    if (!categoryKey && data.exampleCategories[0]?.key) {
      setCategoryKey(String(data.exampleCategories[0].key));
    }
  }, [session?.access_token, categoryKey]);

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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {discoveryCases.map((item) => (
            <div
              key={String(item.id)}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-sm">{String(item.title)}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
                    {String(item.category_key)}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  作者：{String(item.author_name)} · 浏览 {String(item.view_count)} · 赞{" "}
                  {String(item.like_count)}
                </div>
              </div>
              {hasPermission("content:write") && (
                <div className="mt-3 flex justify-end">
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
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
