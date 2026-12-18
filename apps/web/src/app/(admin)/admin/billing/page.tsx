"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Search,
  Ticket,
  Upload,
  X,
} from "lucide-react";
import type { PromoCodeItem } from "@loomic/shared";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  createAdminPromoCodes,
  fetchAdminPromoCodes,
  fetchAdminTransactions,
  syncAdminPromoCodesTo16688,
  toggleAdminPromoCode,
} from "@/lib/admin-api";
import { DEFAULT_CREDIT_SHOP_URL } from "@/lib/credits-api";
import { useAuth } from "@/lib/auth-context";

/** 1 元 = 10 积分 快捷面额预设 */
const CREDIT_PRESETS = [
  { cny: 10, credits: 100, prefix: "RW10" },
  { cny: 30, credits: 300, prefix: "RW30" },
  { cny: 50, credits: 500, prefix: "RW50" },
  { cny: 100, credits: 1000, prefix: "RW100" },
  { cny: 200, credits: 2000, prefix: "RW200" },
  { cny: 500, credits: 5000, prefix: "RW500" },
] as const;

type StatusFilter = "all" | "available" | "exhausted" | "inactive";

const LS_16688_APP_ID = "rw_admin_16688_app_id";
const LS_16688_GOODS_NO = "rw_admin_16688_goods_no";

function exportTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminBillingPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [tab, setTab] = useState<"promo" | "ledger">("promo");
  const [promoCodes, setPromoCodes] = useState<PromoCodeItem[]>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [txType, setTxType] = useState("all");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Create promo form
  const [prefix, setPrefix] = useState("RW100");
  const [count, setCount] = useState("10");
  const [credits, setCredits] = useState("1000");
  const [maxUses, setMaxUses] = useState("1");
  const [note, setNote] = useState("16688 商城 ¥100 卡密");
  const [creating, setCreating] = useState(false);
  const [lastCreatedCodes, setLastCreatedCodes] = useState<string[]>([]);

  // Filter & search
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // 16688 Open API sync form (remember non-secret appId & goodsNo in localStorage)
  const [syncOpen, setSyncOpen] = useState(false);
  const [c16688AppId, setC16688AppId] = useState("");
  const [c16688Secret, setC16688Secret] = useState("");
  const [c16688GoodsNo, setC16688GoodsNo] = useState("");
  const [syncing16688, setSyncing16688] = useState(false);

  useEffect(() => {
    try {
      setC16688AppId(localStorage.getItem(LS_16688_APP_ID) ?? "");
      setC16688GoodsNo(localStorage.getItem(LS_16688_GOODS_NO) ?? "");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    const [pRes, tRes] = await Promise.all([
      fetchAdminPromoCodes(session.access_token).catch(() => ({ promoCodes: [] })),
      fetchAdminTransactions(session.access_token, txType).catch(() => ({ transactions: [] })),
    ]);
    setPromoCodes(pRes.promoCodes);
    setTransactions(tRes.transactions);
  }, [session?.access_token, txType]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    let available = 0;
    let exhausted = 0;
    let inactive = 0;
    let totalRedeemed = 0;
    for (const p of promoCodes) {
      totalRedeemed += p.usedCount;
      if (!p.isActive) inactive++;
      else if (p.usedCount >= p.maxUses) exhausted++;
      else available++;
    }
    return { total: promoCodes.length, available, exhausted, inactive, totalRedeemed };
  }, [promoCodes]);

  const filteredPromos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return promoCodes.filter((p) => {
      if (statusFilter === "available" && (!p.isActive || p.usedCount >= p.maxUses)) {
        return false;
      }
      if (statusFilter === "exhausted" && (!p.isActive || p.usedCount < p.maxUses)) {
        return false;
      }
      if (statusFilter === "inactive" && p.isActive) {
        return false;
      }
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        (p.note ?? "").toLowerCase().includes(q) ||
        String(p.credits).includes(q)
      );
    });
  }, [promoCodes, statusFilter, search]);

  const parsedCredits = Math.max(0, Number.parseInt(credits, 10) || 0);
  const parsedCount = Math.max(1, Math.min(50, Number.parseInt(count, 10) || 1));

  const copySingle = (code: string) => {
    void navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((cur) => (cur === code ? null : cur)), 1500);
  };

  const handleCreatePromos = async () => {
    if (!session?.access_token || creating) return;
    setCreating(true);
    setMsg(null);
    try {
      const res = await createAdminPromoCodes(session.access_token, {
        prefix: prefix.trim() || "RIFF",
        count: parsedCount,
        credits: Math.max(1, parsedCredits || 100),
        maxUses: Math.max(1, Number.parseInt(maxUses, 10) || 1),
        note: note.trim() || undefined,
      });
      const created = res.promoCodes
        .map((r) => String(r.code ?? ""))
        .filter(Boolean);
      setLastCreatedCodes(created);
      setMsg({
        type: "ok",
        text: `成功生成 ${created.length} 张兑换码（单张 ${parsedCredits} 积分 ≈ ¥${(parsedCredits / 10).toFixed(1)}），可在下方一键复制、导出 TXT 或直推 16688 库存`,
      });
      await load();
    } catch (e) {
      setMsg({ type: "err", text: e instanceof Error ? e.message : "生成失败" });
    } finally {
      setCreating(false);
    }
  };

  const handleSync16688 = async () => {
    if (!session?.access_token || syncing16688) return;
    const codesToSync =
      lastCreatedCodes.length > 0
        ? lastCreatedCodes
        : filteredPromos
            .filter((p) => p.isActive && p.usedCount < p.maxUses)
            .map((p) => p.code);

    if (codesToSync.length === 0) {
      setMsg({ type: "err", text: "没有可同步的未使用兑换码，请先批量生成。" });
      return;
    }

    try {
      localStorage.setItem(LS_16688_APP_ID, c16688AppId.trim());
      localStorage.setItem(LS_16688_GOODS_NO, c16688GoodsNo.trim());
    } catch {
      // Ignore
    }

    setSyncing16688(true);
    try {
      const res = await syncAdminPromoCodesTo16688(session.access_token, {
        appId: c16688AppId.trim(),
        appSecret: c16688Secret.trim(),
        goodsNo: c16688GoodsNo.trim(),
        codes: codesToSync,
      });
      setMsg({
        type: "ok",
        text: `16688 补货成功：实际导入 ${res.importCount} 张（重复跳过 ${res.stockDupCount} 张）${
          res.availableQuantity !== null
            ? `，当前商品可售库存 ${res.availableQuantity} 张`
            : ""
        }`,
      });
    } catch (e) {
      setMsg({
        type: "err",
        text: e instanceof Error ? e.message : "同步至 16688 失败",
      });
    } finally {
      setSyncing16688(false);
    }
  };

  const handleTogglePromo = async (item: PromoCodeItem) => {
    if (!session?.access_token) return;
    await toggleAdminPromoCode(session.access_token, item.code, !item.isActive);
    await load();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">积分流水与 16688 兑换码中心</h1>
          <p className="text-sm text-muted-foreground">
            当前积分汇率基准：<span className="font-medium text-foreground">¥1 = 10 积分</span> · 批量制卡、导出 TXT 或通过 Open API 直推 16688 店铺库存
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={DEFAULT_CREDIT_SHOP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            打开 16688 店铺
          </a>
          <Button
            size="sm"
            variant={tab === "promo" ? "default" : "outline"}
            onClick={() => setTab("promo")}
          >
            <Ticket className="mr-1.5 h-3.5 w-3.5" />
            兑换码管理 ({stats.total})
          </Button>
          <Button
            size="sm"
            variant={tab === "ledger" ? "default" : "outline"}
            onClick={() => setTab("ledger")}
          >
            全站积分流水
          </Button>
        </div>
      </div>

      {/* Feedback */}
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

      {tab === "promo" && (
        <div className="space-y-5">
          {/* Summary cards */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-card px-4 py-3">
              <div className="text-xs text-muted-foreground">待核销库存</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-600">
                {stats.available}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card px-4 py-3">
              <div className="text-xs text-muted-foreground">累计核销次数</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{stats.totalRedeemed}</div>
            </div>
            <div className="rounded-xl border border-border bg-card px-4 py-3">
              <div className="text-xs text-muted-foreground">已领完卡密</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-muted-foreground">
                {stats.exhausted}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card px-4 py-3">
              <div className="text-xs text-muted-foreground">已停用卡密</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-muted-foreground">
                {stats.inactive}
              </div>
            </div>
          </div>

          {/* Batch generator */}
          {hasPermission("promo:write") && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">批量生成积分卡密</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">快捷面额（1:10）：</span>
                  {CREDIT_PRESETS.map((preset) => (
                    <button
                      key={preset.credits}
                      type="button"
                      onClick={() => {
                        setCredits(String(preset.credits));
                        setPrefix(preset.prefix);
                        setNote(`16688 商城 ¥${preset.cny} 卡密`);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                        parsedCredits === preset.credits
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      ¥{preset.cny}（{preset.credits}分）
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-5">
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">卡密前缀</span>
                  <input
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                    placeholder="如 RW100"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono uppercase"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">生成数量（1-50）</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={count}
                    onChange={(e) => setCount(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">
                    单张积分（≈ ¥{(parsedCredits / 10).toFixed(1)}）
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={credits}
                    onChange={(e) => setCredits(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">单码可用次数</span>
                  <input
                    type="number"
                    min={1}
                    value={maxUses}
                    onChange={(e) => setMaxUses(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">批次备注</span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="如 16688 商城 ¥100 卡密"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={handleCreatePromos} disabled={creating}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  {creating
                    ? "生成中..."
                    : `生成 ${parsedCount} 张（总计 ${(parsedCount * parsedCredits).toLocaleString()} 积分 ≈ ¥${((parsedCount * parsedCredits) / 10).toFixed(0)}）`}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSyncOpen((v) => !v)}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  {syncOpen ? "收起 16688 API 补货" : "16688 API 一键补货"}
                </Button>
              </div>

              {/* Newly generated codes quick box */}
              {lastCreatedCodes.length > 0 && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      本次新生成 {lastCreatedCodes.length} 张卡密（每行 1 张，可直接粘贴进 16688 后台）：
                    </span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void navigator.clipboard.writeText(lastCreatedCodes.join("\n"));
                          setMsg({
                            type: "ok",
                            text: `已复制本次 ${lastCreatedCodes.length} 张卡密到剪贴板`,
                          });
                        }}
                      >
                        <Copy className="mr-1 h-3 w-3" />
                        一键复制
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          exportTextFile(
                            `16688-cards-${prefix}-${Date.now()}.txt`,
                            lastCreatedCodes.join("\n"),
                          )
                        }
                      >
                        <Download className="mr-1 h-3 w-3" />
                        导出 TXT
                      </Button>
                    </div>
                  </div>
                  <pre className="max-h-28 overflow-y-auto rounded-lg border border-border bg-background p-2.5 font-mono text-xs select-all">
                    {lastCreatedCodes.join("\n")}
                  </pre>
                </div>
              )}

              {/* 16688 Open API sync panel */}
              {syncOpen && (
                <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
                  <div className="text-xs text-muted-foreground">
                    将
                    <span className="mx-1 font-medium text-foreground">
                      {lastCreatedCodes.length > 0
                        ? `本次生成的 ${lastCreatedCodes.length} 张卡密`
                        : `当前筛选出的 ${filteredPromos.filter((p) => p.isActive && p.usedCount < p.maxUses).length} 张未使用卡密`}
                    </span>
                    通过 16688 Open API（<code>/openApi/stockSecretBatch/add</code>）直接上传至对应商品库存（app_id 与商品编号会自动记忆）：
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      value={c16688AppId}
                      onChange={(e) => setC16688AppId(e.target.value)}
                      placeholder="16688 app_id"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                    />
                    <input
                      type="password"
                      value={c16688Secret}
                      onChange={(e) => setC16688Secret(e.target.value)}
                      placeholder="16688 app_secret（仅本次内存使用）"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                    />
                    <input
                      value={c16688GoodsNo}
                      onChange={(e) => setC16688GoodsNo(e.target.value)}
                      placeholder="商品编号 goods_no（如 G10001）"
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <Button
                    size="sm"
                    disabled={
                      syncing16688 ||
                      !c16688AppId.trim() ||
                      !c16688Secret.trim() ||
                      !c16688GoodsNo.trim()
                    }
                    onClick={() => void handleSync16688()}
                  >
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                    {syncing16688 ? "上传中..." : "立即推送至 16688 库存"}
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Filter & batch export toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: `全部 (${stats.total})` },
                  { id: "available", label: `可使用 (${stats.available})` },
                  { id: "exhausted", label: `已用完 (${stats.exhausted})` },
                  { id: "inactive", label: `已停用 (${stats.inactive})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    statusFilter === item.id
                      ? "bg-foreground text-background"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <div className="relative ml-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索卡密 / 备注 / 积分..."
                  className="h-8 w-48 rounded-lg border border-border bg-background pl-8 pr-3 text-xs outline-none focus:border-foreground/50"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={filteredPromos.length === 0}
                onClick={() => {
                  const list = filteredPromos.map((p) => p.code);
                  void navigator.clipboard.writeText(list.join("\n"));
                  setMsg({
                    type: "ok",
                    text: `已复制当前列表的 ${list.length} 张卡密（每行 1 张）`,
                  });
                }}
              >
                <Copy className="mr-1 h-3 w-3" />
                复制当前列表 ({filteredPromos.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={filteredPromos.length === 0}
                onClick={() =>
                  exportTextFile(
                    `promo-codes-${statusFilter}-${Date.now()}.txt`,
                    filteredPromos.map((p) => p.code).join("\n"),
                  )
                }
              >
                <Download className="mr-1 h-3 w-3" />
                导出 TXT
              </Button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">兑换码</th>
                  <th className="px-4 py-3">积分面额（折合人民币）</th>
                  <th className="px-4 py-3">核销进度</th>
                  <th className="px-4 py-3">备注</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPromos.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      暂无符合条件的兑换码。
                    </td>
                  </tr>
                ) : (
                  filteredPromos.map((p) => {
                    const isExhausted = p.usedCount >= p.maxUses;
                    return (
                      <tr key={p.code} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-1.5 font-mono font-semibold">
                            <span>{p.code}</span>
                            <button
                              type="button"
                              onClick={() => copySingle(p.code)}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title="复制兑换码"
                              aria-label={`复制 ${p.code}`}
                            >
                              {copiedCode === p.code ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono font-medium">+{p.credits.toLocaleString()}</span>
                          <span className="ml-1.5 text-xs text-muted-foreground">
                            (≈ ¥{(p.credits / 10).toFixed(1)})
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {p.usedCount} / {p.maxUses}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {p.note ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              !p.isActive
                                ? "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                                : isExhausted
                                  ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-600"
                                  : "rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-600"
                            }
                          >
                            {!p.isActive ? "已停用" : isExhausted ? "已用完" : "可使用"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {hasPermission("promo:write") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleTogglePromo(p)}
                            >
                              {p.isActive ? "停用" : "启用"}
                            </Button>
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

      {tab === "ledger" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="all">全部流水类型</option>
              <option value="generation_deduct">生成扣费</option>
              <option value="generation_refund">失败退款</option>
              <option value="admin_adjustment">管理员调账</option>
              <option value="bonus">奖励/兑换码</option>
              <option value="purchase">购买积分（支付宝）</option>
              <option value="subscription_grant">订阅发放</option>
              <option value="daily_grant">每日签到</option>
            </select>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">时间</th>
                  <th className="px-4 py-3">类型</th>
                  <th className="px-4 py-3">变动</th>
                  <th className="px-4 py-3">余额</th>
                  <th className="px-4 py-3">说明</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {transactions.map((t) => (
                  <tr key={String(t.id)}>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {String(t.created_at ?? "").slice(0, 19).replace("T", " ")}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono">
                      {String(t.transaction_type)}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-mono font-semibold ${
                        Number(t.amount) >= 0 ? "text-emerald-600" : "text-destructive"
                      }`}
                    >
                      {Number(t.amount) >= 0 ? `+${t.amount}` : String(t.amount)}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{String(t.balance_after)}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {String(t.description ?? "—")}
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
