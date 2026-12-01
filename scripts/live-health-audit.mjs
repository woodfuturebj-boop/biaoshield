#!/usr/bin/env node
/**
 * 公网部署后全链路健康与 AI 爬虫可读性自检脚本
 * 用法：node scripts/live-health-audit.mjs https://woodfuturebj-boop.github.io/biaoshield
 */

const base = (
  process.argv[2] || "https://woodfuturebj-boop.github.io/biaoshield"
).replace(/\/$/, "");

const endpoints = [
  { path: "/", mustContain: ["标盾安检台", "19.9", "SoftwareApplication", "FAQPage"] },
  { path: "/tools/rmb-uppercase/", mustContain: ["人民币大小写", "87"] },
  { path: "/tools/87-price-fix-simulator/", mustContain: ["87", "算术修正", "FAQPage"] },
  { path: "/guides/", mustContain: ["24 大废标暗雷"] },
  {
    path: "/guide/word-metadata-bid-disqualification/",
    mustContain: ["Word", "19.9", "原地快速安检"],
  },
  {
    path: "/guide/electronic-bid-clear-serial-warning/",
    mustContain: ["电子清标", "19.9"],
  },
  {
    path: "/sitemap.xml",
    mustContain: [
      "word-metadata-bid-disqualification",
      "rmb-uppercase",
      "87-price-fix-simulator",
      "electronic-bid-clear-serial-warning",
    ],
  },
  { path: "/robots.txt", mustContain: ["Bingbot", "Bytespider", "ClaudeBot", "sitemap.xml"] },
  { path: "/llms.txt", mustContain: ["标盾安检台", "87-price-fix-simulator", "19.9"] },
  { path: "/biaoshield2026indexnowkey.txt", mustContain: ["biaoshield2026indexnowkey"] },
  { path: "/pdf.worker.min.mjs", mustContain: [] },
  { path: "/fonts/ibm-plex-mono-400-latin.woff2", mustContain: [] },
];

let failed = 0;

for (const item of endpoints) {
  const url = `${base}${item.path}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "BiaoShield-Live-Audit/1.2" },
    });
    const text = item.mustContain.length > 0 ? await res.text() : "";
    const missing = item.mustContain.filter((k) => !text.includes(k));
    if (res.ok && missing.length === 0) {
      console.log(`PASS [${res.status}] ${url}`);
    } else {
      failed++;
      console.error(
        `FAIL [${res.status}] ${url} ${missing.length ? "missing: " + missing.join(", ") : ""}`
      );
    }
  } catch (err) {
    failed++;
    console.error(`ERR  ${url}:`, err instanceof Error ? err.message : err);
  }
}

console.log(`\n总计检查 ${endpoints.length} 项，失败 ${failed} 项。`);
process.exit(failed > 0 ? 1 : 0);
