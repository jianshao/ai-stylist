"use client";

import Link from "next/link";

export function StylistDashboard() {
  return (
    <main className="container single-col">
      <section className="panel">
        <h1>AI Stylist Frontend</h1>
        <p className="muted">单页版已升级为多页面工作流。</p>
        <p>
          请使用以下页面:
        </p>
        <ul>
          <li>
            <Link href="/login">1. 登录页面</Link>
          </li>
          <li>
            <Link href="/wardrobe">2. 衣橱管理</Link>
          </li>
          <li>
            <Link href="/recommend">3. 今日穿搭推荐</Link>
          </li>
        </ul>
      </section>
    </main>
  );
}
