export type InputMention = {
  /** "image" = reference image to attach; "tool" = model/tool selector (informational only) */
  type: "image" | "tool";
  /** Display name shown in the @mention capsule */
  name: string;
  /** Image URL (thumbnail for images, icon for tools) */
  imgSrc: string;
};

export type HomeExampleCard = {
  title: string;
  prompt: string;
  /** Images shown on the preview card (generated output images, display only) */
  previewImages: string[];
  /** @mention items from the original input (images = actual inputs, tools = informational) */
  inputMentions: InputMention[];
};

export type HomeExampleCategory = {
  key: string;
  label: string;
  dataType: string;
  accent?: "special";
  examples: HomeExampleCard[];
};

export type HomeExampleSelection = {
  categoryKey: string;
  categoryLabel: string;
  title: string;
  prompt: string;
  previewImages: string[];
  inputMentions: InputMention[];
};

function ex(
  title: string,
  prompt: string,
  previewImages: string[],
  inputMentions: InputMention[],
): HomeExampleCard {
  return { title, prompt, previewImages, inputMentions };
}

function cat(
  key: string,
  label: string,
  dataType: string,
  examples: HomeExampleCard[],
  accent?: "special",
): HomeExampleCategory {
  return { key, label, dataType, examples, ...(accent ? { accent } : {}) };
}

function img(name: string, imgSrc: string): InputMention {
  return { type: "image", name, imgSrc };
}

function tool(name: string, imgSrc: string): InputMention {
  return { type: "tool", name, imgSrc };
}

/**
 * 首页快速开始示例种子数据（当后端暂无自定义示例时作为默认兜底）。
 */
export const homeExampleSeedCategories: HomeExampleCategory[] = [
  cat("nano-banana-pro", "Nano Banana Pro", "Special", [
    ex(
      "设计像素级精致的网页界面",
      "为一家名为“即浪家居”的家具店生成新粗野主义风格的官网落地页，结合以下产品图片进行排版展示：",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e1-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e1-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e1-3.webp",
      ],
      [
        tool("Nano Banana Pro", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("椅子", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/nano-banana-pro/e1-input-1.webp"),
        img("床头柜", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/nano-banana-pro/e1-input-2.webp"),
        img("懒人沙发", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/nano-banana-pro/e1-input-3.webp"),
        img("桌子", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/nano-banana-pro/e1-input-4.webp"),
        img("圆凳", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/nano-banana-pro/e1-input-5.webp"),
      ],
    ),
    ex(
      "在白板上完整推导高数难题",
      "生成一张在白板上手写大学本科微积分数学题及完整解题步骤的实景图片，字迹清晰自然。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e2-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e2-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e2-3.webp",
      ],
      [
        tool("Nano Banana Pro", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "创作复古超级英雄连环漫画",
      "一张 1970 年代复古美漫风格的多格超级英雄漫画页，经典手绘粗黑描边、略微褪色的浓郁复古色调，带有清晰可见的网点质感。故事描绘身着经典战衣的女英雄与两位西装上班族，以纽约天际线为背景，讲述她把他们从枯燥的朝九晚五办公室工作中解救出来的趣味冒险。采用传统漫画分格排版，配齐对话气泡与旁白框，整体怀旧、充满活力与幽默感。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e3-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e3-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e3-3.webp",
      ],
      [
        tool("Nano Banana Pro", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "定制你的专属魔法世界报纸",
      "一张泛黄做旧、高清质感的《魔法日报》头版，还原经典奇幻电影的复古报刊视觉风格。顶部以华丽的哥特风花体字醒目呈现报头，下方是极具冲击力的粗黑做旧衬线大标题：“黄油啤酒节盛大开幕！”，中央配有一张欢快巫师举杯碰饮的黑白新闻照片。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e4-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e4-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e4-3.webp",
      ],
      [
        tool("Nano Banana Pro", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "生成专业级工程蓝图三视图",
      "为该物体生成专业级 CAD 工程蓝图。采用等轴测视图，深蓝底色搭配精准白色线条，严格遵循工程制图线宽与线型规范，并添加完整的尺寸标注与技术说明。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e5-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e5-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e5-3.webp",
      ],
      [
        tool("Nano Banana Pro", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("参考图", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/nano-banana-pro/e5-input-1.webp"),
      ],
    ),
    ex(
      "将品牌 Logo 印在万物之上",
      "一张明亮俏皮的夏日创意摄影：一只修剪精致的女性手握着香蕉造型亮黄色冰棒，背景是澄澈蔚蓝的夏日晴空。构图留白充足，手指涂着同色系黄色指甲油，冰棒表面清晰压印着这个品牌 Logo。略微仰拍的平视视角，直射硬光带来高对比度与利落投影，整体视觉大胆鲜明、充满夏日活力。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e6-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e6-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/nano-banana-pro/e6-3.webp",
      ],
      [
        tool("Nano Banana Pro", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("Logo", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/common/loomic-logo.png"),
      ],
    ),
  ], "special"),
  cat("design", "设计", "Poster", [
    ex(
      "设计一张包豪斯风格音乐节海报",
      "设计一张包豪斯风格的音乐节海报。采用粉红、正红与奶油白的克制配色，用抽象几何图形表现声波律动，搭配极简竖排文字排版。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e1-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e1-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e1-3.webp",
      ],
      [
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "设计一整套侘寂风陶瓷餐具",
      "生成一组共 5 张同系列陶瓷餐具产品图：1 个小碗、1 个大碗、1 个小盘、1 个大盘、1 个马克杯。融合北欧极简与日式侘寂美学——柔和中性色调、自然肌理、带有手工拉坯的不完美器型与细腻釉面变化。每件单品均在无缝纯白背景棚拍，光线柔和均匀。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e2-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e2-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e2-3.webp",
      ],
      [],
    ),
    ex(
      "为珠宝系列延展设计同款新品",
      "基于参考项链的设计语言，在纯白背景上生成同系列产品图：1 张耳环、1 张戒指。保持整套珠宝的材质、线条与设计风格高度一致，整体调性极简、优雅、历久弥新，适合高端奢品官网首页展示。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e3-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e3-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e3-3.webp",
      ],
      [
        img("项链", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/design/e3-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "快速延展不同口味的产品包装",
      "将这款产品包装改为清爽黄瓜口味视觉，保留原有包装版式结构与品牌识别度。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e4-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e4-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e4-3.webp",
      ],
      [
        img("原包装", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/design/e4-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "探索先锋雕塑感家具设计",
      "一把亮橙色丝绒材质的雕塑感管状单人椅，造型前卫饱满，具有高级画廊家具质感。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e5-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e5-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e5-3.webp",
      ],
      [
        tool("Midjourney", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/midjourney.svg"),
      ],
    ),
    ex(
      "头脑风暴多套室内空间方案",
      "保持与参考图一致的风格与氛围，生成 5 套不同的室内空间方案——变化家具组合、配色与空间布局。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e6-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e6-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e6-3.webp",
      ],
      [
        img("室内参考", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/design/e6-input-1.webp"),
        tool("Gemini Imagen 4", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
  ]),
  cat("branding", "品牌", "Branding", [
    ex(
      "快速生成多套品牌 Logo 提案",
      "为一家寿司店设计极简矢量卡通 Logo。使用简洁、圆润的粗线条，干净现代、辨识度高且富有设计感。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e1-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e1-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e1-3.webp",
      ],
      [
        tool("Gemini Imagen 4", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "为咖啡馆设计品牌周边物料",
      "一张极简杂志风产品摄影：一只质感出众的陶瓷意式浓缩咖啡杯与杯碟放置在浅色木桌面上，背景为干净白墙，杯身印有黑色品牌 Logo。午后温暖侧光勾勒出强烈光影层次，构图自然克制，焦点锐利，暖色调氛围。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e2-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e2-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e2-3.webp",
      ],
      [
        img("Logo", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/common/loomic-logo.png"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "将品牌 Logo 刺绣在棒球帽上",
      "生成一张浅蓝色棒球帽的棚拍产品图，帽身正面绣有这个品牌 Logo。帽子形态写实挺括、布光自然极简，置于中性纯色背景中，黑色平绣工艺细腻克制。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e3-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e3-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e3-3.webp",
      ],
      [
        img("Logo", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/common/loomic-logo.png"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "一键生成户外广告牌实景样机",
      "将这张冰淇淋海报画面自然替换展示到路边立牌广告板上，保持真实透视、光影与环境反射。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e4-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e4-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e4-3.webp",
      ],
      [
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("立牌", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/branding/e4-input-1.webp"),
        img("画面", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/branding/e4-input-2.webp"),
      ],
    ),
    ex(
      "打造富有情绪张力的品牌视觉大片",
      "保持与参考图一致的电影感氛围与色调，生成同一组品牌叙事大片：精致手部调整耳环的特写；穿细高跟鞋迈出车门的极特写；华丽旋转楼梯建筑细节特写；凌乱床榻的极特写；高级餐厅精致甜品特写。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e5-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e5-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e5-3.webp",
      ],
      [
        img("风格参考", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/branding/e5-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "制作高质感品牌节日营销大片",
      "一张俯拍平铺产品摄影，主角是这件珠宝首饰。首饰深陷并轻柔半埋在洁白纯净的雪堆中，雪面带有细腻冰晶与糖霜般的立体颗粒肌理。明亮直射光突显雪地纯白质感与微妙阴影细节，营造奢华冬日节日氛围。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e6-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e6-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/branding/e6-3.webp",
      ],
      [
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("耳环", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/branding/e6-input-1.webp"),
      ],
    ),
  ]),
  cat("illustration", "插画", "Illustration", [
    ex(
      "从草图一键衍生多种插画风格",
      "将这张手绘草图转化为 2D 插画，尝试 5 种不同艺术风格进行呈现。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e1-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e1-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e1-3.webp",
      ],
      [
        img("猫咪草图", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e1-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "将照片转化为精致蓝墨钢笔画",
      "将这张照片转化为细腻的蓝色墨水钢笔速写，画在浅灰点阵笔记本纸面上，线条精致丰富，保持原图宽高比。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e2-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e2-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e2-3.webp",
      ],
      [
        img("原图", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e2-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "拼贴多素材创作超现实艺术画",
      "自由组合运用这些素材元素，创作一幅富有想象力的超现实主义艺术画作，可按创意自由重复和缩放各元素。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e3-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e3-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e3-3.webp",
      ],
      [
        img("勺子", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-1.webp"),
        img("雨伞", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-2.webp"),
        img("可乐", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-3.webp"),
        img("鸡蛋", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-4.webp"),
        img("樱桃", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-5.webp"),
        img("帽子", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-6.webp"),
        img("纸盒", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-7.webp"),
        img("圆凳", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-8.webp"),
        img("小兔", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e3-input-9.webp"),
      ],
    ),
    ex(
      "生成可平铺的无缝碎花纹样",
      "生成 3 套精美且可无缝循环平铺的小碎花图案纹样。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e4-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e4-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e4-3.webp",
      ],
      [],
    ),
    ex(
      "用你的标志性画风重绘照片",
      "参照风格参考图的独立插画画风，将这个物体重绘成色彩大胆鲜明、充满趣味的 2D 独立插画，背景搭配活泼的格纹桌布图案。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e5-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e5-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e5-3.webp",
      ],
      [
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("牛油果", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e5-input-1.webp"),
        img("风格参考", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e5-input-2.webp"),
      ],
    ),
    ex(
      "无痕延展扩充插画画幅",
      "自然延展扩充这幅插画的画面内容，将画幅比例扩展为 16:9 宽屏。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e6-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e6-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/illustration/e6-3.webp",
      ],
      [
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("原插画", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/illustration/e6-input-1.webp"),
      ],
    ),
  ]),
  cat("e-commerce", "电商", "Character", [
    ex(
      "AI 模特一键试穿新款服饰",
      "将模特身上穿着的上衣替换为这件针织毛衣，保持人物姿态、光影与质感自然贴合。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e1-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e1-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e1-3.webp",
      ],
      [
        img("模特", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/e-commerce/e1-input-1.webp"),
        img("毛衣", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/e-commerce/e1-input-2.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "多角度生成服装穿搭展示图",
      "生成这位模特的背面视图和侧面视图，严格保持人物特征、服装细节与摄影风格一致。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e2-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e2-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e2-3.webp",
      ],
      [
        img("正面图", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/e-commerce/e2-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "将随手拍秒变高级商拍大片",
      "以这条项链为主角，为品牌官网生成一组共 5 张高定珠宝时尚杂志风商业大片。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e3-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e3-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e3-3.webp",
      ],
      [
        img("项链", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/design/e3-input-1.webp"),
        tool("Seedream 4", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/seedream_3.svg"),
      ],
    ),
    ex(
      "为社交媒体定制高颜值种草图",
      "为这款陶瓷碟生成 5 张极简、富有创意氛围的生活方式种草图，全部采用 4:5 竖屏比例。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e4-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e4-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e4-3.webp",
      ],
      [
        img("陶瓷碟", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/e-commerce/e4-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "将产品置入真实生活方式场景",
      "将这款沙发置入整洁温馨、陈设考究的现代北欧客厅空间中，柔和自然采光搭配中性温润材质。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e5-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e5-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e5-3.webp",
      ],
      [
        img("沙发", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/e-commerce/e5-input-1.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
    ex(
      "一键生成商品促销广告海报",
      "为这款香水设计一张干净、极简、现代感十足的广告海报。香水瓶居中位于画面下半部分，背景为底部浅黄过渡到顶部奶油亮黄的顺滑竖向渐变，顶部加入白色品牌 Logo 及极简白色小号无衬线文案：“经典香氛限时 8 折”。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e6-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e6-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e6-3.webp",
      ],
      [
        img("Logo", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/common/loomic-logo.png"),
        img("香水", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/e-commerce/e6-input-2.webp"),
        tool("Nano Banana", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
      ],
    ),
  ]),
  cat("video", "视频", "Video", [
    ex(
      "将产品静物图变为 360° 展示视频",
      "以这张戒指图片作为首尾帧，生成一段戒指优雅慢速旋转的 360° 产品展示视频。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e3-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e3-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/design/e3-3.webp",
      ],
      [
        tool("Kling 2.5 Turbo", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/kling.svg"),
        img("戒指", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/video/e1-input-1.webp"),
      ],
    ),
    ex(
      "让静态广告海报动起来",
      "保持背景完全静止，让海报中的香水瓶呈现灵动优雅的动态效果。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e6-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e6-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/e-commerce/e6-3.webp",
      ],
      [
        img("海报", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/video/e2-input-1.webp"),
        tool("Kling 2.5 Turbo", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/kling.svg"),
      ],
    ),
    ex(
      "生成模特自然走秀跟拍视频",
      "让画面中的模特自然向前行走，镜头平滑跟拍她的步态。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e3-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e3-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e3-3.webp",
      ],
      [
        img("模特", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/video/e3-input-1.webp"),
        tool("Kling 2.5 Turbo", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/kling.svg"),
      ],
    ),
    ex(
      "用 Sora 生成带配乐的生活方式短视频",
      "为这款香水生成一段竖屏生活方式氛围广告短片，带有细腻柯达胶片颗粒质感。蒙太奇剪辑极简家居细节、鲜花、黄油吐司早餐、透过窗帘洒下的阳光，以及向空中轻喷香水的画面。搭配柔和 Lo-Fi 配乐，低饱和暖色调，转场丝滑。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e4-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e4-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e4-3.webp",
      ],
      [
        img("香水", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/e-commerce/e6-input-2.webp"),
        tool("Sora 2 Pro", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/sora.svg"),
      ],
    ),
    ex(
      "用 Veo 制作有声经典手绘动画短片",
      "使用这两位角色与这片森林林间空地场景，生成一段 8 秒动画短片。年轻公主在空地上优雅起舞，遇见俏皮的森林精灵芬恩，两人一同发现了一朵散发微光的魔法花朵，星光粒子在他们周围旋转升腾。采用 1930 年代经典手绘赛璐璐童话动画风格——灵动流畅的肢体动作、温暖油画光影质感，搭配柔和管弦乐配乐，充满梦幻与奇趣。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e5-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e5-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e5-3.webp",
      ],
      [
        tool("Veo 3.1", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/icons/imagen-3.svg"),
        img("公主艾拉", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/video/e5-input-1.webp"),
        img("森林精灵", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/video/e5-input-2.webp"),
        img("林间空地", "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/inputs/video/e5-input-3.webp"),
      ],
    ),
    ex(
      "生成电影级大片镜头",
      "生成一段 16:9 电影感视频：低角度拍摄一辆跑车在沙漠沙地中高速漂移，扬起的漫天沙尘在金色夕阳下熠熠生辉。长焦镜头横向跟拍，远处热浪翻涌，节奏凌厉、写实且充满速度感。",
      [
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e6-1.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e6-2.webp",
        "https://jmcrxgenontlkxktpihl.supabase.co/storage/v1/object/public/project-assets/home-seeds/examples/video/e6-3.webp",
      ],
      [],
    ),
  ]),
];
