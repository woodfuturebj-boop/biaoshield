import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { RmbCalibrationClient } from "@/components/RmbCalibrationClient";

export const metadata: Metadata = {
  title: "投标报价人民币大小写在线转换与双向捉错核对器（免费 · 财政部87号令标准）",
  description:
    "100%免费、零广告、纯浏览器本机运行的投标报价人民币大小写双向校准器：一键生成符合财政部87号令标准的财务大写，并支持把标书里已写的大小写粘进来1秒捉出差额、简体错字和漏写「整」字。",
  keywords: [
    "人民币大写转换",
    "大小写金额核对工具",
    "投标报价大写核对",
    "数字转中文大写金额",
    "财政部87号令大写规范",
  ],
};

export default function RmbUppercaseToolPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "标盾人民币大小写双向实时校准器",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web Browser (100% Local)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "CNY" },
  };

  return (
    <div className="mx-auto max-w-[1040px] px-5 py-12 sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="border-b border-[var(--rule-strong)] pb-7">
        <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--ink-3)]">
          <span className="font-data font-bold text-[var(--jade)] uppercase">
            100% FREE TOOL
          </span>
          <span>/</span>
          <Link
            href="/tools/87-price-fix-simulator"
            className="underline underline-offset-4 hover:text-[var(--seal)]"
          >
            切换至：87号令报价算术修正与废标红线模拟器 →
          </Link>
        </div>
        <h1 className="font-display mt-3 text-[32px] leading-[1.2] font-medium tracking-[-0.025em] text-[var(--ink)] sm:text-[40px]">
          投标报价人民币大小写双向实时校准器
        </h1>
        <p className="mt-3 max-w-[64ch] text-[15px] leading-relaxed text-[var(--ink-2)]">
          严格按《财政部 87 号令》与财务大写规范编写，纯本机整数「分」运算、零浮点误差。既可输入数字一键生成规范大写，也可把标书里已经打好的大小写同时粘贴进来，1 秒揪出相差 1 分钱或漏写「整」字的冤枉废标雷。
        </p>
      </header>

      <div className="mt-8">
        <RmbCalibrationClient />
      </div>
    </div>
  );
}
