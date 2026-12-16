"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useAuth, type AuthUser } from "../lib/auth-context";
import { getServerBaseUrl } from "../lib/env";
import { fetchViewer } from "../lib/server-api";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

export function RegisterForm() {
  const router = useRouter();
  const { setSessionFromToken } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !password) return;
    if (password.length < 6) {
      setError("密码至少需要 6 位字符");
      return;
    }
    if (password !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${getServerBaseUrl()}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: trimmed,
          password,
          displayName: displayName.trim() || undefined,
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | { access_token?: string; user?: AuthUser; error?: { message?: string } }
        | null;

      if (!res.ok || !data?.access_token || !data?.user) {
        setError(data?.error?.message ?? "注册失败，请重试。");
        setLoading(false);
        return;
      }

      setSessionFromToken(data.access_token, data.user);
      await fetchViewer(data.access_token).catch(() => {});
      router.replace("/home");
    } catch {
      setError("无法连接到服务器，请稍后再试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="w-full max-w-sm"
    >
      <div className="mb-6">
        <h2 className="text-2xl font-semibold tracking-tight">创建账号</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          加入 RiffWave Studio · 即浪工坊，开启无限画布创作
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reg-name">昵称（可选）</Label>
          <Input
            id="reg-name"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="你的创作者名称"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-email">邮箱</Label>
          <Input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@riffwave.top"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-password">密码</Label>
          <Input
            id="reg-password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="至少 6 位"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-confirm">确认密码</Label>
          <Input
            id="reg-confirm"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="再次输入密码"
          />
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "正在创建..." : "注册并进入工作台"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        已有账号？{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          直接登录
        </Link>
      </p>
    </motion.div>
  );
}
