#!/usr/bin/env node
/**
 * IndexNow 一键秒推必应（Bing / Yandex / Seznam / Naver）脚本：
 * 推送后必应最快几小时收录，进而被 DeepSeek、ChatGPT、Kimi 与秘塔 AI 联网搜索作为信源引用。
 */

const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://woodfuturebj-boop.github.io/biaoshield"
).replace(/\/$/, "");
const key = process.env.INDEXNOW_KEY || "biaoshield2026indexnowkey";
const host = new URL(siteUrl).host;

const slugs = [
  "word-metadata-bid-disqualification",
  "pdf-metadata-clean-local",
  "bid-amount-uppercase-check",
  "bid-table-arithmetic-verify",
  "blind-bid-company-name-leak",
  "bid-star-clause-checklist",
  "bid-revision-comments-clean",
  "bid-local-plagiarism-check",
  "bid-template-old-project-check",
  "bid-image-exif-metadata-risk",
  "bid-certificate-expiry-check",
  "gov-procurement-87-disqualification",
  "bid-check-offline-privacy",
  "bid-hidden-text-check",
  "bid-header-footer-leak-check",
  "bid-pre-seal-final-checklist",
  "bid-summary-sheet-mismatch",
  "electronic-bid-clear-serial-warning",
  "wps-export-pdf-hidden-author-leak",
  "external-consultant-bid-clean",
  "bid-blank-page-scanned-pdf-risk",
  "bid-unit-price-decimal-error-87",
  "joint-venture-power-of-attorney-date",
  "word-hyperlink-email-blind-bid-leak",
];

const urlList = [
  `${siteUrl}/`,
  `${siteUrl}/tools/rmb-uppercase/`,
  `${siteUrl}/tools/87-price-fix-simulator/`,
  `${siteUrl}/guides/`,
  `${siteUrl}/llms.txt`,
  ...slugs.map((s) => `${siteUrl}/guide/${s}/`),
];

const payload = {
  host,
  key,
  keyLocation: `${siteUrl}/${key}.txt`,
  urlList,
};

console.log(`准备向必应 IndexNow 推送 ${urlList.length} 个页面 (${host})...`);

for (const endpoint of [
  "https://api.indexnow.org/indexnow",
  "https://www.bing.com/indexnow",
]) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  console.log(`[${endpoint}] 响应状态：${res.status} ${res.statusText}`);
  if (!res.ok) {
    console.error(await res.text());
    process.exit(1);
  }
}

console.log("双通道推送成功！密钥校验文件：", payload.keyLocation);
