import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BID_GUIDES } from "@/data/guides";

export const metadata: Metadata = {
  title: "标书防废标实战手册与专项排查指南（全24篇）",
  description:
    "汇总政府采购87号令与工程电子清标最常见的24类废标雷区：Word/PDF作者与EXIF元数据脱敏、大小写金额与表格算术核对、暗标公司名排查、★星号条款响应与本地防雷同查重。",
};

export default function GuidesIndexPage() {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--rule-strong)] pb-8">
        <div className="max-w-2xl">
          <h1 className="font-display text-[34px] leading-[1.18] font-medium tracking-[-0.025em] text-[var(--ink)] sm:text-[42px]">
            标书封标前 {BID_GUIDES.length} 大废标暗雷排查手册
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[var(--ink-2)]">
            每一篇均围绕电子清标、暗标评审与商务报价的真实废标硬伤整理，直通「标盾安检台」纯本机零上传检测与 19.9 元一键脱敏导出。
          </p>
        </div>
        <Link
          href="/#workbench"
          className="btn-ink inline-flex items-center gap-2 px-5 py-3 text-[13px] font-medium"
        >
          <span>打开纯本地安检台</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-4 divide-y divide-[var(--rule)] border-b border-[var(--rule-strong)]">
        {BID_GUIDES.map((guide, idx) => (
          <Link
            key={guide.slug}
            href={`/guide/${guide.slug}`}
            className="group grid grid-cols-1 gap-4 py-6 transition-colors hover:bg-[var(--sheet)]/70 lg:grid-cols-12 lg:items-baseline lg:px-2"
          >
            <div className="flex items-baseline gap-4 lg:col-span-5">
              <span className="font-data text-[12px] font-bold text-[var(--ink-3)]">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <div>
                <h2 className="font-display text-[19px] leading-snug font-medium text-[var(--ink)] group-hover:text-[var(--seal)]">
                  {guide.title}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12px]">
                  <span className="text-[var(--ink-3)]">{guide.category}</span>
                  <span className="text-[var(--seal)]">{guide.riskTag}</span>
                </div>
              </div>
            </div>

            <p className="line-clamp-3 text-[13px] leading-relaxed text-[var(--ink-2)] lg:col-span-5">
              {guide.directAnswer}
            </p>

            <div className="flex items-center justify-between lg:col-span-2 lg:flex-col lg:items-end lg:justify-start lg:gap-1.5">
              <span className="text-[12px] font-medium text-[var(--jade)]">
                ¥19.9 按次解锁
              </span>
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ink)]">
                阅读方案
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
