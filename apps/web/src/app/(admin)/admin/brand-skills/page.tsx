"use client";

import { useCallback, useEffect, useState } from "react";
import { Palette, Plus, Sparkles, Star, Trash2 } from "lucide-react";
import type { BrandKitTemplate } from "@loomic/shared";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  createAdminBrandTemplate,
  deleteAdminBrandTemplate,
  deleteAdminSkill,
  fetchAdminBrandTemplates,
  fetchAdminSkills,
  updateAdminBrandTemplate,
  updateAdminSkill,
} from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

export default function AdminBrandSkillsPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [tab, setTab] = useState<"templates" | "skills">("templates");
  const [templates, setTemplates] = useState<BrandKitTemplate[]>([]);
  const [skills, setSkills] = useState<Array<Record<string, unknown>>>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // New brand template form
  const [tplName, setTplName] = useState("");
  const [tplCategory, setTplCategory] = useState("ecommerce");
  const [tplDesc, setTplDesc] = useState("");
  const [tplGuidance, setTplGuidance] = useState("");
  const [tplColors, setTplColors] = useState("#111827, #F97316, #F8FAFC");
  const [tplFonts, setTplFonts] = useState("Inter, Noto Sans SC");

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    const [tRes, sRes] = await Promise.all([
      fetchAdminBrandTemplates(session.access_token).catch(() => ({ templates: [] })),
      fetchAdminSkills(session.access_token).catch(() => ({ skills: [] })),
    ]);
    setTemplates(tRes.templates);
    setSkills(sRes.skills);
  }, [session?.access_token]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateTemplate = async () => {
    if (!session?.access_token || !tplName.trim()) return;
    const colorAssets = tplColors
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
      .map((hex, i) => ({
        assetType: "color",
        displayName: i === 0 ? "品牌主色" : `辅助色 ${i}`,
        role: i === 0 ? "primary" : "accent",
        textContent: hex,
        metadata: { hex },
      }));

    const fontAssets = tplFonts
      .split(",")
      .map((f) => f.trim())
      .filter(Boolean)
      .map((font, i) => ({
        assetType: "font",
        displayName: font,
        role: i === 0 ? "heading" : "body",
        textContent: font,
        metadata: { family: font },
      }));

    try {
      await createAdminBrandTemplate(session.access_token, {
        name: tplName.trim(),
        category: tplCategory,
        description: tplDesc.trim(),
        guidanceText: tplGuidance.trim() || null,
        assets: [...colorAssets, ...fontAssets],
        isActive: true,
        isFeatured: true,
        sortOrder: templates.length + 1,
      });
      setTplName("");
      setTplDesc("");
      setTplGuidance("");
      setMsg("官方品牌模板已发布，用户可在品牌套件中一键套用");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "发布失败");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">品牌模板库与技能市场</h1>
          <p className="text-sm text-muted-foreground">
            打造自有品牌工作台资产沉淀：发布官方 Brand Kit 模板、审核与精选 Agent 技能
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === "templates" ? "default" : "outline"}
            onClick={() => setTab("templates")}
          >
            <Palette className="mr-1.5 h-3.5 w-3.5" />
            官方品牌模板 ({templates.length})
          </Button>
          <Button
            size="sm"
            variant={tab === "skills" ? "default" : "outline"}
            onClick={() => setTab("skills")}
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            技能市场 ({skills.length})
          </Button>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-border bg-muted/60 px-4 py-2 text-sm">
          {msg}
        </div>
      )}

      {tab === "templates" && (
        <div className="space-y-5">
          {hasPermission("brand_templates:write") && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h2 className="text-sm font-semibold">新建官方品牌模板（Brand Kit Template）</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="模板名称（如：新消费茶饮品牌规范）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <select
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="ecommerce">电商零售</option>
                  <option value="fnb">餐饮新消费</option>
                  <option value="tech">科技 SaaS</option>
                  <option value="fashion">美妆时尚</option>
                  <option value="general">通用行业</option>
                </select>
                <input
                  value={tplDesc}
                  onChange={(e) => setTplDesc(e.target.value)}
                  placeholder="简短介绍"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={tplColors}
                  onChange={(e) => setTplColors(e.target.value)}
                  placeholder="品牌色 Hex（逗号分隔，如 #111827, #F97316）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
                <input
                  value={tplFonts}
                  onChange={(e) => setTplFonts(e.target.value)}
                  placeholder="品牌字体（逗号分隔，如 Inter, Noto Sans SC）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <textarea
                value={tplGuidance}
                onChange={(e) => setTplGuidance(e.target.value)}
                rows={2}
                placeholder="AI 视觉调性指南（Prompt Guidance），例如：极简留白、温暖自然光、禁用高饱和霓虹色..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <Button size="sm" onClick={handleCreateTemplate}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                发布官方模板
              </Button>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm">{tpl.name}</div>
                      <div className="text-xs text-muted-foreground">
                        分类：{tpl.category} · 已被套用 {tpl.usageCount} 次
                      </div>
                    </div>
                    <span
                      className={
                        tpl.isActive
                          ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-600"
                          : "rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                      }
                    >
                      {tpl.isActive ? "已上架" : "已下架"}
                    </span>
                  </div>
                  {tpl.description && (
                    <p className="text-xs text-muted-foreground">{tpl.description}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tpl.assets
                      .filter((a) => a.assetType === "color" && a.textContent)
                      .map((c, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] font-mono"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/10"
                            style={{ backgroundColor: c.textContent ?? "#000" }}
                          />
                          {c.textContent}
                        </span>
                      ))}
                  </div>
                </div>

                {hasPermission("brand_templates:write") && (
                  <div className="mt-4 flex justify-end gap-2 border-t border-border pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        if (!session?.access_token) return;
                        await updateAdminBrandTemplate(session.access_token, tpl.id, {
                          isActive: !tpl.isActive,
                        });
                        await load();
                      }}
                    >
                      {tpl.isActive ? "下架" : "上架"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        if (!session?.access_token) return;
                        await deleteAdminBrandTemplate(session.access_token, tpl.id);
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

      {tab === "skills" && (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3">技能名称 / Slug</th>
                <th className="px-4 py-3">分类 / 来源</th>
                <th className="px-4 py-3">精选</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {skills.map((s) => (
                <tr key={String(s.id)}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{String(s.name)}</div>
                    <div className="text-xs font-mono text-muted-foreground">
                      {String(s.slug)}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {String(s.category)} · {String(s.source)}
                  </td>
                  <td className="px-4 py-3">
                    {s.is_featured ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-500">
                        <Star className="h-3.5 w-3.5 fill-amber-500" /> 精选
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">普通</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {hasPermission("skills:write") && (
                      <div className="inline-flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            if (!session?.access_token) return;
                            await updateAdminSkill(session.access_token, String(s.id), {
                              is_featured: !s.is_featured,
                            });
                            await load();
                          }}
                        >
                          {s.is_featured ? "取消精选" : "设为精选"}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={async () => {
                            if (!session?.access_token) return;
                            await deleteAdminSkill(session.access_token, String(s.id));
                            await load();
                          }}
                        >
                          删除
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
