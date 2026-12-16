"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Cpu,
  CreditCard,
  LayoutDashboard,
  LayoutTemplate,
  Palette,
  Settings2,
  Users,
} from "lucide-react";
import type { AdminPermission } from "@loomic/shared";

import { RiffWaveLogo } from "@/components/icons/loomic-logo";
import { LoadingScreen } from "@/components/loading-screen";
import { usePlatformRole } from "@/hooks/use-platform-role";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

interface AdminNavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission?: AdminPermission;
  exact?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { href: "/admin", label: "数据总览", icon: LayoutDashboard, permission: "dashboard:read", exact: true },
  { href: "/admin/users", label: "用户与工作区", icon: Users, permission: "users:read" },
  { href: "/admin/billing", label: "积分与兑换码", icon: CreditCard, permission: "billing:read" },
  { href: "/admin/content", label: "首页案例运营", icon: LayoutTemplate, permission: "content:read" },
  { href: "/admin/brand-skills", label: "品牌模板与技能", icon: Palette, permission: "brand_templates:read" },
  { href: "/admin/models", label: "模型与 API Key", icon: Cpu, permission: "models:read" },
  { href: "/admin/jobs", label: "任务与队列监控", icon: Activity, permission: "jobs:read" },
  { href: "/admin/system", label: "系统与审计日志", icon: Settings2, permission: "audit:read" },
];

const ROLE_LABELS: Record<string, string> = {
  super_admin: "超级管理员",
  operator: "运营管理员",
  support: "客服专员",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, platformRole, hasPermission, loading: roleLoading } = usePlatformRole();
  const pathname = usePathname();
  const router = useRouter();

  const loading = authLoading || roleLoading;

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace("/login");
      } else if (!isAdmin) {
        router.replace("/home");
      }
    }
  }, [loading, user, isAdmin, router]);

  if (loading) {
    return <LoadingScreen />;
  }

  if (!user || !isAdmin) {
    return null;
  }

  const visibleNav = ADMIN_NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission),
  );

  return (
    <div className="flex h-[100dvh] bg-background text-foreground">
      {/* Left Admin Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-card">
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A0D14] p-1">
            <RiffWaveLogo className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">RiffWave 运营台</div>
            <div className="text-xs text-muted-foreground">
              {ROLE_LABELS[platformRole] ?? platformRole}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3">
          <Link
            href="/home"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>返回创作工作台</span>
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl px-6 py-6">{children}</div>
      </main>
    </div>
  );
}
