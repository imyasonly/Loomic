"use client";

import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Film,
  Image as ImageIcon,
  Loader2,
  LocateFixed,
  X,
} from "lucide-react";
import { useState } from "react";

import type { CanvasGenTask } from "@/hooks/use-canvas-generation-jobs";
import { cn } from "@/lib/utils";

type CanvasJobQueuePillProps = {
  tasks: CanvasGenTask[];
  onFocusTask: (task: CanvasGenTask) => void;
  onCancelTask: (task: CanvasGenTask) => void;
  onClearFinished: () => void;
};

export function CanvasJobQueuePill({
  tasks,
  onFocusTask,
  onCancelTask,
  onClearFinished,
}: CanvasJobQueuePillProps) {
  const [expanded, setExpanded] = useState(false);

  if (tasks.length === 0) return null;

  const activeCount = tasks.filter(
    (t) => t.status === "queued" || t.status === "running",
  ).length;
  const finishedCount = tasks.length - activeCount;

  return (
    <div
      className="absolute bottom-16 right-4 z-30 flex flex-col items-end gap-2"
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Expanded queue drawer */}
      {expanded && (
        <div className="w-[310px] overflow-hidden rounded-2xl border border-border bg-card/95 shadow-float backdrop-blur-lg">
          <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-foreground">
              生成任务队列 ({tasks.length})
            </span>
            {finishedCount > 0 && (
              <button
                type="button"
                onClick={onClearFinished}
                className="text-[11px] text-muted-foreground hover:text-foreground"
              >
                清空已完成
              </button>
            )}
          </div>

          <div className="max-h-[260px] divide-y divide-border/50 overflow-y-auto">
            {tasks.map((task) => {
              const isRunning =
                task.status === "queued" || task.status === "running";
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs transition-colors hover:bg-muted/40"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : task.status === "succeeded" ? (
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertCircle
                        className="h-3.5 w-3.5 text-destructive"
                        aria-hidden="true"
                      />
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => onFocusTask(task)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1">
                      {task.kind === "video" ? (
                        <Film
                          className="h-3 w-3 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      ) : (
                        <ImageIcon
                          className="h-3 w-3 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate font-medium text-foreground">
                        {task.prompt}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      {task.status === "queued"
                        ? "排队中..."
                        : task.status === "running"
                          ? "后台生成中（切换画布不中断）"
                          : task.status === "succeeded"
                            ? "已落入画布 · 点击定位"
                            : task.errorMessage || "生成失败"}
                    </div>
                  </button>

                  {isRunning ? (
                    <button
                      type="button"
                      onClick={() => onCancelTask(task)}
                      title="取消任务"
                      aria-label="取消任务"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onFocusTask(task)}
                      title="定位到画布"
                      aria-label="定位到画布"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Compact status pill */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className={cn(
          "inline-flex items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-float backdrop-blur-lg transition-colors hover:bg-muted",
        )}
      >
        {activeCount > 0 ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-foreground" aria-hidden="true" />
            <span>后台生成中 ({activeCount})</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            <span>生成队列 ({tasks.length})</span>
          </>
        )}
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
