"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  MediaLightboxDialog,
  type LightboxMediaItem,
} from "@/components/gallery/media-lightbox-dialog";
import { StaggerContainer, scaleUp } from "@/components/landing/motion";
import { SectionHeader } from "@/components/landing/section-header";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Gallery -- local high-res images (1200px, optimized jpg)
// ---------------------------------------------------------------------------

interface GalleryItem {
  id: string;
  category: string;
  title: string;
  image: string;
  prompt: string;
  model: string;
  aspectRatio: string;
  tags: string[];
  colSpan?: string;
  rowSpan?: string;
}

const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: "showcase-1",
    category: "数字艺术",
    title: "梦幻水母 -- AI 数字雕塑",
    image: "/images/showcase/showcase-1.jpg",
    prompt:
      "超现实发光玻璃质感水母数字雕塑，半透明霓虹虹彩触须在深邃空间中漂浮，电影级体积光与微距焦外散景，8K 概念艺术质感。",
    model: "google/nano-banana-2",
    aspectRatio: "3:4",
    tags: ["数字雕塑", "发光材质", "概念艺术"],
    rowSpan: "row-span-2",
  },
  {
    id: "showcase-10",
    category: "潮流时尚",
    title: "朋克牛仔 -- AI 时尚造型",
    image: "/images/showcase/showcase-10.jpg",
    prompt:
      "先锋时尚杂志大片，复古做旧丹宁牛仔拼接金属铆钉造型，高对比棚拍硬光，胶片颗粒与戏剧阴影，编辑级时装摄影。",
    model: "black-forest-labs/flux-kontext-max",
    aspectRatio: "16:9",
    tags: ["时尚大片", "丹宁造型", "杂志摄影"],
    colSpan: "col-span-2",
  },
  {
    id: "showcase-2",
    category: "艺术摄影",
    title: "暗调飘逸 -- AI 风格化写真",
    image: "/images/showcase/showcase-2.jpg",
    prompt:
      "暗调情绪人像摄影，轻盈丝绸在微风中划过柔焦剪影，低饱和冷暖光影交织，中画幅胶片氛围。",
    model: "black-forest-labs/flux-kontext-pro",
    aspectRatio: "1:1",
    tags: ["情绪写真", "暗调光影"],
  },
  {
    id: "showcase-3",
    category: "创意拼贴",
    title: "东方美学 -- AI 混合媒体创作",
    image: "/images/showcase/showcase-3.jpg",
    prompt:
      "新东方美学拼贴海报，水墨肌理与现代几何构图碰撞，宣纸质感叠加朱砂与青黛点缀，先锋艺术视觉。",
    model: "google/imagen-4",
    aspectRatio: "1:1",
    tags: ["东方美学", "混合媒体"],
  },
  {
    id: "showcase-4",
    category: "静物写真",
    title: "复古珠宝盒 -- AI 精致静物",
    image: "/images/showcase/showcase-4.jpg",
    prompt:
      "奢华静物商业摄影，天鹅绒复古珠宝盒中陈列温润珍珠与古董金饰，午后斜射暖光勾勒金属高光与细腻投影。",
    model: "openai/gpt-image-1.5",
    aspectRatio: "1:1",
    tags: ["商业静物", "珠宝棚拍"],
  },
  {
    id: "showcase-5",
    category: "时尚大片",
    title: "复古运动风 -- AI 编辑摄影",
    image: "/images/showcase/showcase-5.jpg",
    prompt:
      "90 年代复古运动风编辑摄影，鲜明撞色运动套装搭配自然阳光与胶片色偏，富有动感抓拍张力。",
    model: "black-forest-labs/flux-kontext-pro",
    aspectRatio: "16:9",
    tags: ["复古运动", "胶片抓拍"],
    colSpan: "col-span-2",
  },
  {
    id: "showcase-11",
    category: "人像摄影",
    title: "清新双人 -- AI 自然光写真",
    image: "/images/showcase/showcase-11.jpg",
    prompt:
      "自然光双人生活方式写真，通透日系色调与柔和逆光发丝，轻松松弛的真实微笑，35mm 镜头纪实感。",
    model: "google/nano-banana-2",
    aspectRatio: "1:1",
    tags: ["自然光", "生活方式"],
  },
  {
    id: "showcase-12",
    category: "光影摄影",
    title: "闪光灯下 -- AI 戏剧性光影",
    image: "/images/showcase/showcase-12.jpg",
    prompt:
      "直打闪光灯先锋夜拍，锐利前景主体与深邃暗背景形成强烈反差，自带时尚画报冲印质感。",
    model: "recraft-ai/recraft-v3",
    aspectRatio: "3:4",
    tags: ["直闪夜拍", "戏剧光影"],
    rowSpan: "row-span-2",
  },
];

// ---------------------------------------------------------------------------
// GalleryCard -- uses next/image for CLS prevention and native lazy loading
// ---------------------------------------------------------------------------

function GalleryCard({
  item,
  onOpen,
}: {
  item: GalleryItem;
  onOpen: () => void;
}) {
  return (
    <motion.button
      type="button"
      variants={scaleUp}
      onClick={onOpen}
      aria-label={`查看 ${item.title}`}
      className={cn(
        "relative rounded-xl overflow-hidden group cursor-pointer text-left",
        "border border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        item.colSpan,
        item.rowSpan,
      )}
    >
      <Image
        src={item.image}
        alt={item.title}
        fill
        unoptimized
        className="object-cover transition-transform duration-500 group-hover:scale-105"
        loading="lazy"
        sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
      />

      {/* Hover overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4">
        <span
          className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold mb-2 w-fit"
          style={{
            background: "oklch(0.90 0.17 115)",
            color: "oklch(0.18 0 0)",
          }}
        >
          {item.category}
        </span>
        <p className="text-white text-sm font-medium leading-snug">
          {item.title}
        </p>
        <p className="mt-1 line-clamp-2 text-[11px] text-white/75">
          点击查看 Prompt 与生成配方
        </p>
      </div>
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// ShowcaseGallery
// ---------------------------------------------------------------------------

export function ShowcaseGallery() {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const lightboxItems = useMemo<LightboxMediaItem[]>(
    () =>
      GALLERY_ITEMS.map((item) => ({
        id: item.id,
        mediaType: "image",
        url: item.image,
        title: item.title,
        prompt: item.prompt,
        model: item.model,
        aspectRatio: item.aspectRatio,
        categoryLabel: item.category,
        tags: item.tags,
      })),
    [],
  );

  return (
    <section id="showcase" className="py-24 md:py-32">
      <div className="max-w-6xl mx-auto px-4">
        <div className="mb-14 md:mb-20">
          <SectionHeader
            title="创意无界"
            subtitle="探索 AI 驱动的无限设计可能 · 点击任意作品查看 Prompt 配方"
          />
        </div>

        <StaggerContainer className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 auto-rows-[240px] md:auto-rows-[280px] lg:auto-rows-[260px]">
          {GALLERY_ITEMS.map((item, idx) => (
            <GalleryCard
              key={item.id}
              item={item}
              onOpen={() => setActiveIndex(idx)}
            />
          ))}
        </StaggerContainer>
      </div>

      <MediaLightboxDialog
        items={lightboxItems}
        activeIndex={activeIndex}
        onIndexChange={setActiveIndex}
        onClose={() => setActiveIndex(null)}
        remixLabel="进入工作台做同款"
        onRemix={() => router.push("/home")}
      />
    </section>
  );
}
