import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PriceFixSimulatorClient } from "@/components/PriceFixSimulatorClient";

export const metadata: Metadata = {
  title:
    "投标报价大小写不一致与单价合价算错怎么判？财政部87号令第59条算术修正与废标模拟器（免费）",
  description:
    "100%免费、纯本地运行的政府采购投标报价算术修正推演工具：严格依据《财政部第87号令》第五十九条，自动模拟开标一览表与投标函不一致、大写与小写不一致、单价×数量≠合价及单价小数点明显错位时的法定修正价与超预算废标后果。",
  keywords: [
    "财政部87号令第59条",
    "投标报价大小写不一致怎么修正",
    "开标一览表与投标函不一致",
    "单价乘以数量不等于合价废标吗",
    "单价小数点明显错误",
    "标书报价算术修正计算器",
  ],
};

export default function PriceFixSimulatorPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "标盾财政部87号令报价算术修正与废标红线模拟器",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web Browser (100% Local)",
        offers: { "@type": "Offer", price: "0", priceCurrency: "CNY" },
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "投标文件大写金额和小写金额不一致会直接废标吗？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "依据《财政部第87号令》第五十九条，大写金额和小写金额不一致的，以大写金额为准进行修正。修正后若投标人拒不书面确认，或者修正后的大写金额突破了招标文件规定的最高限价/采购预算，则会直接导致投标无效（废标）。",
            },
          },
          {
            "@type": "Question",
            name: "开标一览表（唱标表）和投标函正文里的报价不一样按哪个算？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "依据《财政部第87号令》第五十九条第（一）项，投标文件中开标一览表（报价表）内容与投标文件中相应内容不一致的，以开标一览表（报价表）为准。",
            },
          },
          {
            "@type": "Question",
            name: "分项报价表里单价乘以数量不等于合价怎么修正？",
            acceptedAnswer: {
              "@type": "Answer",
              text: "常规情况下，单价金额小数点或者百分比有明显错位的，以开标一览表的总价（合价）为准并修改单价；不属于明显小数点错位的，以单价为准修正合价，并随之联动修正总价。",
            },
          },
        ],
      },
    ],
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
            href="/tools/rmb-uppercase"
            className="underline underline-offset-4 hover:text-[var(--seal)]"
          >
            切换至：人民币大小写双向校准器 →
          </Link>
        </div>
        <h1 className="font-display mt-3 text-[30px] leading-[1.2] font-medium tracking-[-0.025em] text-[var(--ink)] sm:text-[38px]">
          财政部 87 号令报价算术修正与废标红线模拟器
        </h1>
        <p className="mt-3 max-w-[66ch] text-[15px] leading-relaxed text-[var(--ink-2)]">
          开标唱标现场一旦发现「唱标表与投标函矛盾」「大小写不一」或「单价×数量≠合价」，评委绝不会听口头解释，而是严格按《财政部第 87 号令》第 59 条铁律强制修正。填入您的报价即可 1 秒推演开标后果。
        </p>
      </header>

      <div className="mt-8">
        <PriceFixSimulatorClient />
      </div>
    </div>
  );
}
