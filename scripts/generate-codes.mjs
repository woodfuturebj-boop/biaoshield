#!/usr/bin/env node
/**
 * 批量签发「不可伪造、支持纯离线物理断网验真」的 ECDSA P-256 解锁码脚本！
 * 直接把生成的卡密整批粘贴进爱发电商品「自动发货卡密」框，零服务器、零数据库、100% 永不漏单。
 *
 * 用法：
 *   node scripts/generate-codes.mjs single 100              # 签发 100 个单次解锁码（19.9元）
 *   node scripts/generate-codes.mjs month 50                # 签发 50 个 30 天畅用码（49元）
 *   node scripts/generate-codes.mjs single 200 --out codes.txt
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

const plan = process.argv[2] === "month" ? "month" : "single";
const count = Math.min(2000, Math.max(1, Number(process.argv[3] || 20)));
const outFlagIdx = process.argv.indexOf("--out");
const outPath = outFlagIdx > 0 ? process.argv[outFlagIdx + 1] : null;

const privateKeyPath = path.resolve(
  process.cwd(),
  ".secrets/issuer-private.pem"
);
const publicKeyPath = path.resolve(process.cwd(), ".secrets/issuer-public.pem");

if (!fs.existsSync(privateKeyPath)) {
  console.error("错误：未找到本机签名私钥 .secrets/issuer-private.pem");
  process.exit(1);
}

const privateKeyPem = fs.readFileSync(privateKeyPath, "utf8");
const publicKeyPem = fs.readFileSync(publicKeyPath, "utf8");

const planFlag = plan === "month" ? "M" : "S";
const now = new Date();
const batch = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;

const codes = [];

for (let i = 0; i < count; i++) {
  const id = crypto.randomBytes(4).toString("hex").toUpperCase();
  const body = `BS2.${planFlag}-${batch}-${id}`;
  // 使用 ieee-p1363 原始 64 字节签名，与浏览器 WebCrypto subtle.verify 100% 原生对齐
  const sigBuf = crypto.sign("sha256", Buffer.from(body, "utf8"), {
    key: privateKeyPem,
    dsaEncoding: "ieee-p1363",
  });
  const sigB64Url = sigBuf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  // 现场自验每一张发出的卡密，保证 100% 有效
  const verified = crypto.verify(
    "sha256",
    Buffer.from(body, "utf8"),
    { key: publicKeyPem, dsaEncoding: "ieee-p1363" },
    sigBuf
  );
  if (!verified) {
    console.error("致命异常：生成的签名自验未通过！");
    process.exit(1);
  }

  codes.push(`${body}.${sigB64Url}`);
}

if (outPath) {
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, codes.join("\n") + "\n", "utf8");
  console.log(
    `已签发并自验通过 ${codes.length} 个「${plan === "month" ? "30天畅用(¥49)" : "单次全解锁(¥19.9)"}」不可伪造离线解锁码 -> ${outPath}`
  );
} else {
  console.log(
    `# 已签发并自验通过 ${codes.length} 个「${plan === "month" ? "30天畅用(¥49)" : "单次全解锁(¥19.9)"}」不可伪造离线解锁码（直接贴入爱发电自动发货卡密框）：\n`
  );
  console.log(codes.join("\n"));
}
