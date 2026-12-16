"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Plus, Ticket, Upload } from "lucide-react";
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
import { useAuth } from "@/lib/auth-context";

export default function AdminBillingPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [tab, setTab] = useState<"promo" | "ledger">("promo");
  const [promoCodes, setPromoCodes] = useState<PromoCodeItem[]>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [txType, setTxType] = useState("all");
  const [msg, setMsg] = useState<string | null>(null);

  // Create promo form
  const [prefix, setPrefix] = useState("RIFF");
  const [count, setCount] = useState("10");
  const [credits, setCredits] = useState("1000");
  const [maxUses, setMaxUses] = useState("1");
  const [note, setNote] = useState("");
  const [lastCreatedCodes, setLastCreatedCodes] = useState<string[]>([]);

  // 16688 Open API sync form
  const [syncOpen, setSyncOpen] = useState(false);
  const [c16688AppId, setC16688AppId] = useState("");
  const [c16688Secret, setC16688Secret] = useState("");
  const [c16688GoodsNo, setC16688GoodsNo] = useState("");
  const [syncing16688, setSyncing16688] = useState(false);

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

  const handleCreatePromos = async () => {
    if (!session?.access_token) return;
    try {
      const res = await createAdminPromoCodes(session.access_token, {
        prefix: prefix.trim() || "LOOM",
        count: Math.max(1, Number.parseInt(count, 10) || 1),
        credits: Math.max(1, Number.parseInt(credits, 10) || 100),
        maxUses: Math.max(1, Number.parseInt(maxUses, 10) || 1),
        note: note.trim() || undefined,
      });
      const created = res.promoCodes
        .map((r) => String(r.code ?? ""))
        .filter(Boolean);
      setLastCreatedCodes(created);
      setMsg(`成功生成 ${created.length} 个兑换码，可直接复制或一键同步上传到 16688 店铺库存`);
      setNote("");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "生成失败");
    }
  };

  const handleSync16688 = async () => {
    if (!session?.access_token || syncing16688) return;
    const codesToSync =
      lastCreatedCodes.length > 0
        ? lastCreatedCodes
        : promoCodes
            .filter((p) => p.isActive && p.usedCount < p.maxUses)
            .map((p) => p.code);

    if (codesToSync.length === 0) {
      setMsg("没有可同步的未使用兑换码，请先批量生成。");
      return;
    }
    setSyncing16688(true);
    try {
      const res = await syncAdminPromoCodesTo16688(session.access_token, {
        appId: c16688AppId.trim(),
        appSecret: c16688Secret.trim(),
        goodsNo: c16688GoodsNo.trim(),
        codes: codesToSync,
      });
      setMsg(
        `16688 补货成功：实际导入 ${res.importCount} 张（重复跳过 ${res.stockDupCount} 张）${
          res.availableQuantity !== null ? `，当前商品可售库存 ${res.availableQuantity} 张` : ""
        }`,
      );
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "同步至 16688 失败");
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">积分流水与兑换码营销</h1>
          <p className="text-sm text-muted-foreground">
            批量发放活动积分兑换码、核查全站积分扣费与退款流水
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === "promo" ? "default" : "outline"}
            onClick={() => setTab("promo")}
          >
            <Ticket className="mr-1.5 h-3.5 w-3.5" />
            兑换码管理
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

      {msg && (
        <div className="rounded-lg border border-border bg-muted/60 px-4 py-2 text-sm">
          {msg}
        </div>
      )}

      {tab === "promo" && (
        <div className="space-y-5">
          {hasPermission("promo:write") && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="mb-3 text-sm font-semibold">批量生成兑换码</h2>
              <div className="grid gap-3 sm:grid-cols-5">
                <input
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="前缀如 BRAND"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                  placeholder="生成数量 (1-50)"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                  placeholder="面额积分"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  placeholder="单码可用次数"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="活动备注"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={handleCreatePromos}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  生成兑换码
                </Button>
                {lastCreatedCodes.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard.writeText(lastCreatedCodes.join("\n"));
                      setMsg(`已复制本次生成的 ${lastCreatedCodes.length} 个兑换码（每行一个，可直接粘贴到 16688 后台）`);
                    }}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    复制本次 {lastCreatedCodes.length} 个卡密
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSyncOpen((v) => !v)}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  {syncOpen ? "收起 16688 自动补货" : "16688 API 一键补货"}
                </Button>
              </div>

              {syncOpen && (
                <div className="mt-4 rounded-lg border border-border bg-muted/30 p-4 space-y-3">
                  <div className="text-xs text-muted-foreground">
                    调用 16688 Open API（<code>/openApi/stockSecretBatch/add</code>）直接上传
                    {lastCreatedCodes.length > 0
                      ? `本次生成的 ${lastCreatedCodes.length} 张卡密`
                      : "当前所有未使用的有效卡密"}
                    到对应商品库存：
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
                      placeholder="16688 app_secret"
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
                    disabled={syncing16688 || !c16688AppId.trim() || !c16688Secret.trim() || !c16688GoodsNo.trim()}
                    onClick={() => void handleSync16688()}
                  >
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                    {syncing16688 ? "上传中..." : "立即推送至 16688 库存"}
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">兑换码</th>
                  <th className="px-4 py-3">积分面额</th>
                  <th className="px-4 py-3">核销进度</th>
                  <th className="px-4 py-3">备注</th>
                  <th className="px-4 py-3">状态</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {promoCodes.map((p) => (
                  <tr key={p.code}>
                    <td className="px-4 py-3 font-mono font-semibold">{p.code}</td>
                    <td className="px-4 py-3">+{p.credits}</td>
                    <td className="px-4 py-3">
                      {p.usedCount} / {p.maxUses}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {p.note ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          p.isActive
                            ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-600"
                            : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                        }
                      >
                        {p.isActive ? "生效中" : "已停用"}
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
                ))}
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
              <option value="subscription_grant">订阅发放</option>
              <option value="daily_grant">每日领取</option>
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
