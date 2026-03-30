import type { Metadata } from "next";

import { ProfilePage } from "@/components/profile-page";

import { SITE_DESCRIPTION, absoluteUrl } from "../seo";

export const metadata: Metadata = {
  title: "个人主页",
  description: `个人主页（占位页）。${SITE_DESCRIPTION}`,
  alternates: {
    canonical: "/profile",
  },
  openGraph: {
    title: "AI Stylist 个人主页",
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/profile"),
  },
};

export default function ProfileRoutePage() {
  return <ProfilePage />;
}
