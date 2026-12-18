// ---------------------------------------------------------------------------
// Loomic Pricing Data
// ---------------------------------------------------------------------------

export type BillingPeriod = "monthly" | "yearly";

export interface PricingTier {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number; // per month
  creditLabel: string;
  badge?: string;
  highlighted?: boolean;
  features: string[];
  cta: string;
  ctaVariant: "default" | "accent" | "outline";
}

export interface FeatureCategory {
  name: string;
  features: FeatureRow[];
}

export interface FeatureRow {
  name: string;
  tiers: Record<string, string | boolean>;
}

export interface FAQItem {
  question: string;
  answer: string;
}

// ---------------------------------------------------------------------------
// Tiers
// ---------------------------------------------------------------------------

export const pricingTiers: PricingTier[] = [
  {
    id: "free",
    name: "Free",
    nameEn: "Free",
    description: "体验 AI 创作的魔力",
    monthlyPrice: 0,
    yearlyPrice: 0,
    creditLabel: "首次注册赠送体验积分",
    features: [
      "3 款基础图片模型",
      "最高 1K 分辨率",
      "3 个项目",
      "1 个品牌套件",
      "社区支持",
    ],
    cta: "免费开始",
    ctaVariant: "outline",
  },
  {
    id: "starter",
    name: "Starter",
    nameEn: "Starter",
    description: "个人创作者的起点",
    monthlyPrice: 99,
    yearlyPrice: 990,
    creditLabel: "折合 ¥9.9/月 · 解锁进阶生图模型",
    features: [
      "全部图片模型",
      "2 款基础视频模型",
      "最高 1K 分辨率",
      "10 个项目",
      "3 个品牌套件",
      "个人商用授权",
    ],
    cta: "积分开通 Starter",
    ctaVariant: "default",
  },
  {
    id: "pro",
    name: "Pro",
    nameEn: "Pro",
    description: "专业设计师的首选",
    monthlyPrice: 299,
    yearlyPrice: 2990,
    creditLabel: "折合 ¥29.9/月 · 解锁全部生图 + 视频模型",
    badge: "最受欢迎",
    highlighted: true,
    features: [
      "全部图片 + 视频模型",
      "最高 2K 分辨率",
      "4 个并发任务",
      "50 个项目",
      "10 个品牌套件",
      "完整商业授权",
      "邮件支持",
    ],
    cta: "积分开通 Pro",
    ctaVariant: "accent",
  },
  {
    id: "ultra",
    name: "Ultra",
    nameEn: "Ultra",
    description: "团队与高产出工作室",
    monthlyPrice: 699,
    yearlyPrice: 6990,
    creditLabel: "折合 ¥69.9/月 · 解锁 4K 超清 + 8 并发",
    badge: "最划算",
    features: [
      "一切 Pro 功能",
      "最高 4K 分辨率",
      "8 个并发任务",
      "200 个项目",
      "30 个品牌套件",
      "3 个团队席位",
      "API 接入 (Beta)",
      "优先邮件支持",
    ],
    cta: "积分开通 Ultra",
    ctaVariant: "default",
  },
  {
    id: "business",
    name: "Business",
    nameEn: "Business",
    description: "规模化创意生产",
    monthlyPrice: 1990,
    yearlyPrice: 19900,
    creditLabel: "折合 ¥199/月 · 企业级 12 并发 + 无限项目",
    features: [
      "一切 Ultra 功能",
      "12 个并发任务",
      "无限项目",
      "100 个品牌套件",
      "10+ 团队席位",
      "完整 API 接入",
      "专属客户经理",
      "SLA 保障",
    ],
    cta: "积分开通 Business",
    ctaVariant: "outline",
  },
];

// ---------------------------------------------------------------------------
// Feature Comparison
// ---------------------------------------------------------------------------

export const featureCategories: FeatureCategory[] = [
  {
    name: "创作能力",
    features: [
      {
        name: "图片生成模型",
        tiers: { free: "基础 3 款", starter: "全部", pro: "全部", ultra: "全部", business: "全部" },
      },
      {
        name: "视频生成模型",
        tiers: { free: false, starter: "基础 2 款", pro: "全部", ultra: "全部", business: "全部" },
      },
      {
        name: "最高分辨率",
        tiers: { free: "1K", starter: "1K", pro: "2K", ultra: "4K", business: "4K" },
      },
      {
        name: "并发任务",
        tiers: { free: "1", starter: "2", pro: "4", ultra: "8", business: "12" },
      },
    ],
  },
  {
    name: "积分与用量",
    features: [
      {
        name: "每日签到积分",
        tiers: {
          free: false,
          starter: "随机 1–10 积分",
          pro: "随机 1–10 积分",
          ultra: "随机 1–10 积分",
          business: "随机 1–10 积分",
        },
      },
      {
        name: "积分获取方式",
        tiers: {
          free: "首次注册赠送 + 充值 / 兑换码",
          starter: "每日签到 + 充值 / 兑换码",
          pro: "每日签到 + 充值 / 兑换码",
          ultra: "每日签到 + 充值 / 兑换码",
          business: "每日签到 + 充值 / 兑换码",
        },
      },
      {
        name: "积分消耗",
        tiers: { free: "按生成扣减", starter: "按生成扣减", pro: "按生成扣减", ultra: "按生成扣减", business: "按生成扣减" },
      },
      {
        name: "积分有效期",
        tiers: { free: "长期有效", starter: "长期有效", pro: "长期有效", ultra: "长期有效", business: "长期有效" },
      },
    ],
  },
  {
    name: "协作与管理",
    features: [
      {
        name: "项目数量",
        tiers: { free: "3", starter: "10", pro: "50", ultra: "200", business: "无限" },
      },
      {
        name: "品牌套件",
        tiers: { free: "1", starter: "3", pro: "10", ultra: "30", business: "100" },
      },
      {
        name: "团队席位",
        tiers: { free: false, starter: false, pro: false, ultra: "3", business: "10+" },
      },
      {
        name: "API 接入",
        tiers: { free: false, starter: false, pro: false, ultra: "Beta", business: true },
      },
    ],
  },
  {
    name: "权益与支持",
    features: [
      {
        name: "商业授权",
        tiers: { free: false, starter: "个人", pro: true, ultra: true, business: true },
      },
      {
        name: "文件存储",
        tiers: { free: "7 天", starter: "30 天", pro: "1 年", ultra: "1 年", business: "永久" },
      },
      {
        name: "客户支持",
        tiers: { free: "社区", starter: "社区", pro: "邮件", ultra: "优先邮件", business: "专属客服" },
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// FAQ
// ---------------------------------------------------------------------------

export const faqItems: FAQItem[] = [
  {
    question: "开通会员会赠送积分吗？",
    answer:
      "不会。会员开通仅解锁对应等级的模型与功能使用权限（可用模型、分辨率、并发任务、项目数量等），不赠送积分，也没有每日或每月自动发放积分。积分仅在首次注册时赠送一次体验积分；Starter 及以上会员每日签到可随机获得 1–10 积分（高额概率较低），也可通过充值或兑换码获取，按实际生成消耗扣减。",
  },
  {
    question: "积分是如何计算的？",
    answer:
      "每次生成按所选模型与规格扣减积分，界面会提前显示本次所需积分。标准图片约消耗 5 积分，高清图片约 10 积分，视频按模型、时长与分辨率计费。使用更高端的 AI 模型或更高分辨率会消耗更多积分。",
  },
  {
    question: "未使用的积分会累积吗？",
    answer:
      "会。通过首次注册赠送、每日签到、充值、兑换码或活动获得的积分会保留在账户余额中，长期有效，不随会员到期或计费周期清零；会员到期只影响模型与功能的使用权限，不影响账户内剩余积分。",
  },
  {
    question: "可以随时升级或降级吗？",
    answer:
      "可以随时使用积分开通或切换到其他会员方案，切换后立即解锁对应等级的模型与功能权限；积分按实际生成消耗另行扣减。",
  },
  {
    question: "年付方案如何计费？",
    answer:
      "年付方案按年一次性扣除对应积分（例如 Starter 990 积分/年），开通 365 天会员权限。年付同样只解锁对应期限的使用权限，不提供每日或每月积分发放。",
  },
  {
    question: "团队席位如何工作？",
    answer:
      "Ultra 和 Business 套餐包含团队席位，成员可独立创建项目和使用品牌套件。积分按工作区余额统一扣减。需要更多席位可联系我们。",
  },
  {
    question: "支持哪些支付方式？",
    answer:
      "支持支付宝在线充值积分，也可通过 16688 商城购买积分兑换码后在站内兑换。",
  },
  {
    question: "如何申请退款？",
    answer:
      "积分充值、兑换与会员开通一经完成即时生效。如遇支付、到账或会员权益异常，请通过客服邮箱联系我们核实处理。",
  },
];

// ---------------------------------------------------------------------------
// Animation variants (shared across pricing components)
// ---------------------------------------------------------------------------

export const fadeInUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.08,
      duration: 0.6,
      ease: [0.25, 0.46, 0.45, 0.94] as const,
    },
  }),
};

export const staggerContainer = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.07, delayChildren: 0.15 },
  },
};

export const cardReveal = {
  hidden: { opacity: 0, y: 28, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] as const },
  },
};

export const scaleIn = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.4, ease: "easeOut" as const },
  },
};
