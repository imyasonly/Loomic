"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Globe,
  KeyRound,
  Loader2,
  Pencil,
  PlugZap,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { ModelCatalogItem, ProviderCredentialItem } from "@loomic/shared";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  createAdminCredential,
  deleteAdminCredential,
  deleteAdminModel,
  fetchAdminCredentials,
  fetchAdminModels,
  importModelsFromCredential,
  saveAdminModel,
  seedAdminDefaultModels,
  testAdminCredential,
  updateAdminCredential,
} from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

type Capability = "llm" | "image" | "video";
type PlanTier = "free" | "starter" | "pro" | "ultra" | "business";

const PROVIDERS = [
  { value: "google", label: "Google (Gemini / Nano Banana / Veo)" },
  { value: "openai", label: "OpenAI (GPT / GPT Image)" },
  { value: "replicate", label: "Replicate (Flux / Kling)" },
  { value: "volces", label: "火山引擎 (Seedream / 豆包)" },
  { value: "metaso", label: "秘塔 / MiniMax" },
  { value: "vertex", label: "Google Vertex AI" },
  { value: "custom", label: "自定义中转渠道" },
] as const;

const PROTOCOLS = [
  { value: "", label: "自动（跟随厂商默认协议）" },
  { value: "openai-images", label: "OpenAI 兼容生图 (/v1/images/generations · Change2Pro 全部生图通用)" },
  { value: "c2p-videos", label: "Change2Pro 统一视频 (/v1/videos · Seedance / MiniMax)" },
  { value: "grok-videos", label: "Change2Pro Grok 视频 (/v1/videos/generations)" },
  { value: "google-genai", label: "Google 原生 Gemini (/v1beta/models/...)" },
  { value: "openai", label: "OpenAI 兼容对话 (/v1/chat/completions)" },
  { value: "volces", label: "火山引擎生图协议" },
  { value: "replicate", label: "Replicate 协议" },
  { value: "metaso", label: "秘塔 / MiniMax 原生协议" },
] as const;

const GATEWAY_BASE_PRESETS = [
  { label: "Change2Pro 国际线（默认）", url: "https://gateway.change2pro.com" },
  { label: "Change2Pro 国内线", url: "https://gateway.forkc2p.com" },
] as const;

const CAPABILITY_LABELS: Record<Capability, string> = {
  llm: "LLM 对话",
  image: "图片生成",
  video: "视频生成",
};

const PLAN_LABELS: Record<PlanTier, string> = {
  free: "FREE 免费版",
  starter: "STARTER 入门版",
  pro: "PRO 专业版",
  ultra: "ULTRA 旗舰版",
  business: "BUSINESS 企业版",
};

const MODEL_PRESETS: Array<{
  label: string;
  id: string;
  displayName: string;
  capability: Capability;
  provider: string;
  creditCost: number;
  minPlan: PlanTier;
  description: string;
  upstreamModel?: string;
  apiProtocol?: string;
}> = [
  {
    label: "Nano Banana Pro (C2P 4K)",
    id: "nano-banana-pro",
    displayName: "Nano Banana Pro",
    capability: "image",
    provider: "google",
    creditCost: 15,
    minPlan: "free",
    description: "Google Nano Banana Pro 4K 生图与多图编辑",
    upstreamModel: "nano-banana-pro",
    apiProtocol: "openai-images",
  },
  {
    label: "Nano Banana 2 (C2P)",
    id: "nano-banana-2",
    displayName: "Nano Banana 2",
    capability: "image",
    provider: "google",
    creditCost: 10,
    minPlan: "free",
    description: "Google Nano Banana 2 高速 4K 生图",
    upstreamModel: "nano-banana-2",
    apiProtocol: "openai-images",
  },
  {
    label: "Nano Banana 3 (C2P)",
    id: "nano-banana-3",
    displayName: "Nano Banana 3",
    capability: "image",
    provider: "google",
    creditCost: 12,
    minPlan: "free",
    description: "Google 最新一代 Nano Banana 3 生图",
    upstreamModel: "nano-banana-3",
    apiProtocol: "openai-images",
  },
  {
    label: "GPT Image 2 (C2P)",
    id: "gpt-image-2",
    displayName: "GPT Image 2",
    capability: "image",
    provider: "openai",
    creditCost: 12,
    minPlan: "free",
    description: "OpenAI GPT Image 2 高清文字与排版生图",
    upstreamModel: "gpt-image-2",
    apiProtocol: "openai-images",
  },
  {
    label: "Seedream v5.5 (C2P)",
    id: "seedream-v5.5",
    displayName: "Seedream v5.5",
    capability: "image",
    provider: "volces",
    creditCost: 15,
    minPlan: "starter",
    description: "字节 Seedream v5.5 电影级写实生图",
    upstreamModel: "seedream-v5.5",
    apiProtocol: "openai-images",
  },
  {
    label: "Grok Imagine 2.0 (C2P)",
    id: "grok-imagine-image-2.0",
    displayName: "Grok Imagine 2.0",
    capability: "image",
    provider: "custom",
    creditCost: 12,
    minPlan: "starter",
    description: "xAI Grok Imagine 2.0 创意生图",
    upstreamModel: "grok-imagine-image-2.0",
    apiProtocol: "openai-images",
  },
  {
    label: "Seedance 2.5 (C2P 视频)",
    id: "seedance-2.5",
    displayName: "Seedance 2.5",
    capability: "video",
    provider: "volces",
    creditCost: 60,
    minPlan: "pro",
    description: "字节 Seedance 2.5 高清电影感视频生成",
    upstreamModel: "seedance-2.5",
    apiProtocol: "c2p-videos",
  },
  {
    label: "MiniMax H3 (C2P 视频)",
    id: "minimax-h3",
    displayName: "MiniMax H3",
    capability: "video",
    provider: "metaso",
    creditCost: 40,
    minPlan: "starter",
    description: "MiniMax H3 流畅商业视频生成",
    upstreamModel: "minimax-h3",
    apiProtocol: "c2p-videos",
  },
  {
    label: "Grok Video 1.5 (C2P 视频)",
    id: "grok-imagine-video-1.5",
    displayName: "Grok Video 1.5",
    capability: "video",
    provider: "custom",
    creditCost: 45,
    minPlan: "starter",
    description: "xAI Grok 1.5 文生视频 / 图生视频",
    upstreamModel: "grok-imagine-video-1.5",
    apiProtocol: "grok-videos",
  },
];

type ModelFormState = {
  isEditing: boolean;
  id: string;
  displayName: string;
  description: string;
  capability: Capability;
  provider: string;
  creditCost: string;
  minPlan: PlanTier;
  sortOrder: string;
  isEnabled: boolean;
  isFeatured: boolean;
  // Routing / relay overrides stored in model_catalog.config
  credentialId: string;
  apiProtocol: string;
  upstreamModel: string;
  baseUrl: string;
  // Video per-second / per-resolution billing stored in model_catalog.config
  billingMode: "per_call" | "per_second";
  rate480p: string;
  rate720p: string;
  rate1080p: string;
  rate2k: string;
};

type CredFormState = {
  isEditing: boolean;
  id?: string;
  provider: string;
  label: string;
  apiKey: string;
  baseUrl: string;
  priority: string;
  isActive: boolean;
};

function emptyModelForm(nextSortOrder: number): ModelFormState {
  return {
    isEditing: false,
    id: "",
    displayName: "",
    description: "",
    capability: "image",
    provider: "google",
    creditCost: "10",
    minPlan: "free",
    sortOrder: String(nextSortOrder),
    isEnabled: true,
    isFeatured: false,
    credentialId: "",
    apiProtocol: "",
    upstreamModel: "",
    baseUrl: "",
    billingMode: "per_call",
    rate480p: "",
    rate720p: "",
    rate1080p: "",
    rate2k: "",
  };
}

function modelToForm(m: ModelCatalogItem): ModelFormState {
  const cfg = (m.config ?? {}) as Record<string, unknown>;
  const rates = (cfg.resolutionRates ?? {}) as Record<string, unknown>;
  return {
    isEditing: true,
    id: m.id,
    displayName: m.displayName,
    description: m.description ?? "",
    capability: m.capability,
    provider: m.provider,
    creditCost: String(m.creditCost),
    minPlan: m.minPlan,
    sortOrder: String(m.sortOrder),
    isEnabled: m.isEnabled,
    isFeatured: m.isFeatured,
    credentialId: typeof cfg.credentialId === "string" ? cfg.credentialId : "",
    apiProtocol: typeof cfg.apiProtocol === "string" ? cfg.apiProtocol : "",
    upstreamModel: typeof cfg.upstreamModel === "string" ? cfg.upstreamModel : "",
    baseUrl: typeof cfg.baseUrl === "string" ? cfg.baseUrl : "",
    billingMode: cfg.billingMode === "per_second" ? "per_second" : "per_call",
    rate480p: typeof rates["480p"] === "number" ? String(rates["480p"]) : "",
    rate720p: typeof rates["720p"] === "number" ? String(rates["720p"]) : "",
    rate1080p: typeof rates["1080p"] === "number" ? String(rates["1080p"]) : "",
    rate2k: typeof rates["2k"] === "number" ? String(rates["2k"]) : "",
  };
}

function emptyCredForm(): CredFormState {
  return {
    isEditing: false,
    provider: "google",
    label: "",
    apiKey: "",
    baseUrl: "",
    priority: "10",
    isActive: true,
  };
}

function credToForm(c: ProviderCredentialItem): CredFormState {
  return {
    isEditing: true,
    id: c.id,
    provider: c.provider,
    label: c.label,
    apiKey: "",
    baseUrl: c.baseUrl ?? "",
    priority: String(c.priority),
    isActive: c.isActive,
  };
}

export default function AdminModelsPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [tab, setTab] = useState<"models" | "credentials">("models");
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [credentials, setCredentials] = useState<ProviderCredentialItem[]>([]);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Filters
  const [capFilter, setCapFilter] = useState<"all" | Capability>("all");
  const [search, setSearch] = useState("");

  // Modals
  const [modelForm, setModelForm] = useState<ModelFormState | null>(null);
  const [savingModel, setSavingModel] = useState(false);

  const [credForm, setCredForm] = useState<CredFormState | null>(null);
  const [savingCred, setSavingCred] = useState(false);

  // Credential connectivity test & auto-import results
  const [testingId, setTestingId] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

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

  const credMap = useMemo(
    () => new Map(credentials.map((c) => [c.id, c])),
    [credentials],
  );

  const activeProviderCredMap = useMemo(() => {
    const map = new Map<string, ProviderCredentialItem>();
    for (const c of credentials) {
      if (!c.isActive) continue;
      const existing = map.get(c.provider.toLowerCase());
      if (!existing || c.priority > existing.priority) {
        map.set(c.provider.toLowerCase(), c);
      }
    }
    return map;
  }, [credentials]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return models.filter((m) => {
      if (capFilter !== "all" && m.capability !== capFilter) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [models, capFilter, search]);

  const handleSaveModel = async () => {
    if (!session?.access_token || !modelForm) return;
    if (!modelForm.id.trim() || !modelForm.displayName.trim()) {
      setMsg({ type: "err", text: "请填写模型 ID 和展示名称" });
      return;
    }

    setSavingModel(true);
    try {
      const config: Record<string, unknown> = {};
      if (modelForm.credentialId) config.credentialId = modelForm.credentialId;
      if (modelForm.apiProtocol) config.apiProtocol = modelForm.apiProtocol;
      if (modelForm.upstreamModel.trim()) config.upstreamModel = modelForm.upstreamModel.trim();
      if (modelForm.baseUrl.trim()) config.baseUrl = modelForm.baseUrl.trim();
      if (modelForm.capability === "video") {
        config.billingMode = modelForm.billingMode;
        const resolutionRates: Record<string, number> = {};
        const r480 = Number.parseInt(modelForm.rate480p, 10);
        const r720 = Number.parseInt(modelForm.rate720p, 10);
        const r1080 = Number.parseInt(modelForm.rate1080p, 10);
        const r2k = Number.parseInt(modelForm.rate2k, 10);
        if (Number.isFinite(r480) && r480 > 0) resolutionRates["480p"] = r480;
        if (Number.isFinite(r720) && r720 > 0) resolutionRates["720p"] = r720;
        if (Number.isFinite(r1080) && r1080 > 0) resolutionRates["1080p"] = r1080;
        if (Number.isFinite(r2k) && r2k > 0) resolutionRates["2k"] = r2k;
        if (Object.keys(resolutionRates).length > 0) {
          config.resolutionRates = resolutionRates;
        }
      }

      await saveAdminModel(session.access_token, {
        id: modelForm.id.trim(),
        capability: modelForm.capability,
        provider: modelForm.provider,
        displayName: modelForm.displayName.trim(),
        description: modelForm.description.trim(),
        creditCost: Math.max(0, Number.parseInt(modelForm.creditCost, 10) || 0),
        minPlan: modelForm.minPlan,
        isEnabled: modelForm.isEnabled,
        isFeatured: modelForm.isFeatured,
        sortOrder: Number.parseInt(modelForm.sortOrder, 10) || 0,
        config,
      });
      setModelForm(null);
      setMsg({
        type: "ok",
        text: `模型「${modelForm.displayName.trim()}」已保存并热刷新缓存`,
      });
      await load();
    } catch (e) {
      setMsg({
        type: "err",
        text: e instanceof Error ? e.message : "保存模型失败",
      });
    } finally {
      setSavingModel(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (!session?.access_token) return;
    try {
      const res = await seedAdminDefaultModels(session.access_token);
      setMsg({
        type: "ok",
        text: `已导入 ${res.count} 个默认模型，点击任意行的「编辑」即可自定义单价、最低套餐和中转站路由`,
      });
      await load();
    } catch (e) {
      setMsg({
        type: "err",
        text: e instanceof Error ? e.message : "导入失败",
      });
    }
  };

  const handleSaveCredential = async () => {
    if (!session?.access_token || !credForm) return;
    if (!credForm.label.trim()) {
      setMsg({ type: "err", text: "请填写渠道标签" });
      return;
    }
    if (!credForm.isEditing && !credForm.apiKey.trim()) {
      setMsg({ type: "err", text: "新增凭证必须填写 API Key" });
      return;
    }

    setSavingCred(true);
    try {
      if (credForm.isEditing && credForm.id) {
        const patch: Record<string, unknown> = {
          label: credForm.label.trim(),
          baseUrl: credForm.baseUrl.trim() || null,
          priority: Number.parseInt(credForm.priority, 10) || 0,
          isActive: credForm.isActive,
        };
        if (credForm.apiKey.trim()) {
          patch.apiKey = credForm.apiKey.trim();
        }
        await updateAdminCredential(session.access_token, credForm.id, patch);
        setMsg({ type: "ok", text: `渠道凭证「${credForm.label.trim()}」已更新并热同步` });
      } else {
        await createAdminCredential(session.access_token, {
          provider: credForm.provider,
          label: credForm.label.trim(),
          apiKey: credForm.apiKey.trim(),
          baseUrl: credForm.baseUrl.trim() || null,
          isActive: credForm.isActive,
          priority: Number.parseInt(credForm.priority, 10) || 0,
        });
        setMsg({ type: "ok", text: "API Key 已 AES-256-GCM 加密入库并热同步到运行态" });
      }
      setCredForm(null);
      await load();
    } catch (e) {
      setMsg({
        type: "err",
        text: e instanceof Error ? e.message : "保存凭证失败",
      });
    } finally {
      setSavingCred(false);
    }
  };

  const handleTestCredential = async (id: string) => {
    if (!session?.access_token || testingId) return;
    setTestingId(id);
    try {
      const res = await testAdminCredential(session.access_token, id);
      setTestResults((prev) => ({
        ...prev,
        [id]: { ok: res.ok, message: res.message },
      }));
    } catch (e) {
      setTestResults((prev) => ({
        ...prev,
        [id]: {
          ok: false,
          message: e instanceof Error ? e.message : "测试请求失败",
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleImportModelsFromCred = async (c: ProviderCredentialItem) => {
    if (!session?.access_token || importingId) return;
    setImportingId(c.id);
    try {
      const res = await importModelsFromCredential(session.access_token, c.id);
      setMsg({
        type: "ok",
        text: `已从「${c.label}」自动同步 ${res.count} 个分组模型并绑定该凭证（${res.models.slice(0, 4).join("、")}${res.models.length > 4 ? " 等" : ""}）`,
      });
      await load();
    } catch (e) {
      setMsg({
        type: "err",
        text: e instanceof Error ? e.message : "同步分组模型失败",
      });
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">动态模型与中转站渠道中心</h1>
          <p className="text-sm text-muted-foreground">
            在线管理 LLM / 生图 / 生视频模型的定价、套餐门槛与中转站路由（支持单模型绑定独立 Base URL 与上游模型名）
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
              渠道与中转站凭证 ({credentials.length})
            </Button>
          )}
        </div>
      </div>

      {/* Feedback banner */}
      {msg && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
            msg.type === "err"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          }`}
        >
          <span>{msg.text}</span>
          <button
            type="button"
            onClick={() => setMsg(null)}
            className="ml-3 opacity-60 hover:opacity-100"
            aria-label="关闭提示"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ── Tab 1: Models ─────────────────────────────────────────────── */}
      {tab === "models" && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              {(["all", "image", "llm", "video"] as const).map((cap) => {
                const count =
                  cap === "all"
                    ? models.length
                    : models.filter((m) => m.capability === cap).length;
                return (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => setCapFilter(cap)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      capFilter === cap
                        ? "bg-foreground text-background"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {cap === "all" ? "全部" : CAPABILITY_LABELS[cap]} ({count})
                  </button>
                );
              })}

              <div className="relative ml-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索模型名称 / ID / 厂商..."
                  className="h-8 w-52 rounded-lg border border-border bg-background pl-8 pr-3 text-xs outline-none focus:border-foreground/50"
                />
              </div>
            </div>

            {hasPermission("models:write") && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={handleSeedDefaults}>
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  一键导入默认模型
                </Button>
                <Button
                  size="sm"
                  onClick={() => setModelForm(emptyModelForm((models.length + 1) * 10))}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  新增模型
                </Button>
              </div>
            )}
          </div>

          {/* Models table */}
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">模型名称 / ID</th>
                  <th className="px-4 py-3">能力 / 厂商</th>
                  <th className="px-4 py-3">路由渠道 / 中转站</th>
                  <th className="px-4 py-3">单价 / 最低套餐</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredModels.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      暂无匹配的模型配置，可点击右上角「一键导入默认模型」或「新增模型」。
                    </td>
                  </tr>
                ) : (
                  filteredModels.map((m) => {
                    const cfg = (m.config ?? {}) as Record<string, unknown>;
                    const boundCredId =
                      typeof cfg.credentialId === "string" ? cfg.credentialId : "";
                    const boundCred = boundCredId ? credMap.get(boundCredId) : undefined;
                    const fallbackCred = activeProviderCredMap.get(
                      m.provider.toLowerCase(),
                    );
                    const effectiveCred = boundCred ?? fallbackCred;
                    const customBaseUrl =
                      typeof cfg.baseUrl === "string" && cfg.baseUrl
                        ? cfg.baseUrl
                        : effectiveCred?.baseUrl;
                    const upstreamModel =
                      typeof cfg.upstreamModel === "string" ? cfg.upstreamModel : "";
                    const apiProtocol =
                      typeof cfg.apiProtocol === "string" ? cfg.apiProtocol : "";

                    return (
                      <tr key={m.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 font-medium">
                            {m.displayName}
                            {m.isFeatured && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600">
                                <Star className="h-2.5 w-2.5 fill-current" />
                                推荐
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-muted-foreground">
                            {m.id}
                          </div>
                          {m.description && (
                            <div className="mt-0.5 max-w-xs truncate text-xs text-muted-foreground/80">
                              {m.description}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium">
                              {CAPABILITY_LABELS[m.capability]}
                            </span>
                            <span className="text-xs uppercase text-muted-foreground">
                              {m.provider}
                            </span>
                          </div>
                          {apiProtocol && (
                            <div className="mt-1 text-[11px] text-muted-foreground">
                              协议: {apiProtocol}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 text-xs">
                            {effectiveCred ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : (
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            )}
                            <span className="font-medium">
                              {boundCred
                                ? `指定：${boundCred.label}`
                                : fallbackCred
                                  ? `默认：${fallbackCred.label}`
                                  : "未配置凭证（走环境变量）"}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Globe className="h-3 w-3 shrink-0 opacity-60" />
                            <span className="max-w-[220px] truncate font-mono">
                              {customBaseUrl || "官方默认地址"}
                            </span>
                          </div>
                          {upstreamModel && (
                            <div className="mt-0.5 text-[11px] font-mono text-muted-foreground">
                              上游名: {upstreamModel}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-mono text-sm font-medium">
                            {m.creditCost} 积分
                            {m.capability === "video" && cfg.billingMode === "per_second"
                              ? "/秒"
                              : "/次"}
                          </div>
                          {m.capability === "video" &&
                            cfg.resolutionRates &&
                            typeof cfg.resolutionRates === "object" && (
                              <div className="mt-0.5 text-[10px] font-mono text-muted-foreground">
                                {Object.entries(
                                  cfg.resolutionRates as Record<string, number>,
                                )
                                  .map(([res, cost]) => `${res}:${cost}`)
                                  .join(" · ")}
                              </div>
                            )}
                          <div className="mt-0.5 text-[11px] uppercase text-muted-foreground">
                            最低：{m.minPlan}
                          </div>
                        </td>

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
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setModelForm(modelToForm(m))}
                              >
                                <Pencil className="mr-1 h-3 w-3" />
                                编辑
                              </Button>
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
                                aria-label={`删除 ${m.displayName}`}
                                onClick={async () => {
                                  if (!session?.access_token) return;
                                  if (!window.confirm(`确认删除模型「${m.displayName}」吗？`)) {
                                    return;
                                  }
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
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Tab 2: Credentials ────────────────────────────────────────── */}
      {tab === "credentials" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
            <div className="text-sm text-muted-foreground">
              支持为同一个厂商添加多条官方或中转站凭证（例如为 Google Nano Banana 单独建一条中转站凭证），再在「模型目录」中按模型绑定。所有 API Key 均经 AES-256-GCM 加密存储。
            </div>
            {hasPermission("credentials:write") && (
              <Button size="sm" onClick={() => setCredForm(emptyCredForm())}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                添加渠道 / 中转站凭证
              </Button>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">厂商 / 标签</th>
                  <th className="px-4 py-3">脱敏 Key</th>
                  <th className="px-4 py-3">Base URL（中转站地址）</th>
                  <th className="px-4 py-3">优先级</th>
                  <th className="px-4 py-3">状态 / 连通性</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {credentials.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      暂无加密凭证，请点击右上角「添加渠道 / 中转站凭证」。
                    </td>
                  </tr>
                ) : (
                  credentials.map((c) => {
                    const testRes = testResults[c.id];
                    return (
                      <tr key={c.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <div className="text-xs font-medium uppercase text-muted-foreground">
                            {c.provider}
                          </div>
                          <div className="font-medium">{c.label}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{c.keyHint}</td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                          {c.baseUrl || "官方默认"}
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
                          {testRes && (
                            <div
                              className={`mt-1 max-w-[240px] truncate text-[11px] ${
                                testRes.ok
                                  ? "text-emerald-600"
                                  : "text-destructive"
                              }`}
                              title={testRes.message}
                            >
                              {testRes.message}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={testingId === c.id}
                              onClick={() => void handleTestCredential(c.id)}
                            >
                              {testingId === c.id ? (
                                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                              ) : (
                                <PlugZap className="mr-1 h-3 w-3" />
                              )}
                              测通
                            </Button>
                            {hasPermission("models:write") && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={importingId === c.id}
                                onClick={() => void handleImportModelsFromCred(c)}
                                title="拉取该 Key 分组下的 /v1/models 并一键导入绑定"
                              >
                                {importingId === c.id ? (
                                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                ) : (
                                  <Download className="mr-1 h-3 w-3" />
                                )}
                                同步模型
                              </Button>
                            )}
                            {hasPermission("credentials:write") && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setCredForm(credToForm(c))}
                                >
                                  <Pencil className="mr-1 h-3 w-3" />
                                  编辑
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    if (!session?.access_token) return;
                                    await updateAdminCredential(
                                      session.access_token,
                                      c.id,
                                      { isActive: !c.isActive },
                                    );
                                    await load();
                                  }}
                                >
                                  {c.isActive ? "停用" : "启用"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  aria-label={`删除 ${c.label}`}
                                  onClick={async () => {
                                    if (!session?.access_token) return;
                                    if (!window.confirm(`确认删除凭证「${c.label}」吗？`)) {
                                      return;
                                    }
                                    await deleteAdminCredential(session.access_token, c.id);
                                    await load();
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modal: Create / Edit Model ────────────────────────────────── */}
      {modelForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {modelForm.isEditing ? `编辑模型：${modelForm.displayName}` : "新增模型"}
              </h2>
              <button
                type="button"
                onClick={() => setModelForm(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
                aria-label="关闭弹窗"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick presets when creating */}
            {!modelForm.isEditing && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">
                  快捷预设模板（点击一键填充）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MODEL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setModelForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                id: preset.id,
                                displayName: preset.displayName,
                                capability: preset.capability,
                                provider: preset.provider,
                                creditCost: String(preset.creditCost),
                                minPlan: preset.minPlan,
                                description: preset.description,
                                upstreamModel: preset.upstreamModel ?? "",
                                apiProtocol: preset.apiProtocol ?? "",
                              }
                            : prev,
                        )
                      }
                      className="rounded-full border border-border bg-muted/50 px-2.5 py-1 text-xs hover:bg-muted"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Basic fields */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">模型 ID *</span>
                <input
                  value={modelForm.id}
                  disabled={modelForm.isEditing}
                  onChange={(e) => setModelForm({ ...modelForm, id: e.target.value })}
                  placeholder="如 google-official/gemini-3-pro-image-preview"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono disabled:opacity-60"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">展示名称 *</span>
                <input
                  value={modelForm.displayName}
                  onChange={(e) =>
                    setModelForm({ ...modelForm, displayName: e.target.value })
                  }
                  placeholder="如 Nano Banana Pro"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">能力类型</span>
                <select
                  value={modelForm.capability}
                  onChange={(e) =>
                    setModelForm({
                      ...modelForm,
                      capability: e.target.value as Capability,
                    })
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="image">图片生成</option>
                  <option value="llm">LLM 对话</option>
                  <option value="video">视频生成</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">所属厂商</span>
                <select
                  value={modelForm.provider}
                  onChange={(e) =>
                    setModelForm({ ...modelForm, provider: e.target.value })
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">积分单价（积分/次）</span>
                <input
                  type="number"
                  min={0}
                  value={modelForm.creditCost}
                  onChange={(e) =>
                    setModelForm({ ...modelForm, creditCost: e.target.value })
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">最低可用套餐</span>
                <select
                  value={modelForm.minPlan}
                  onChange={(e) =>
                    setModelForm({
                      ...modelForm,
                      minPlan: e.target.value as PlanTier,
                    })
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {(Object.keys(PLAN_LABELS) as PlanTier[]).map((plan) => (
                    <option key={plan} value={plan}>
                      {PLAN_LABELS[plan]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">排序权重（越小越靠前）</span>
                <input
                  type="number"
                  value={modelForm.sortOrder}
                  onChange={(e) =>
                    setModelForm({ ...modelForm, sortOrder: e.target.value })
                  }
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
              </label>

              <div className="flex items-end gap-4 pb-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={modelForm.isEnabled}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, isEnabled: e.target.checked })
                    }
                  />
                  <span>立即启用</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={modelForm.isFeatured}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, isFeatured: e.target.checked })
                    }
                  />
                  <span>标记推荐</span>
                </label>
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-muted-foreground">模型简介（展示给用户）</span>
              <input
                value={modelForm.description}
                onChange={(e) =>
                  setModelForm({ ...modelForm, description: e.target.value })
                }
                placeholder="一句话介绍该模型的特点与适用场景"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            {/* Video per-second / per-resolution pricing */}
            {modelForm.capability === "video" && (
              <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
                <div>
                  <div className="text-xs font-semibold">视频按画质与时长计费（1元 = 10积分）</div>
                  <p className="text-[11px] text-muted-foreground">
                    按秒计费时实际扣费 = 对应画质单价 × 视频秒数；按次计费时直接扣对应画质单价。
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-5">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">计费方式</span>
                    <select
                      value={modelForm.billingMode}
                      onChange={(e) =>
                        setModelForm({
                          ...modelForm,
                          billingMode: e.target.value as "per_call" | "per_second",
                        })
                      }
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs"
                    >
                      <option value="per_second">按秒计费</option>
                      <option value="per_call">按次计费</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">480p 积分</span>
                    <input
                      type="number"
                      min={0}
                      value={modelForm.rate480p}
                      onChange={(e) => setModelForm({ ...modelForm, rate480p: e.target.value })}
                      placeholder="选填"
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">720p 积分</span>
                    <input
                      type="number"
                      min={0}
                      value={modelForm.rate720p}
                      onChange={(e) => setModelForm({ ...modelForm, rate720p: e.target.value })}
                      placeholder="选填"
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">1080p 积分</span>
                    <input
                      type="number"
                      min={0}
                      value={modelForm.rate1080p}
                      onChange={(e) => setModelForm({ ...modelForm, rate1080p: e.target.value })}
                      placeholder="选填"
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-muted-foreground">2K 积分</span>
                    <input
                      type="number"
                      min={0}
                      value={modelForm.rate2k}
                      onChange={(e) => setModelForm({ ...modelForm, rate2k: e.target.value })}
                      placeholder="选填"
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-mono"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Relay / routing section */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
              <div>
                <div className="text-xs font-semibold">中转站与路由配置（可选，按模型独立生效）</div>
                <p className="text-[11px] text-muted-foreground">
                  例如：虽然生图模型是 Google Nano Banana，但你可以直接绑定某条中转站凭证、切换接口协议或自定义上游模型名。
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">绑定渠道凭证</span>
                  <select
                    value={modelForm.credentialId}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, credentialId: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    <option value="">自动匹配同厂商最高优先级凭证</option>
                    {credentials.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.provider.toUpperCase()}] {c.label}
                        {c.baseUrl ? ` — ${c.baseUrl}` : " (官方)"}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">接口协议</span>
                  <select
                    value={modelForm.apiProtocol}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, apiProtocol: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    {PROTOCOLS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">上游实际模型名（中转站映射）</span>
                  <input
                    value={modelForm.upstreamModel}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, upstreamModel: e.target.value })
                    }
                    placeholder="留空则默认使用模型 ID（如 nano-banana-pro）"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">单模型覆盖 Base URL</span>
                  <input
                    value={modelForm.baseUrl}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, baseUrl: e.target.value })
                    }
                    placeholder="留空则继承所选凭证的 Base URL"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setModelForm(null)} disabled={savingModel}>
                取消
              </Button>
              <Button onClick={handleSaveModel} disabled={savingModel}>
                {savingModel && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                保存配置
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Create / Edit Credential ───────────────────────────── */}
      {credForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {credForm.isEditing ? `编辑凭证：${credForm.label}` : "添加渠道 / 中转站凭证"}
              </h2>
              <button
                type="button"
                onClick={() => setCredForm(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
                aria-label="关闭弹窗"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">渠道厂商</span>
                <select
                  value={credForm.provider}
                  disabled={credForm.isEditing}
                  onChange={(e) => setCredForm({ ...credForm, provider: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-60"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">渠道标签 *</span>
                <input
                  value={credForm.label}
                  onChange={(e) => setCredForm({ ...credForm, label: e.target.value })}
                  placeholder="如：中转站 A - Nano Banana 专用"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">
                  {credForm.isEditing
                    ? "新 API Key（留空则保持原加密 Key 不变）"
                    : "API Key 明文 *（AES-256-GCM 加密入库）"}
                </span>
                <input
                  type="password"
                  value={credForm.apiKey}
                  onChange={(e) => setCredForm({ ...credForm, apiKey: e.target.value })}
                  placeholder={credForm.isEditing ? "不修改请留空" : "sk-... 或 AIza..."}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-muted-foreground">
                  自定义 Base URL（中转站必填，官方直连留空）
                </span>
                <input
                  value={credForm.baseUrl}
                  onChange={(e) => setCredForm({ ...credForm, baseUrl: e.target.value })}
                  placeholder="如：https://gateway.change2pro.com 或 https://gateway.forkc2p.com"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {GATEWAY_BASE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCredForm({ ...credForm, baseUrl: preset.url })}
                      className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-muted-foreground">优先级（越大越优先）</span>
                  <input
                    type="number"
                    value={credForm.priority}
                    onChange={(e) =>
                      setCredForm({ ...credForm, priority: e.target.value })
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </label>

                <label className="flex cursor-pointer items-end gap-2 pb-2 text-xs">
                  <input
                    type="checkbox"
                    checked={credForm.isActive}
                    onChange={(e) =>
                      setCredForm({ ...credForm, isActive: e.target.checked })
                    }
                  />
                  <span>保存后立即生效</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCredForm(null)} disabled={savingCred}>
                取消
              </Button>
              <Button onClick={handleSaveCredential} disabled={savingCred}>
                {savingCred && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                加密保存并热加载
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
