import type { Metadata } from "next";

import { WardrobePage } from "@/components/wardrobe-page";

import { SITE_DESCRIPTION, absoluteUrl } from "../seo";

export const metadata: Metadata = {
  title: "衣橱管理",
  description: `衣橱管理页：上传图片自动识别单品，并维护你的个人衣橱。${SITE_DESCRIPTION}`,
  alternates: {
    canonical: "/wardrobe",
  },
  openGraph: {
    title: "AI Stylist 衣橱管理",
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/wardrobe"),
  },
};

export default function WardrobeRoutePage() {
  return <WardrobePage />;
}
