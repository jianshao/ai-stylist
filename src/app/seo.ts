export const SITE_NAME = "AI Stylist";
export const SITE_TITLE = "AI Stylist - AI衣橱管理与每日穿搭推荐";
export const SITE_DESCRIPTION =
  "AI Stylist 帮你完成衣橱图片上传、自动识别服饰、并根据城市天气和生活场景生成每日穿搭建议。";

export const SITE_KEYWORDS = [
  "AI穿搭",
  "衣橱管理",
  "每日穿搭推荐",
  "服饰识别",
  "天气穿搭",
  "AI Stylist",
];

const FALLBACK_SITE_URL = "https://example.com";

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL;
  if (!raw || raw.trim().length === 0) {
    return FALLBACK_SITE_URL;
  }

  const trimmed = raw.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  return "https://" + trimmed;
}

export function absoluteUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : "/" + path;
  return getSiteUrl() + normalized;
}
