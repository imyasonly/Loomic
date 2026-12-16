"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, CheckCircle2, Coins, Crown, Search, Shield } from "lucide-react";
import type { AdminUserListItem, PlatformRole } from "@loomic/shared";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  adjustAdminCredits,
  fetchAdminUsers,
  setAdminWorkspacePlan,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

const PLANS = ["free", "starter", "pro", "ultra", "business"] as const;
const ROLES: PlatformRole[] = ["user", "support", "operator", "super_admin"];

export default function AdminUsersPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  // Modal state
  const [creditTarget, setCreditTarget] = useState<AdminUserListItem | null>(null);
  const [creditDelta, setCreditDelta] = useState("100");
  const [creditReason, setCreditReason] = useState("");

  const [planTarget, setPlanTarget] = useState<AdminUserListItem | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<(typeof PLANS)[number]>("pro");
  const [planReason, setPlanReason] = useState("");

  const [roleTarget, setRoleTarget] = useState<AdminUserListItem | null>(null);
  const [selectedRole, setSelectedRole] = useState<PlatformRole>("operator");

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    try {
      const data = await fetchAdminUsers(session.access_token, {
        search: search || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        limit: 50,
      });
      setUsers(data.users);
      setTotal(data.total);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "加载用户失败");
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, search, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleSuspend = async (u: AdminUserListItem) => {
    if (!session?.access_token) return;
    const nextStatus = u.status === "suspended" ? "active" : "suspended";
    const reason =
      nextStatus === "suspended"
        ? window.prompt("请输入封禁原因（将写入审计日志）：", "违反平台使用规范")
        : "管理员解除封禁";
    if (nextStatus === "suspended" && !reason) return;

    try {
      await updateAdminUserStatus(session.access_token, u.id, {
        status: nextStatus,
        reason: reason ?? undefined,
      });
      setMessage(`已${nextStatus === "suspended" ? "封禁" : "解封"}账号 ${u.email}`);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "操作失败");
    }
  };

  const handleAdjustCredits = async () => {
    if (!session?.access_token || !creditTarget?.workspaceId) return;
    const amount = Number.parseInt(creditDelta, 10);
    if (!Number.isInteger(amount) || amount === 0 || !creditReason.trim()) return;
    try {
      const res = await adjustAdminCredits(session.access_token, {
        workspaceId: creditTarget.workspaceId,
        amount,
        transactionType: amount > 0 ? "bonus" : "admin_adjustment",
        reason: creditReason.trim(),
      });
      setMessage(`调账成功，${creditTarget.email} 最新积分余额：${res.newBalance}`);
      setCreditTarget(null);
      setCreditReason("");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "调账失败");
    }
  };

  const handleSetPlan = async () => {
    if (!session?.access_token || !planTarget?.workspaceId || !planReason.trim()) return;
    try {
      await setAdminWorkspacePlan(session.access_token, {
        workspaceId: planTarget.workspaceId,
        plan: selectedPlan,
        reason: planReason.trim(),
      });
      setMessage(`已将 ${planTarget.email} 套餐调整为 ${selectedPlan}`);
      setPlanTarget(null);
      setPlanReason("");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "套餐修改失败");
    }
  };

  const handleSetRole = async () => {
    if (!session?.access_token || !roleTarget) return;
    try {
      await updateAdminUserRole(session.access_token, roleTarget.id, {
        role: selectedRole,
      });
      setMessage(`已将 ${roleTarget.email} 平台角色调整为 ${selectedRole}`);
      setRoleTarget(null);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "角色修改失败");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">用户与工作区管理</h1>
        <p className="text-sm text-muted-foreground">
          共 {total} 位注册用户 · 支持账号封禁、积分调账、套餐变更与管理员角色分配
        </p>
      </div>

      {message && (
        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/60 px-4 py-2.5 text-sm">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            关闭
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索邮箱或昵称..."
            className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="all">全部状态</option>
          <option value="active">正常</option>
          <option value="suspended">已封禁</option>
        </select>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          刷新
        </Button>
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3">用户</th>
              <th className="px-4 py-3">角色 / 状态</th>
              <th className="px-4 py-3">套餐</th>
              <th className="px-4 py-3">积分余额</th>
              <th className="px-4 py-3">项目数</th>
              <th className="px-4 py-3">注册时间</th>
              <th className="px-4 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-muted/20">
                <td className="px-4 py-3">
                  <div className="font-medium">{u.displayName}</div>
                  <div className="text-xs text-muted-foreground">{u.email}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      {u.platformRole}
                    </span>
                    <span
                      className={
                        u.status === "suspended"
                          ? "rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive"
                          : "rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {u.status === "suspended" ? "已封禁" : "正常"}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 uppercase text-xs font-semibold">{u.plan}</td>
                <td className="px-4 py-3 font-mono">{u.creditBalance.toLocaleString()}</td>
                <td className="px-4 py-3">{u.projectCount}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {u.createdAt.slice(0, 10)}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                    {hasPermission("credits:adjust") && u.workspaceId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCreditTarget(u);
                          setCreditDelta("100");
                          setCreditReason("");
                        }}
                      >
                        <Coins className="mr-1 h-3.5 w-3.5" />
                        调积分
                      </Button>
                    )}
                    {hasPermission("credits:plan") && u.workspaceId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setPlanTarget(u);
                          setSelectedPlan(
                            (PLANS.includes(u.plan as (typeof PLANS)[number])
                              ? u.plan
                              : "pro") as (typeof PLANS)[number],
                          );
                          setPlanReason("");
                        }}
                      >
                        <Crown className="mr-1 h-3.5 w-3.5" />
                        改套餐
                      </Button>
                    )}
                    {hasPermission("roles:manage") && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRoleTarget(u);
                          setSelectedRole(u.platformRole);
                        }}
                      >
                        <Shield className="mr-1 h-3.5 w-3.5" />
                        角色
                      </Button>
                    )}
                    {hasPermission("users:suspend") && (
                      <Button
                        size="sm"
                        variant={u.status === "suspended" ? "outline" : "destructive"}
                        onClick={() => handleToggleSuspend(u)}
                      >
                        {u.status === "suspended" ? (
                          <>
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            解封
                          </>
                        ) : (
                          <>
                            <Ban className="mr-1 h-3.5 w-3.5" />
                            封禁
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && users.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  暂无匹配用户
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Adjust Credits Modal */}
      {creditTarget && (
        <Modal
          title={`调整积分 — ${creditTarget.email}`}
          onClose={() => setCreditTarget(null)}
          onConfirm={handleAdjustCredits}
        >
          <div className="space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                变动数量（正数为发放，负数为扣除）
              </label>
              <input
                type="number"
                value={creditDelta}
                onChange={(e) => setCreditDelta(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                操作原因（必填，写入流水与审计日志）
              </label>
              <input
                value={creditReason}
                onChange={(e) => setCreditReason(e.target.value)}
                placeholder="例如：活动赠送 / 生成失败人工补偿"
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Set Plan Modal */}
      {planTarget && (
        <Modal
          title={`修改套餐 — ${planTarget.email}`}
          onClose={() => setPlanTarget(null)}
          onConfirm={handleSetPlan}
        >
          <div className="space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">目标套餐</label>
              <select
                value={selectedPlan}
                onChange={(e) => setSelectedPlan(e.target.value as (typeof PLANS)[number])}
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
              >
                {PLANS.map((p) => (
                  <option key={p} value={p}>
                    {p.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">修改原因（必填）</label>
              <input
                value={planReason}
                onChange={(e) => setPlanReason(e.target.value)}
                placeholder="例如：大客户线下签约开通"
                className="w-full rounded-lg border border-border bg-background px-3 py-2"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Set Role Modal */}
      {roleTarget && (
        <Modal
          title={`分配平台权限 — ${roleTarget.email}`}
          onClose={() => setRoleTarget(null)}
          onConfirm={handleSetRole}
        >
          <div className="space-y-3 text-sm">
            <label className="mb-1 block text-xs text-muted-foreground">平台角色</label>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as PlatformRole)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              user：普通用户（无管理入口）；support：客服专员；operator：运营人员；super_admin：超级管理员。
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
  onConfirm,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-xl">
        <h3 className="mb-4 text-base font-semibold">{title}</h3>
        {children}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button size="sm" onClick={onConfirm}>
            确认保存
          </Button>
        </div>
      </div>
    </div>
  );
}
