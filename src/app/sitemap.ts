import type { MetadataRoute } from "next";
import { BID_GUIDES } from "@/data/guides";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://woodfuturebj-boop.github.io/biaoshield"
  ).replace(/\/$/, "");
  const now = new Date();

  return [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/tools/rmb-uppercase/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/tools/87-price-fix-simulator/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/guides/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...BID_GUIDES.map((guide) => ({
      url: `${baseUrl}/guide/${guide.slug}/`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.85,
    })),
  ];
}
