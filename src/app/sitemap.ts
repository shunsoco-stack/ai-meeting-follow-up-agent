import type { MetadataRoute } from "next";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://ai-meeting-follow-up-agent.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: siteUrl,
      lastModified: new Date("2026-08-26T00:00:00.000Z"),
      changeFrequency: "monthly",
      priority: 1,
    },
  ];
}
