"use client";

import { useCallback, useEffect, useState } from "react";
import { Cpu, KeyRound, Plus, Sparkles, Trash2 } from "lucide-react";
import type { ModelCatalogItem, ProviderCredentialItem } from "@loomic/shared";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  createAdminCredential,
  deleteAdminCredential,
  deleteAdminModel,
  fetchAdminCredentials,
  fetchAdminModels,
  saveAdminModel,
  seedAdminDefaultModels,
  updateAdminCredential,
} from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

const PROVIDERS = ["google", "openai", "replicate", "vertex", "metaso", "volces"] as const;

export default function AdminModelsPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [tab, setTab] = useState<"models" | "credentials">("models");
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [credentials, setCredentials] = useState<ProviderCredentialItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // Model form
  const [modelId, setModelId] = useState("");
  const [capability, setCapability] = useState<"llm" | "image" | "video">("image");
  const [provider, setProvider] = useState("google");
  const [displayName, setDisplayName] = useState("");
  const [creditCost, setCreditCost] = useState("10");
  const [minPlan, setMinPlan] = useState<"free" | "starter" | "pro" | "ultra" | "business">("free");

  // Credential form
  const [credProvider, setCredProvider] = useState("google");
  const [credLabel, setCredLabel] = useState("");
  const [credApiKey, setCredApiKey] = useState("");
  const [credBaseUrl, setCredBaseUrl] = useState("");
  const [credPriority, setCredPriority] = useState("10");

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    const [mRes, cRes] = await Promise.all([
      fetchAdminModels(session.access_token).catch(() => ({ models: [] })),
      hasPermission("credentials:read")
        ? fetchAdminCredentials(session.access_token).catch(() => ({ credentials: [] }))
        : Promise.resolve({ credentials: [] }),
    ]);
    setModels(mRes.models);
    setCredentials(cRes.credentials);
  }, [session?.access_token, hasPermission]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveModel = async () => {
    if (!session?.access_token || !modelId.trim() || !displayName.trim()) return;
    try {
      await saveAdminModel(session.access_token, {
        id: modelId.trim(),
        capability,
        provider,
        displayName: displayName.trim(),
        description: "",
        creditCost: Math.max(0, Number.parseInt(creditCost, 10) || 0),
        minPlan,
        isEnabled: true,
        isFeatured: false,
        sortOrder: models.length * 10,
        config: {},
      });
      setModelId("");
      setDisplayName("");
      setMsg("模型配置已保存并热刷新缓存");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "保存失败");
    }
  };

  const handleSeedDefaults = async () => {
    if (!session?.access_token) return;
    const res = await seedAdminDefaultModels(session.access_token);
    setMsg(`已初始化 ${res.count} 个默认模型目录`);
    await load();
  };

  const handleAddCredential = async () => {
    if (!session?.access_token || !credLabel.trim() || !credApiKey.trim()) return;
    try {
      await createAdminCredential(session.access_token, {
        provider: credProvider,
        label: credLabel.trim(),
        apiKey: credApiKey.trim(),
        baseUrl: credBaseUrl.trim() || null,
        isActive: true,
        priority: Number.parseInt(credPriority, 10) || 0,
      });
      setCredLabel("");
      setCredApiKey("");
      setCredBaseUrl("");
      setMsg("API Key 已 AES-256-GCM 加密入库并热同步到运行态");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "添加凭证失败");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">动态模型与 API Key 中心</h1>
          <p className="text-sm text-muted-foreground">
            无需改环境变量重启：在线管理 LLM / 生图 / 生视频模型上下架、积分单价与加密凭证池
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === "models" ? "default" : "outline"}
            onClick={() => setTab("models")}
          >
            <Cpu className="mr-1.5 h-3.5 w-3.5" />
            模型目录与定价 ({models.length})
          </Button>
          {hasPermission("credentials:read") && (
            <Button
              size="sm"
              variant={tab === "credentials" ? "default" : "outline"}
              onClick={() => setTab("credentials")}
            >
              <KeyRound className="mr-1.5 h-3.5 w-3.5" />
              API Key 凭证池 ({credentials.length})
            </Button>
          )}
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-border bg-muted/60 px-4 py-2 text-sm">
          {msg}
        </div>
      )}

      {tab === "models" && (
        <div className="space-y-5">
          {hasPermission("models:write") && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">新增 / 更新模型</h2>
                <Button size="sm" variant="outline" onClick={handleSeedDefaults}>
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  一键导入默认模型目录
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <input
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  placeholder="模型 ID (如 google:imagen-4)"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="展示名称"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <select
                  value={capability}
                  onChange={(e) => setCapability(e.target.value as "llm" | "image" | "video")}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="llm">LLM 对话</option>
                  <option value="image">图片生成</option>
                  <option value="video">视频生成</option>
                </select>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={creditCost}
                  onChange={(e) => setCreditCost(e.target.value)}
                  placeholder="积分/次"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center gap-3">
                <select
                  value={minPlan}
                  onChange={(e) =>
                    setMinPlan(e.target.value as "free" | "starter" | "pro" | "ultra" | "business")
                  }
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="free">最低套餐：FREE</option>
                  <option value="starter">最低套餐：STARTER</option>
                  <option value="pro">最低套餐：PRO</option>
                  <option value="ultra">最低套餐：ULTRA</option>
                  <option value="business">最低套餐：BUSINESS</option>
                </select>
                <Button size="sm" onClick={handleSaveModel}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  保存模型
                </Button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">模型名称 / ID</th>
                  <th className="px-4 py-3">能力 / 厂商</th>
                  <th className="px-4 py-3">积分单价</th>
                  <th className="px-4 py-3">最低套餐</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {models.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{m.displayName}</div>
                      <div className="text-xs font-mono text-muted-foreground">{m.id}</div>
                    </td>
                    <td className="px-4 py-3 text-xs uppercase">
                      {m.capability} · {m.provider}
                    </td>
                    <td className="px-4 py-3 font-mono">{m.creditCost}</td>
                    <td className="px-4 py-3 text-xs uppercase">{m.minPlan}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          m.isEnabled
                            ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-600"
                            : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                        }
                      >
                        {m.isEnabled ? "已启用" : "已禁用"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {hasPermission("models:write") && (
                        <div className="inline-flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              if (!session?.access_token) return;
                              await saveAdminModel(session.access_token, {
                                ...m,
                                isEnabled: !m.isEnabled,
                              });
                              await load();
                            }}
                          >
                            {m.isEnabled ? "禁用" : "启用"}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={async () => {
                              if (!session?.access_token) return;
                              await deleteAdminModel(session.access_token, m.id);
                              await load();
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "credentials" && (
        <div className="space-y-5">
          {hasPermission("credentials:write") && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h2 className="text-sm font-semibold">添加厂商 API Key（AES-256-GCM 加密存储）</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <select
                  value={credProvider}
                  onChange={(e) => setCredProvider(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  value={credLabel}
                  onChange={(e) => setCredLabel(e.target.value)}
                  placeholder="标签（如：主账号 Key）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  value={credApiKey}
                  onChange={(e) => setCredApiKey(e.target.value)}
                  placeholder="API Key 明文（保存后不再明文展示）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  value={credBaseUrl}
                  onChange={(e) => setCredBaseUrl(e.target.value)}
                  placeholder="自定义 Base URL（中转站可选）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  value={credPriority}
                  onChange={(e) => setCredPriority(e.target.value)}
                  placeholder="优先级（越大越优先）"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <Button size="sm" onClick={handleAddCredential}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                加密保存并热加载
              </Button>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">厂商 / 标签</th>
                  <th className="px-4 py-3">脱敏 Key</th>
                  <th className="px-4 py-3">Base URL</th>
                  <th className="px-4 py-3">优先级</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {credentials.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium uppercase text-xs">{c.provider}</div>
                      <div className="text-sm">{c.label}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{c.keyHint}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {c.baseUrl ?? "官方默认"}
                    </td>
                    <td className="px-4 py-3 font-mono">{c.priority}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          c.isActive
                            ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-600"
                            : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                        }
                      >
                        {c.isActive ? "生效中" : "已停用"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {hasPermission("credentials:write") && (
                        <div className="inline-flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              if (!session?.access_token) return;
                              await updateAdminCredential(session.access_token, c.id, {
                                isActive: !c.isActive,
                              });
                              await load();
                            }}
                          >
                            {c.isActive ? "停用" : "启用"}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={async () => {
                              if (!session?.access_token) return;
                              await deleteAdminCredential(session.access_token, c.id);
                              await load();
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
