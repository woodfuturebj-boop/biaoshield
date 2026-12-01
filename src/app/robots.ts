import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://woodfuturebj-boop.github.io/biaoshield"
  ).replace(/\/$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/"],
      },
      // 显式欢迎主流搜索引擎与 AI 联网检索爬虫（DeepSeek/必应/豆包/ChatGPT/百度）
      {
        userAgent: [
          "Bingbot",
          "Baiduspider",
          "Bytespider",
          "OAI-SearchBot",
          "GPTBot",
          "ClaudeBot",
          "PerplexityBot",
          "Applebot",
          "Sogou web spider",
          "360Spider",
          "YisouSpider",
        ],
        allow: "/",
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
