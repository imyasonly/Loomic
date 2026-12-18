"use client";

import { useState } from "react";
import { Check, CreditCard, Sparkles } from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BuyCreditsDialog } from "@/components/credits/buy-credits-dialog";
import { SectionHeader } from "@/components/landing/section-header";
import { StaggerContainer, scaleUp } from "@/components/landing/motion";

// ---------------------------------------------------------------------------
// Pricing plan data (aligned with 1 CNY = 10 credits & /pricing)
// Keyframe `landing-border-shift` is defined in globals.css
// ---------------------------------------------------------------------------

interface PricingPlan {
  name: string;
  badge?: string;
  price: string;
  period: string;
  subPrice: string;
  features: string[];
  cta: string;
  href: string;
  highlighted: boolean;
}

const PLANS: PricingPlan[] = [
  {
    name: "Free 免费版",
    price: "免费",
    period: "永久体验",
    subPrice: "首次注册赠送体验积分",
    features: [
      "基础生图模型（GPT / Banana）",
      "最高 1K 分辨率",
      "3 个项目 · 1 个品牌套件",
      "随时可兑换积分扩容",
    ],
    cta: "免费开始",
    href: "/login",
    highlighted: false,
  },
  {
    name: "Starter 入门版",
    price: "99 积分",
    period: "/ 月",
    subPrice: "折合 ¥9.9/月 · 年付 990 积分",
    features: [
      "解锁 Nano Banana Pro 等进阶生图",
      "支持 MiniMax 视频生成",
      "10 个项目 · 3 个品牌套件",
      "个人商用授权",
    ],
    cta: "积分开通 Starter",
    href: "/pricing",
    highlighted: false,
  },
  {
    name: "Pro 专业版",
    badge: "最受欢迎",
    price: "299 积分",
    period: "/ 月",
    subPrice: "折合 ¥29.9/月 · 年付 2,990 积分",
    features: [
      "全部生图 + Grok / Seedance 视频模型",
      "最高 2K 高清分辨率",
      "4 并发任务 · 50 个项目",
      "10 个品牌套件 · 完整商业授权",
    ],
    cta: "积分开通 Pro",
    href: "/pricing",
    highlighted: true,
  },
  {
    name: "Ultra 旗舰版",
    badge: "高产出首选",
    price: "699 积分",
    period: "/ 月",
    subPrice: "折合 ¥69.9/月 · 年付 6,990 积分",
    features: [
      "解锁 Seedance 2.5 旗舰视频模型",
      "最高 4K 超清分辨率",
      "8 并发任务 · 200 个项目",
      "30 个品牌套件 · 优先支持",
    ],
    cta: "积分开通 Ultra",
    href: "/pricing",
    highlighted: false,
  },
];

// ---------------------------------------------------------------------------
// PricingCard
// ---------------------------------------------------------------------------

function PricingCard({ plan }: { plan: PricingPlan }) {
  return (
    <motion.div
      variants={scaleUp}
      className={cn(
        "relative flex flex-col rounded-2xl border p-6 md:p-8 bg-card",
        "hover:-translate-y-1 transition-transform duration-300",
        plan.highlighted
          ? "border-2 md:-translate-y-2 shadow-xl hover:md:-translate-y-3"
          : "border-border",
      )}
      style={
        plan.highlighted
          ? {
              animation: "landing-border-shift 4s ease-in-out infinite",
              boxShadow: "0 0 32px 0 oklch(0.90 0.17 115 / 0.12)",
            }
          : {}
      }
    >
      {/* Badge */}
      {plan.badge && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
          <span
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold"
            style={{
              background: "oklch(0.90 0.17 115)",
              color: "oklch(0.2 0 0)",
            }}
          >
            <Sparkles className="size-3" />
            {plan.badge}
          </span>
        </div>
      )}

      {/* Plan name */}
      <p className="text-lg font-semibold text-foreground">{plan.name}</p>

      {/* Price */}
      <div className="mt-4">
        <span className="text-3xl font-bold text-foreground tabular-nums">
          {plan.price}
        </span>
        <span className="ml-1.5 text-sm text-muted-foreground">
          {plan.period}
        </span>
        <p className="mt-1.5 text-xs text-muted-foreground">{plan.subPrice}</p>
      </div>

      {/* Features */}
      <ul className="space-y-3 mt-6 flex-1">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-center gap-3">
            <div
              className="size-5 rounded-full flex items-center justify-center shrink-0"
              style={{
                background: "oklch(0.90 0.17 115 / 0.15)",
              }}
            >
              <Check
                className="size-3 shrink-0"
                style={{ color: "oklch(0.65 0.17 115)" }}
              />
            </div>
            <span className="text-sm text-muted-foreground">{feature}</span>
          </li>
        ))}
      </ul>

      {/* CTA */}
      <div className="mt-8">
        {plan.highlighted ? (
          <Link
            href={plan.href}
            className={cn(
              "block w-full rounded-lg py-2.5 text-center text-sm font-medium transition-all duration-200",
              "hover:scale-[1.02] active:scale-[0.98]",
            )}
            style={{
              background: "oklch(0.90 0.17 115)",
              color: "oklch(0.2 0 0)",
            }}
          >
            {plan.cta}
          </Link>
        ) : (
          <Link href={plan.href} className="block w-full">
            <Button variant="outline" className="w-full cursor-pointer">
              {plan.cta}
            </Button>
          </Link>
        )}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// PricingPreview
// ---------------------------------------------------------------------------

export function PricingPreview() {
  const [buyOpen, setBuyOpen] = useState(false);
  return (
    <section id="pricing" className="py-24 md:py-32 relative overflow-hidden">
      {/* Subtle dots grid background */}
      <div
        className="absolute inset-0 opacity-[0.035] pointer-events-none"
        style={{
          backgroundImage:
            "radial-gradient(circle, oklch(0.556 0 0) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative max-w-6xl mx-auto px-4">
        <div className="mb-14 md:mb-20">
          <SectionHeader
            title="选择你的计划"
            subtitle="积分开通会员权限，生图生视频按需扣减积分（¥1 = 10 积分）"
          />
        </div>

        <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 md:gap-6 items-stretch">
          {PLANS.map((plan) => (
            <PricingCard key={plan.name} plan={plan} />
          ))}
        </StaggerContainer>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          会员开通仅解锁对应等级的模型与功能权限，不赠送积分；Starter 及以上会员每日签到可随机获得 1–10 积分，积分按实际生成消耗扣减。
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4 text-sm">
          <Link
            href="/pricing"
            className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            查看完整功能对比与常见问题 →
          </Link>
          <button
            type="button"
            onClick={() => setBuyOpen(true)}
            className="inline-flex items-center gap-1 text-foreground font-medium hover:underline underline-offset-4"
          >
            <CreditCard className="size-3.5" />
            购买积分（支付宝 / 16688）
          </button>
        </div>
      </div>
      <BuyCreditsDialog open={buyOpen} onClose={() => setBuyOpen(false)} />
    </section>
  );
}
