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

interface LoginFormProps {
  initialErrorMessage?: string | null;
}

export function LoginForm({ initialErrorMessage = null }: LoginFormProps) {
  const router = useRouter();
  const { setSessionFromToken } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialErrorMessage);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !password) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${getServerBaseUrl()}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: trimmed, password }),
      });

      const data = (await res.json().catch(() => null)) as
        | { access_token?: string; user?: AuthUser; error?: { message?: string } }
        | null;

      if (!res.ok || !data?.access_token || !data?.user) {
        setError(data?.error?.message ?? "登录失败，请检查邮箱和密码。");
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
        <h2 className="text-2xl font-semibold tracking-tight">登录即浪工坊</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          输入你的账号邮箱与密码进入 RiffWave Studio
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="login-email">邮箱</Label>
          <Input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@riffwave.top"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="login-password">密码</Label>
          <Input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "正在登录..." : "登录"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        还没有账号？{" "}
        <Link href="/register" className="font-medium text-foreground underline underline-offset-4">
          立即注册
        </Link>
      </p>
    </motion.div>
  );
}
