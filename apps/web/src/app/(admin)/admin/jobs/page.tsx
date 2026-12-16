"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { usePlatformRole } from "@/hooks/use-platform-role";
import { cancelAdminJob, fetchAdminJobs } from "@/lib/admin-api";
import { useAuth } from "@/lib/auth-context";

export default function AdminJobsPage() {
  const { session } = useAuth();
  const { hasPermission } = usePlatformRole();

  const [jobs, setJobs] = useState<Array<Record<string, unknown>>>([]);
  const [status, setStatus] = useState("all");
  const [jobType, setJobType] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    try {
      const res = await fetchAdminJobs(session.access_token, status, jobType);
      setJobs(res.jobs);
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, status, jobType]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">任务与队列监控</h1>
          <p className="text-sm text-muted-foreground">
            实时监控全站图片/视频异步生成任务，快速排查失败报错并强制终止卡死任务
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="all">全部状态</option>
            <option value="queued">排队中</option>
            <option value="running">运行中</option>
            <option value="completed">已完成</option>
            <option value="failed">失败</option>
            <option value="canceled">已取消</option>
          </select>
          <select
            value={jobType}
            onChange={(e) => setJobType(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="all">全部类型</option>
            <option value="image_generation">图片生成</option>
            <option value="video_generation">视频生成</option>
          </select>
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            刷新
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3">任务 ID / 类型</th>
              <th className="px-4 py-3">状态</th>
              <th className="px-4 py-3">创建时间</th>
              <th className="px-4 py-3">错误信息</th>
              <th className="px-4 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {jobs.map((j) => {
              const st = String(j.status ?? "");
              return (
                <tr key={String(j.id)}>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs">{String(j.id).slice(0, 12)}...</div>
                    <div className="text-xs text-muted-foreground">{String(j.job_type)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        st === "completed"
                          ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-600"
                          : st === "failed"
                            ? "rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive"
                            : "rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-600"
                      }
                    >
                      {st}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {String(j.created_at ?? "").slice(0, 19).replace("T", " ")}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-xs text-destructive">
                    {j.error_message ? String(j.error_message) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {hasPermission("jobs:write") &&
                      (st === "queued" || st === "running") && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={async () => {
                            if (!session?.access_token) return;
                            await cancelAdminJob(session.access_token, String(j.id));
                            await load();
                          }}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5" />
                          强制取消
                        </Button>
                      )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
