"use client";

import { useCallback, useEffect, useState } from "react";
import { Megaphone, Save, ScrollText } from "lucide-react";
import type { AdminAuditLogItem, GlobalAnnouncement } from "@loomic/shared";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import {
  fetchAdminAuditLogs,
  fetchAdminSystemSettings,
  saveAdminSystemSetting,
} from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

export default function AdminSystemPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [announcement, setAnnouncement] = useState<GlobalAnnouncement>({
    enabled: false,
    message: "",
    level: "info",
    linkUrl: "",
  });
  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    const [sRes, lRes] = await Promise.all([
      hasPermission("system:read")
        ? fetchAdminSystemSettings(session.access_token).catch(() => ({ settings: [] }))
        : Promise.resolve({ settings: [] }),
      fetchAdminAuditLogs(session.access_token, actionFilter).catch(() => ({ logs: [] })),
    ]);

    const annRow = sRes.settings.find((s) => s.key === "global_announcement");
    if (annRow?.value && typeof annRow.value === "object") {
      const v = annRow.value as Partial<GlobalAnnouncement>;
      setAnnouncement({
        enabled: Boolean(v.enabled),
        message: String(v.message ?? ""),
        level: (v.level as GlobalAnnouncement["level"]) ?? "info",
        linkUrl: String(v.linkUrl ?? ""),
      });
    }
    setLogs(lRes.logs);
  }, [session?.access_token, actionFilter, hasPermission]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveAnnouncement = async () => {
    if (!session?.access_token) return;
    await saveAdminSystemSetting(
      session.access_token,
      "global_announcement",
      announcement,
      "全站顶部公告横幅",
    );
    setMsg("全站公告已更新并立即生效");
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">系统设置与操作审计</h1>
        <p className="text-sm text-muted-foreground">
          发布全站顶部公告横幅，并追溯所有管理员的敏感操作记录
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-border bg-muted/60 px-4 py-2 text-sm">
          {msg}
        </div>
      )}

      {hasPermission("system:write") && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Megaphone className="h-4 w-4" />
            全站顶部公告横幅
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={announcement.enabled}
                onChange={(e) =>
                  setAnnouncement((prev) => ({ ...prev, enabled: e.target.checked }))
                }
              />
              开启全站公告展示
            </label>
            <select
              value={announcement.level}
              onChange={(e) =>
                setAnnouncement((prev) => ({
                  ...prev,
                  level: e.target.value as GlobalAnnouncement["level"],
                }))
              }
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="info">普通通知（Info）</option>
              <option value="success">活动喜报（Success）</option>
              <option value="warning">维护预警（Warning）</option>
            </select>
            <input
              value={announcement.linkUrl ?? ""}
              onChange={(e) =>
                setAnnouncement((prev) => ({ ...prev, linkUrl: e.target.value }))
              }
              placeholder="跳转链接（可选）"
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <input
            value={announcement.message}
            onChange={(e) =>
              setAnnouncement((prev) => ({ ...prev, message: e.target.value }))
            }
            placeholder="公告文案，例如：新版本品牌模板库已上线，限时赠送 200 积分！"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <Button size="sm" onClick={handleSaveAnnouncement}>
            <Save className="mr-1.5 h-3.5 w-3.5" />
            保存公告配置
          </Button>
        </div>
      )}

      {/* Audit Logs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ScrollText className="h-4 w-4" />
            管理员操作审计日志
          </h2>
          <input
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="按动作筛选（如 credits / user / models）..."
            className="w-64 rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
          />
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">时间</th>
                <th className="px-4 py-2.5">操作人</th>
                <th className="px-4 py-2.5">动作</th>
                <th className="px-4 py-2.5">目标</th>
                <th className="px-4 py-2.5">原因 / IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {log.createdAt.slice(0, 19).replace("T", " ")}
                  </td>
                  <td className="px-4 py-2.5">
                    <div>{log.actorEmail ?? log.actorUserId.slice(0, 8)}</div>
                    <div className="text-[11px] text-muted-foreground">{log.actorRole}</div>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-medium">{log.action}</td>
                  <td className="px-4 py-2.5 font-mono">
                    {log.targetType}
                    {log.targetId ? `:${log.targetId.slice(0, 14)}` : ""}
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">
                    {log.reason ?? "—"} {log.ipAddress ? `(${log.ipAddress})` : ""}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                    暂无审计日志
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
