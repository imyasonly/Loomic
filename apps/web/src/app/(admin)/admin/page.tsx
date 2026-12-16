"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Coins,
  Cpu,
  FolderKanban,
  Palette,
  RefreshCw,
  Users,
} from "lucide-react";
import type { AdminDashboardStats } from "@loomic/shared";

import { Button } from "@/components/ui/button";
import { fetchAdminDashboard } from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

export default function AdminDashboardPage() {
  const { session } = useAuth();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminDashboard(session.access_token);
      setStats(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [session?.access_token]);

  const maxSignup = Math.max(
    1,
    ...(stats?.recentDailySignups.map((d) => d.count) ?? [1]),
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">数据总览</h1>
          <p className="text-sm text-muted-foreground">
            平台用户、积分消耗、AI 生成任务与内容资产实时概览
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          刷新数据
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="总用户数"
          value={stats?.totalUsers ?? "—"}
          sub={`近 7 天新增 +${stats?.newUsers7d ?? 0} · 封禁 ${stats?.suspendedUsers ?? 0}`}
          icon={Users}
        />
        <KpiCard
          title="付费工作区"
          value={stats?.paidWorkspaces ?? "—"}
          sub={`全站项目总数 ${stats?.totalProjects ?? 0}`}
          icon={FolderKanban}
        />
        <KpiCard
          title="近 7 天积分消耗"
          value={stats?.creditsSpent7d ?? "—"}
          sub={`全站剩余积分池 ${(stats?.totalCreditsBalance ?? 0).toLocaleString()}`}
          icon={Coins}
        />
        <KpiCard
          title="24h 生成任务"
          value={stats?.jobsTotal24h ?? "—"}
          sub={`运行中 ${stats?.jobsRunning ?? 0} · 排队 ${stats?.jobsQueued ?? 0} · 失败 ${stats?.jobsFailed24h ?? 0}`}
          icon={stats && stats.jobsFailed24h > 0 ? AlertTriangle : Activity}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* 7-day Signup Trend */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">近 7 天每日新增注册</h2>
            <span className="text-xs text-muted-foreground">单位：人</span>
          </div>
          <div className="flex h-44 items-end gap-3 pt-4">
            {(stats?.recentDailySignups ?? []).map((item) => {
              const pct = Math.max(8, Math.round((item.count / maxSignup) * 100));
              return (
                <div key={item.date} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-xs font-medium text-foreground">
                    {item.count}
                  </span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="w-full rounded-t-md bg-primary/80 transition-all"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {item.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Platform Assets & Shortcuts */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold">运营资产状态</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Cpu className="h-4 w-4" /> 已启用动态模型
                </span>
                <span className="font-semibold">{stats?.activeModels ?? 0}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Palette className="h-4 w-4" /> 官方品牌模板
                </span>
                <span className="font-semibold">{stats?.activeBrandTemplates ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link
              href="/admin/models"
              className="rounded-lg border border-border px-3 py-2 text-center text-xs font-medium hover:bg-muted"
            >
              配置模型与 Key
            </Link>
            <Link
              href="/admin/brand-skills"
              className="rounded-lg border border-border px-3 py-2 text-center text-xs font-medium hover:bg-muted"
            >
              管理品牌模板
            </Link>
            <Link
              href="/admin/billing"
              className="rounded-lg border border-border px-3 py-2 text-center text-xs font-medium hover:bg-muted"
            >
              生成兑换码
            </Link>
            <Link
              href="/admin/system"
              className="rounded-lg border border-border px-3 py-2 text-center text-xs font-medium hover:bg-muted"
            >
              发布全站公告
            </Link>
          </div>
        </div>
      </div>

      {/* 24h Job Breakdown */}
      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">24 小时生成任务分布</h2>
        {stats && stats.recentJobBreakdown.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {stats.recentJobBreakdown.map((item) => (
              <div
                key={item.jobType}
                className="rounded-lg border border-border bg-background p-3.5 text-sm"
              >
                <div className="font-medium">{item.jobType}</div>
                <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    成功 {item.completed}
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">
                    进行中 {item.running}
                  </span>
                  <span className="text-destructive">失败 {item.failed}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">近 24 小时暂无生成任务记录。</p>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
}: {
  title: string;
  value: number | string;
  sub: string;
  icon: typeof Users;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{title}</span>
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight">
        {typeof value === "number" ? value.toLocaleString() : value}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}
