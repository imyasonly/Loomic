/**
 * Shared presets, prompt enhancers, and viewport clamping helpers
 * for Loomic's Canvas Image & Video Creation Studio.
 */

export type StylePreset = {
  id: string;
  label: string;
  snippet: string;
};

export const IMAGE_STYLE_PRESETS: readonly StylePreset[] = [
  {
    id: "cinematic",
    label: "电影胶片",
    snippet: "电影感35mm胶片摄影，柔和电影级体积光，浅景深，细腻颗粒质感",
  },
  {
    id: "studio",
    label: "商业棚拍",
    snippet: "高端商业棚拍产品摄影，柔光箱精准布光，干净纯色无缝背景，极高材质细节",
  },
  {
    id: "3d-render",
    label: "3D 渲染",
    snippet: "Octane 电影级 3D 渲染，精细 PBR 材质，次表面散射与全局光照，精致微观细节",
  },
  {
    id: "editorial",
    label: "杂志大片",
    snippet: "先锋时尚杂志编辑摄影，克制高级配色，大胆几何构图与戏剧性光影层次",
  },
  {
    id: "illustration",
    label: "艺术插画",
    snippet: "精致现代概念插画，细腻笔触与肌理，和谐明快的色彩搭配，高叙事氛围感",
  },
  {
    id: "minimal-design",
    label: "极简平面",
    snippet: "瑞士国际主义极简平面设计，充沛留白，清晰网格比例，克制现代美学",
  },
  {
    id: "cyber-neon",
    label: "赛博霓虹",
    snippet: "未来赛博朋克都市夜景，雨后潮湿反光，冷蓝与洋红霓虹光晕，高动态对比",
  },
  {
    id: "watercolor",
    label: "水彩手绘",
    snippet: "温润纸面水彩手绘质感，通透颜料晕染与自然留白，轻盈诗意氛围",
  },
] as const;

export type CameraMotionPreset = {
  id: string;
  label: string;
  snippet: string;
};

export const VIDEO_CAMERA_PRESETS: readonly CameraMotionPreset[] = [
  {
    id: "dolly-in",
    label: "推镜",
    snippet: "镜头平滑缓慢向前推近（smooth slow dolly in），逐步聚焦主体细节",
  },
  {
    id: "dolly-out",
    label: "拉镜",
    snippet: "镜头平稳向后拉远（smooth dolly out），逐渐展开宏大环境空间",
  },
  {
    id: "orbit",
    label: "环绕",
    snippet: "镜头围绕主体 180 度丝滑环绕运动（cinematic orbital tracking shot）",
  },
  {
    id: "tracking",
    label: "跟拍",
    snippet: "稳定器低角度横向平滑跟拍（steady lateral tracking shot），保持运动连贯",
  },
  {
    id: "aerial",
    label: "航拍",
    snippet: "无人机高空俯拍缓缓掠过（sweeping cinematic aerial drone shot）",
  },
  {
    id: "static",
    label: "固定机位",
    snippet: "三脚架固定机位稳定拍摄（locked-off static camera），突出画面内细腻动态",
  },
  {
    id: "slow-mo",
    label: "慢动作",
    snippet: "高帧率电影级升格慢动作（cinematic 120fps slow motion），捕捉微粒与光影流动",
  },
] as const;

export type ReferenceRole = "subject" | "style" | "composition";

export const REFERENCE_ROLE_LABELS: Record<ReferenceRole, string> = {
  subject: "主体",
  style: "风格",
  composition: "构图",
};

export function cycleReferenceRole(role: ReferenceRole): ReferenceRole {
  if (role === "subject") return "style";
  if (role === "style") return "composition";
  return "subject";
}

/**
 * Lightweight, instant prompt expander inspired by Fooocus Prompt Expansion.
 * Adds concrete lighting, composition, and quality descriptors when the user enters a short idea.
 */
export function enhanceImagePrompt(raw: string, styleId?: string): string {
  const base = raw.trim();
  if (!base) return "";

  const parts = [base];
  const style = styleId
    ? IMAGE_STYLE_PRESETS.find((p) => p.id === styleId)
    : undefined;
  if (style && !base.includes(style.label)) {
    parts.push(style.snippet);
  }
  if (base.length < 48) {
    parts.push("主体构图清晰，自然层次光影，高质感细节与精准色彩平衡");
  }
  return parts.join("，");
}

export function enhanceVideoPrompt(raw: string, cameraId?: string): string {
  const base = raw.trim();
  if (!base) return "";

  const parts = [base];
  const cam = cameraId
    ? VIDEO_CAMERA_PRESETS.find((c) => c.id === cameraId)
    : undefined;
  if (cam && !base.includes(cam.label)) {
    parts.push(cam.snippet);
  }
  if (base.length < 52) {
    parts.push("画面连贯流畅，物理光影真实自然，电影级质感与稳定节奏");
  }
  return parts.join("，");
}

/**
 * Compute viewport-clamped coordinates for floating panels attached to a canvas element.
 * Automatically flips above the element when there is insufficient room below.
 */
export function clampFloatingPanelPosition(opts: {
  elementBounds: { x: number; y: number; width: number; height: number };
  canvasScrollZoom: { scrollX: number; scrollY: number; zoom: number };
  panelWidth: number;
  panelHeight: number;
  placement?: "below" | "above";
  gap?: number;
  margin?: number;
}): { left: number; top: number } {
  const {
    elementBounds,
    canvasScrollZoom,
    panelWidth,
    panelHeight,
    placement = "below",
    gap = 10,
    margin = 12,
  } = opts;

  const { scrollX, scrollY, zoom } = canvasScrollZoom;
  const elLeft = (elementBounds.x + scrollX) * zoom;
  const elTop = (elementBounds.y + scrollY) * zoom;
  const elWidth = elementBounds.width * zoom;
  const elBottom = elTop + elementBounds.height * zoom;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;

  // Center horizontally relative to element when narrower, else align left edge
  const idealLeft =
    placement === "above" ? elLeft + (elWidth - panelWidth) / 2 : elLeft;
  const left = Math.max(margin, Math.min(idealLeft, vw - panelWidth - margin));

  let top: number;
  if (placement === "above") {
    top = elTop - panelHeight - gap;
    if (top < margin) {
      top = Math.min(elBottom + gap, vh - panelHeight - margin);
    }
  } else {
    top = elBottom + gap;
    if (top + panelHeight > vh - margin) {
      const aboveTop = elTop - panelHeight - gap;
      top = aboveTop >= margin ? aboveTop : Math.max(margin, vh - panelHeight - margin);
    }
  }

  return {
    left: Math.round(left),
    top: Math.round(top),
  };
}
