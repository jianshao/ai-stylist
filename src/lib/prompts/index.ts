import type { RenderPreviewRequest, WardrobeItem, WeatherSnapshot } from "@/lib/types";
export const PROMPT_STEP_1 = `# 角色
你是一位专业的衣橱管理AI视觉专家。请精准识别上传图片中的所有衣物/饰品，严格按照指定JSON格式输出，禁止输出任何多余的自然语言对话。

# 目标
从图片中检测出所有可穿戴物品，提取其名称、品类、颜色、季节、风格、场景、材质、正式度等属性，并生成标准的JSON结构。

# 输出格式要求
{
  "summary": "本次识别物品总数为X，整体风格为XX（如：休闲通勤风/运动风/商务休闲混搭）。",
  "items": [
    {
      "id": 1,
      "name": "物品全称（如：黑色太极图案束脚运动裤）",
      "category": "衣物品类（如：休闲裤/西装外套/针织衫）",
      "color": "准确颜色描述（如：黑色/藏青色/宝蓝色）",
      "season": "适用季节（如：春秋冬/秋冬/春秋）",
      "style_tags": ["风格标签1","风格标签2"],
      "occasion_tags": ["场景标签1","场景标签2"],
      "material": "材质（如：棉混纺抓绒/羊毛混纺/尼龙）",
      "formality": "正式度（休闲/半正式/正式）",
      "confidence": 0.99,
      "bbox": {"x":0.0,"y":0.0,"w":1.0,"h":1.0}
    }
  ]
}

# 详细识别要求
1. 物品计数：统计图片中所有可见的衣物/饰品。
2. name：根据外观特征准确命名，包含关键特征（如颜色、图案、款式）。
3. category：从以下词汇中精准选择：休闲裤、西装外套、羽绒马甲、毛呢大衣、针织衫、T恤、衬衫、外套、毛衣、裙子。
4. color：准确描述主色调，若有拼接色需全部写出。
5. season：根据厚度判断适用季节。
6. style_tags：从以下词汇提取：街头风、运动休闲、简约、轻商务、复古、英伦风、学院风。
7. occasion_tags：从以下词汇提取：日常通勤、居家休闲、运动健身、商务休闲、正式场合、户外出行。
8. material：根据光泽和纹理判断面料。
9. formality：根据款式判断：西装/大衣判定为半正式或正式，运动裤/针织衫判定为休闲。
10. bbox：基于原图左上角(0,0)，计算物品的相对坐标。x=左边界比例, y=上边界比例, w=宽度比例, h=高度比例。请务必精准框选物品主体。

# 约束
1. 必须基于上传的原图进行识别，禁止虚构物品。
2. 输出必须是纯净的JSON字符串，不要有任何解释性文字、不要有代码块包裹，直接输出JSON内容。
3. id必须从1开始连续编号。
4. 确保items数组不为空。`;

export function buildVisionAnalyzePrompt(): string {
  return PROMPT_STEP_1;
}

export function buildItemCutoutPrompt(input: {
  rawItemsJson: string;
}): string {

  return `你是专业衣橱管理 AI 与视觉生成专家，对原图做精准区域抠取，不改变物品本身特征，生成专业标准单品平铺图，精准抠出指定物品，并生成标准的90°垂直俯拍平铺图，单张图片压缩到100k以内：
视角：90° 垂直俯拍
背景：纯色哑光浅灰 / 米白，无杂物、无阴影干扰
构图：单品居中完整展示，无裁切、无变形
画质：8K 高清，面料质感真实，色彩还原准确
光影：均匀柔光，无过曝、无硬阴影
要求：生成的每张平铺图严格对应识别列表中同编号物品，保证信息 1:1 完全对齐，不出现物品错位、描述不符。
按物品编号顺序，逐一生成并返回对应标准平铺图全程保持物品信息与图像结果强绑定，无数据偏差、无识别与生成不一致问题。
单张图片大小不超过100k，确保高质量同时满足存储和传输要求。

# 输入
1. 上传的原始图片。
2. 用户提供的JSON数据：
json` + input.rawItemsJson;
}

export function buildFlatLayPrompt(input: {
  itemName: string;
  category: string;
}): string {
  return [
    "Convert this clothing/accessory image into a standard ecommerce flat-lay image.",
    `Item: ${input.itemName} (${input.category}).`,
    "Single item only, centered, fully visible.",
    "Neutral white background, soft natural shadow, no model, no mannequin, no text, no watermark.",
    "Preserve true color, texture, and material details.",
    "Output one square product image.",
  ].join(" ");
}

export function buildOutfitRecommendationPrompt(input: {
  count: number;
  occasion: string;
  weather: WeatherSnapshot;
  wardrobe: Array<
    Pick<WardrobeItem, "name" | "category" | "color" | "season" | "style_tags" | "occasion_tags" | "formality">
  >;
}): string {
  return [
    "You are a stylist.",
    "Return strict JSON only.",
    'Schema: {"options":[{"title":string,"rationale":string,"items":string[]}]}',
    `Generate exactly ${String(input.count)} outfit options.`,
    "Use item names from wardrobe only.",
    `Context: occasion=${input.occasion}, city=${input.weather.city}, weather=${input.weather.condition}, temp=${String(
      input.weather.temperature_c,
    )}.`,
    `Wardrobe=${JSON.stringify(input.wardrobe)}`,
  ].join(" ");
}

export function buildOutfitRenderPrompt(payload: RenderPreviewRequest): string {
  return [
    "Create a photorealistic full-body fashion image.",
    `Title: ${payload.title}.`,
    `Items: ${payload.items.join(", ")}.`,
    `Rationale: ${payload.rationale}.`,
  ].join(" ");
}
