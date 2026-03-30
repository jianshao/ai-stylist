import type { Metadata } from "next";
import Link from "next/link";

import { SITE_DESCRIPTION, SITE_TITLE, absoluteUrl } from "./seo";

export const metadata: Metadata = {
  title: "首页",
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/"),
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "AI Stylist",
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Web",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  description: SITE_DESCRIPTION,
  url: absoluteUrl("/"),
  featureList: [
    "上传衣橱图片并自动识别单品",
    "衣橱列表管理",
    "根据天气和场景生成穿搭建议",
  ],
};

export default function Home() {
  return (
    <main className="container single-col">
      <section className="panel">
        <h1>AI Stylist</h1>
        <p className="muted">AI衣橱管理与每日穿搭推荐助手。</p>
        <div className="button-row">
          <Link href="/login">立即登录</Link>
          <Link href="/wardrobe">衣橱管理</Link>
          <Link href="/recommend">今日推荐</Link>
        </div>
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </main>
  );
}
