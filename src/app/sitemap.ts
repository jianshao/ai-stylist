import type { MetadataRoute } from "next";

import { absoluteUrl } from "./seo";

const ROUTES = ["/", "/login", "/wardrobe", "/recommend", "/profile"];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return ROUTES.map((path) => ({
    url: absoluteUrl(path),
    lastModified: now,
    changeFrequency: path === "/" ? "daily" : "weekly",
    priority: path === "/" ? 1 : 0.8,
  }));
}
