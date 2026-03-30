import type { Metadata } from "next";

import { RecommendPage } from "@/components/recommend-page";

import { SITE_DESCRIPTION, absoluteUrl } from "../seo";

export const metadata: Metadata = {
  title: "今日穿搭推荐",
  description: `根据城市天气与生活场景生成今日穿搭推荐。${SITE_DESCRIPTION}`,
  alternates: {
    canonical: "/recommend",
  },
  openGraph: {
    title: "AI Stylist 今日穿搭推荐",
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/recommend"),
  },
};

export default function RecommendRoutePage() {
  return <RecommendPage />;
}
