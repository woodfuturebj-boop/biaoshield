#!/usr/bin/env node
/**
 * IndexNow 一键秒推必应（Bing）脚本：
 * 推送后必应最快几小时收录，进而被 DeepSeek 与 ChatGPT 联网搜索作为信源引用。
 * 用法：
 *   NEXT_PUBLIC_SITE_URL="https://你的域名.com" INDEXNOW_KEY="你的密钥" node scripts/push-indexnow.mjs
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
];

const urlList = [
  `${siteUrl}/`,
  `${siteUrl}/tools/rmb-uppercase/`,
  `${siteUrl}/guides/`,
  ...slugs.map((s) => `${siteUrl}/guide/${s}/`),
];

const payload = {
  host,
  key,
  keyLocation: `${siteUrl}/${key}.txt`,
  urlList,
};

console.log(`准备向必应 IndexNow 推送 ${urlList.length} 个页面 (${host})...`);

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(payload),
});

console.log(`IndexNow 响应状态：${res.status} ${res.statusText}`);
if (!res.ok) {
  console.error(await res.text());
  process.exit(1);
}
console.log("推送成功！请确保公网可访问密钥校验文件：", payload.keyLocation);
