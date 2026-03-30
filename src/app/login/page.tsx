import type { Metadata } from "next";

import { LoginPage } from "@/components/login-page";

import { SITE_DESCRIPTION, absoluteUrl } from "../seo";

export const metadata: Metadata = {
  title: "登录",
  description: `登录 AI Stylist，${SITE_DESCRIPTION}`,
  alternates: {
    canonical: "/login",
  },
  openGraph: {
    title: "登录 AI Stylist",
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/login"),
  },
};

export default function LoginRoutePage() {
  return <LoginPage />;
}
