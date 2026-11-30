#!/usr/bin/env node
/**
 * 收到爱发电商品链接后，一键将公网站点从「演示模式」切换为「正式微信/支付宝收费模式」并触发自动重部署！
 * 用法：
 *   node scripts/enable-afdian-live.mjs "<19.9元商品链接>" "<49元商品链接>"
 */
import { execFileSync } from "child_process";

const singleUrl = (process.argv[2] || "").trim();
const monthUrl = (process.argv[3] || singleUrl).trim();

if (!singleUrl.startsWith("https://")) {
  console.error("请提供合法的 https:// 爱发电商品链接");
  process.exit(1);
}

const repo = "woodfuturebj-boop/biaoshield";

function runGh(args) {
  console.log("gh", args.join(" "));
  execFileSync("gh", args, { stdio: "inherit" });
}

runGh(["variable", "set", "NEXT_PUBLIC_PAYMENT_PROVIDER", "-R", repo, "--body", "afdian"]);
runGh(["variable", "set", "NEXT_PUBLIC_AFDIAN_SINGLE_URL", "-R", repo, "--body", singleUrl]);
runGh(["variable", "set", "NEXT_PUBLIC_AFDIAN_MONTH_URL", "-R", repo, "--body", monthUrl]);
runGh(["workflow", "run", "deploy-pages.yml", "-R", repo]);

console.log("\n已切换为正式爱发电收款模式并触发公网重部署（约 1 分钟生效）！");
